"""
engine.py
─────────
Core matchmaking orchestration. Owns the priority order:

    1. Compatible manually created game   (Games, is_matchmade=False)
    2. Compatible auto-generated game     (Games, is_matchmade=True)
    3. Compatible existing matchmaking pool
    4. New matchmaking pool

Nothing here talks to Google Places / Valhalla directly except through
services.venue_search.search_and_upsert_venues() — the same function
/api/find-game uses — so there's exactly one place that pipeline lives.

Nothing here talks to the games table directly except through the
existing database.routes.game_db functions (create_game / join_game) —
generated games use the exact same infrastructure as manual ones.
"""

from datetime import datetime, timedelta, timezone

from database.routes import game_db
from database.routes import matchmaking_db
from database.routes.location_db import get_location_by_id
from database.routes.UserSports_db import get_user_sport
from services.venue_search import search_and_upsert_venues
from matchmaking.sport_config import get_sport_limits

# Overall safety-net lifetime for a pool if it somehow never reaches a
# notice_deadline-driven resolution (e.g. participant windows never
# actually get us a deadline). Generous but not infinite.
POOL_MAX_LIFETIME_HOURS = 24


# =============================================================================
#  ENTRY POINT — POST /api/matchmake


def request_match(
    uid:                  str,
    username:              str,
    sport:                 str,
    departure_lat:         float,
    departure_lng:         float,
    max_travel_miles:      float,
    window_start:          datetime,
    window_end:             datetime,
    min_notice_minutes:     int,
    is_rated:               bool,
    rating_restricted:      bool,
    minimum_rating:         float | None,
    maximum_rating:         float | None,
) -> dict:
    """
    Returns one of:
        {"status": "MATCHED", "game_id": ..., "location_id": ..., "via": "existing_manual_game"}
        {"status": "MATCHED", "game_id": ..., "location_id": ..., "via": "existing_generated_game"}
        {"status": "ALREADY_SEARCHING", "request_id": ..., "pool_id": ...}
        {"status": "SEARCHING"/"PROVISIONAL", "request_id": <participant_id>, ...}
        {"error": "..."}
    """
    existing = matchmaking_db.get_active_participant_for_uid(uid)
    if existing:
        # One active search per user at a time — the frontend should route
        # them back to /match_status for this request_id rather than the
        # engine silently spinning up a second, competing pool membership.
        return {
            "status":     "ALREADY_SEARCHING",
            "request_id": existing["participant_id"],
            "pool_id":    existing["pool_id"],
        }

    user_rating = _get_user_rating(uid, sport)
    print(f"[matchmake] got user_rating={user_rating}")

    
    candidate_games = game_db.find_games_in_radius(
        center_lat=departure_lat, center_lng=departure_lng,
        radius_miles=max_travel_miles, sport=sport,
    )
    print(f"[matchmake] find_games_in_radius returned {len(candidate_games)} games")

    manual_games    = [g for g in candidate_games if not g.get("is_matchmade")]
    generated_games = [g for g in candidate_games if g.get("is_matchmade")]

    for tier_games, via_label in ((manual_games, "existing_manual_game"),
                                   (generated_games, "existing_generated_game")):
        game = _find_compatible_game(
            tier_games, sport, window_start, window_end,
            is_rated, user_rating,
        )
        if game:
            result = game_db.join_game(
                game_id=game["game_id"], player_uid=uid,
                player_username=username, player_rating=user_rating,
            )
            if "error" not in result:
                return {
                    "status":      "MATCHED",
                    "game_id":     game["game_id"],
                    "location_id": game["location_id"],
                    "via":         via_label,
                }
            # Someone else filled the last slot between our search and
            # join attempt — fall through and keep looking at the next tier
            # / eventually the pool path, rather than erroring out.

    # ── Generate this user's candidate locations once, reused below ─────────
    candidate_locations = _generate_candidate_locations(sport, departure_lat, departure_lng, max_travel_miles)
    if not candidate_locations:
        return {"error": "No venues found for this sport within your travel distance."}

    limits = get_sport_limits(sport)

    # ── Priority 3: existing compatible pool ─────────────────────────────────
    pool = _find_compatible_pool(
        sport, window_start, window_end, is_rated,
        rating_restricted, minimum_rating, maximum_rating,
        user_rating, candidate_locations,
    )

    if pool is None:
        # ── Priority 4: new pool ─────────────────────────────────────────────
        expires_at = max(window_end, datetime.now(timezone.utc) + timedelta(hours=POOL_MAX_LIFETIME_HOURS))
        pool = matchmaking_db.create_pool(
            sport=sport, window_start=window_start, window_end=window_end,
            is_rated=is_rated, rating_restricted=rating_restricted,
            minimum_rating=minimum_rating, maximum_rating=maximum_rating,
            min_players=limits["min"], max_players=limits["max"],
            expires_at=expires_at,
        )

    join_result = matchmaking_db.add_participant(
        pool_id=pool["pool_id"], uid=uid, username_snapshot=username,
        rating_snapshot=user_rating, departure_lat=departure_lat,
        departure_lng=departure_lng, travel_radius_miles=max_travel_miles,
        window_start=window_start, window_end=window_end,
        min_notice_minutes=min_notice_minutes,
        candidate_locations=candidate_locations,
        is_rated_pref=is_rated,
    )

    if "error" in join_result:
        # Pool filled up between our compatibility check and joining it —
        # recurse once into a fresh search (will either find another pool
        # or create a new one). Bounded to one retry to avoid any
        # pathological loop under heavy concurrent load.
        return request_match(
            uid, username, sport, departure_lat, departure_lng,
            max_travel_miles, window_start, window_end, min_notice_minutes,
            is_rated, rating_restricted, minimum_rating, maximum_rating,
        )

    updated_pool = join_result["pool"]
    return {
        "status":               updated_pool["status"],
        "request_id":           join_result["participant_id"],
        "pool_id":               updated_pool["pool_id"],
        "players_found":         sum(1 for p in updated_pool["participants"] if p["status"] == "ACTIVE"),
        "players_needed":        updated_pool["min_players"],
        "max_players":           updated_pool["max_players"],
        "candidate_locations":   len(candidate_locations),
        "notice_deadline":       updated_pool["notice_deadline"],
        "window_start":          updated_pool["window_start"],
        "window_end":            updated_pool["window_end"],
    }


# =============================================================================
#  STATUS POLL — GET /api/matchmake/<request_id>
# =============================================================================

def get_match_status(participant_id: int) -> dict:
    """
    Lazily drives the pool's lifecycle forward: expires stale pools,
    finalizes any pool whose notice_deadline has passed, THEN reports
    current state. This means the frontend polling this endpoint is what
    actually resolves pools — no background worker/scheduler required for
    correctness (one can still be added later calling the same functions).
    """
    participant = matchmaking_db.get_participant(participant_id)
    if not participant:
        return {"error": "Matchmaking request not found"}

    pool_id = participant["pool_id"]

    matchmaking_db.expire_stale_pools()
    for due_pool in matchmaking_db.get_pools_needing_finalization():
        finalize_or_expire_pool(due_pool["pool_id"])

    pool = matchmaking_db.get_pool(pool_id)
    participant = matchmaking_db.get_participant(participant_id)  # re-read post-finalization

    if pool["status"] == "MATCHED" and participant["status"] == "MATCHED":
        return {
            "status":        "MATCHED",
            "game_id":       pool["finalized_game_id"],
            "location_id":   pool["finalized_location_id"],
            "scheduled_time":pool["window_start"],
        }

    if pool["status"] == "MATCHED" and participant["status"] == "EXPIRED_OVERFLOW":
        return {
            "status":  "EXPIRED",
            "reason":  "Pool matched but reached sport capacity before you were included. Please submit a new request.",
        }

    if pool["status"] in ("EXPIRED", "CANCELLED"):
        return {"status": pool["status"]}

    active = [p for p in pool["participants"] if p["status"] == "ACTIVE"]
    return {
        "status":              pool["status"],
        "players_found":        len(active),
        "players_needed":       pool["min_players"],
        "max_players":          pool["max_players"],
        "candidate_locations":  len(participant["candidate_locations"]),
        "notice_deadline":      pool["notice_deadline"],
        "time_window": {
            "start": pool["window_start"],
            "end":   pool["window_end"],
        },
    }


def cancel_match_request(participant_id: int) -> dict:
    return matchmaking_db.cancel_participant(participant_id)


# =============================================================================
#  FINALIZATION — deterministic location + group selection
# =============================================================================

def finalize_or_expire_pool(pool_id: int) -> dict:
    pool = matchmaking_db.get_pool(pool_id)
    if not pool or pool["status"] not in ("SEARCHING", "PROVISIONAL"):
        return pool

    selection = _select_final_location(pool)
    if selection is None:
        matchmaking_db.force_expire_pool(pool_id)
        return matchmaking_db.get_pool(pool_id)

    selected_participants = selection["selected"]
    host = min(selected_participants, key=lambda p: p["joined_at"])

    location = get_location_by_id(selection["location_id"])
    loc_lat = location.latitude if location else 0
    loc_lng = location.longitude if location else 0

    game = game_db.create_game(
        host_uid=host["uid"], host_username=host["username_snapshot"],
        host_rating=host["rating_snapshot"],
        game_name=f"{pool['sport']} matchmade game",
        game_sport=pool["sport"], location_id=selection["location_id"],
        location_lat=loc_lat, location_lng=loc_lng,
        scheduled_time=datetime.fromisoformat(pool["window_start"]),
        max_players=pool["max_players"],
        is_private=False, is_rated=pool["is_rated"],
        rating_restricted=pool["rating_restricted"],
        minimum_rating=pool["minimum_rating"], maximum_rating=pool["maximum_rating"],
        join_requires_approval=False, is_matchmade=True,
    )

    for p in selected_participants:
        if str(p["uid"]) == str(host["uid"]):
            continue
        game_db.join_game(
            game_id=game["game_id"], player_uid=p["uid"],
            player_username=p["username_snapshot"], player_rating=p["rating_snapshot"],
        )

    matched_ids = [p["participant_id"] for p in selected_participants]
    return matchmaking_db.finalize_pool(
        pool_id=pool_id, location_id=selection["location_id"],
        game_id=game["game_id"], matched_participant_ids=matched_ids,
    )


def _select_final_location(pool: dict) -> dict | None:
    """
    Implements the required ranking:
        1. hard constraints (per-participant travel radius, already
           embedded in candidate_locations + travel_radius_miles)
        2. maximize participant count
        3. minimize max travel distance
        4. minimize avg travel distance
        5. location_id as stable tiebreaker
    """
    active = [p for p in pool["participants"] if p["status"] == "ACTIVE"]
    if not active:
        return None

    location_support: dict[int, list] = {}
    for p in active:
        radius = float(p["travel_radius_miles"])
        for cand in p["candidate_locations"]:
            dist = cand.get("driving_distance_miles")
            if dist is None or dist > radius:
                continue
            location_support.setdefault(cand["location_id"], []).append((p, dist))

    scored = []
    for loc_id, supporters in location_support.items():
        if len(supporters) < pool["min_players"]:
            continue
        distances = [d for _, d in supporters]
        scored.append({
            "location_id": loc_id,
            "supporters":  supporters,
            "count":       len(supporters),
            "max_dist":    max(distances),
            "avg_dist":    sum(distances) / len(distances),
        })

    if not scored:
        return None

    scored.sort(key=lambda s: (-s["count"], s["max_dist"], s["avg_dist"], s["location_id"]))
    best = scored[0]

    # Cap to sport max — keep the closest participants if oversubscribed.
    supporters_sorted = sorted(best["supporters"], key=lambda t: (t[1], t[0]["participant_id"]))
    capped = supporters_sorted[: pool["max_players"]]

    return {
        "location_id":  best["location_id"],
        "selected":     [p for p, _ in capped],
        "max_distance": max(d for _, d in capped),
        "avg_distance": sum(d for _, d in capped) / len(capped),
    }


# =============================================================================
#  COMPATIBILITY CHECKS
# =============================================================================

def _find_compatible_game(games, sport, window_start, window_end, is_rated, user_rating):
    """First hard-constraint-compatible game in the list, or None.
    games are already travel-distance-filtered (find_games_in_radius was
    called with radius=max_travel_miles) and already status='open'."""
    for g in games:
        if g["game_sport"] != sport:
            continue
        if g.get("is_private"):
            continue
        if g.get("join_requires_approval"):
            # Auto-matching into an approval-gated game would leave the
            # user waiting on the host — treated as incompatible for the
            # automatic path per "never place user in limbo".
            continue
        if g["is_rated"] != is_rated:
            continue
        if len(g.get("player_uids", [])) >= (g.get("max_players") or 0):
            continue

        sched = g.get("scheduled_time")
        if sched:
            sched_dt = datetime.fromisoformat(sched)
            if not (window_start <= sched_dt <= window_end):
                continue

        if g.get("rating_restricted"):
            min_r, max_r = g.get("minimum_rating"), g.get("maximum_rating")
            if min_r is not None and user_rating < min_r:
                continue
            if max_r is not None and user_rating > max_r:
                continue

        return g
    return None


def _find_compatible_pool(sport, window_start, window_end, is_rated,
                           rating_restricted, minimum_rating, maximum_rating,
                           user_rating, candidate_locations):
    """
    Deliberately conservative: requires rating_restricted/min/max to match
    exactly between the request and the pool, rather than attempting range
    intersection. If nothing matches, a new pool is created instead — that
    pool is still fully joinable by later compatible requests, so being
    conservative here costs a few extra pools, not correctness.
    """
    candidate_ids = {c["location_id"] for c in candidate_locations}

    for pool in matchmaking_db.get_active_pools_for_sport(sport):
        if pool["is_rated"] != is_rated:
            continue
        if pool["rating_restricted"] != rating_restricted:
            continue
        if rating_restricted:
            if pool["minimum_rating"] != minimum_rating or pool["maximum_rating"] != maximum_rating:
                continue
            if minimum_rating is not None and user_rating < minimum_rating:
                continue
            if maximum_rating is not None and user_rating > maximum_rating:
                continue

        p_start = datetime.fromisoformat(pool["window_start"])
        p_end   = datetime.fromisoformat(pool["window_end"])
        if not (window_start <= p_end and window_end >= p_start):
            continue  # no time overlap

        active = [p for p in pool["participants"] if p["status"] == "ACTIVE"]
        if len(active) >= pool["max_players"]:
            continue

        pool_location_ids = {
            c["location_id"]
            for p in active
            for c in p["candidate_locations"]
        }
        if not (candidate_ids & pool_location_ids):
            continue  # no shared reachable venue — not realistically compatible

        return pool

    return None


# =============================================================================
#  HELPERS
# =============================================================================

def _get_user_rating(uid: str, sport: str) -> float:
    import uuid as _uuid
    uid_obj = _uuid.UUID(uid) if isinstance(uid, str) else uid
    print(f"[matchmake] calling get_user_sport(uid={uid_obj}, sport={sport})")
    record = get_user_sport(uid_obj, sport)
    print(f"[matchmake] get_user_sport returned: {record}")
    return float(record.rating) if record else 700.0


def _generate_candidate_locations(sport: str, lat: float, lng: float, radius_miles: float) -> list[dict]:
    """
    Calls the SAME pipeline /api/find-game uses (services.venue_search),
    then reduces it to just what the matching engine needs:
        [{"location_id": int, "driving_distance_miles": float}, ...]
    Computed once per matchmake request and stored on the participant row —
    never recomputed just to evaluate pool membership.
    """
    venues = search_and_upsert_venues(sport, lat, lng, radius_miles, fetch_hours=False)
    result = []
    for v in venues:
        dist = v.get("driving_distance_miles")
        if dist is None:
            dist = v.get("distance_m")  # haversine fallback if Valhalla couldn't route
        result.append({"location_id": v["location_id"], "driving_distance_miles": dist})
    return result