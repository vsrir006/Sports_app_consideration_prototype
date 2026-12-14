"""
matchmaking_db.py
──────────────────
Repository layer for MatchmakingPool / MatchmakingParticipant.

Mirrors the pattern used across the rest of database/routes/*.py:
plain functions, own session per call, return JSON-safe dicts.

All pool-mutating operations (add_participant, finalize_pool,
expire_stale_pools) take a row lock on the pool via with_for_update()
before reading/writing participant counts, so two concurrent requests
can't both squeeze into the last open slot.
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session
from database.db import SessionLocal
from database.structs_py.matchmaking import MatchmakingPool, MatchmakingParticipant


# =============================================================================
#  HELPERS
# =============================================================================

def _pool_to_dict(pool: MatchmakingPool, include_participants: bool = True) -> dict:
    d = {
        "pool_id":               pool.pool_id,
        "sport":                 pool.sport,
        "window_start":          pool.window_start.isoformat() if pool.window_start else None,
        "window_end":            pool.window_end.isoformat() if pool.window_end else None,
        "is_rated":              pool.is_rated,
        "rating_restricted":     pool.rating_restricted,
        "minimum_rating":        float(pool.minimum_rating) if pool.minimum_rating is not None else None,
        "maximum_rating":        float(pool.maximum_rating) if pool.maximum_rating is not None else None,
        "min_players":           pool.min_players,
        "max_players":           pool.max_players,
        "status":                pool.status,
        "notice_deadline":       pool.notice_deadline.isoformat() if pool.notice_deadline else None,
        "expires_at":            pool.expires_at.isoformat() if pool.expires_at else None,
        "finalized_location_id": pool.finalized_location_id,
        "finalized_game_id":     pool.finalized_game_id,
        "created_at":            pool.created_at.isoformat() if pool.created_at else None,
    }
    if include_participants:
        d["participants"] = [_participant_to_dict(p) for p in pool.participants]
    return d


def _participant_to_dict(p: MatchmakingParticipant) -> dict:
    return {
        "participant_id":       p.participant_id,
        "pool_id":               p.pool_id,
        "uid":                   str(p.uid),
        "username_snapshot":     p.username_snapshot,
        "rating_snapshot":       float(p.rating_snapshot),
        "departure_lat":         p.departure_lat,
        "departure_lng":         p.departure_lng,
        "travel_radius_miles":   float(p.travel_radius_miles),
        "window_start":          p.window_start.isoformat() if p.window_start else None,
        "window_end":            p.window_end.isoformat() if p.window_end else None,
        "min_notice_minutes":    p.min_notice_minutes,
        "is_rated_pref":         p.is_rated_pref,
        "candidate_locations":   p.candidate_locations or [],
        "status":                p.status,
        "joined_at":             p.joined_at.isoformat() if p.joined_at else None,
    }


def _recompute_notice_deadline(session: Session, pool: MatchmakingPool):
    """notice_deadline = earliest (window_start - min_notice_minutes) across
    ACTIVE participants. Whoever needs the most advance notice sets the
    pace for the whole pool."""
    active = [p for p in pool.participants if p.status == "ACTIVE"]
    if not active:
        pool.notice_deadline = None
        return

    from datetime import timedelta
    deadlines = [
        p.window_start - timedelta(minutes=p.min_notice_minutes)
        for p in active
    ]
    pool.notice_deadline = min(deadlines)


# =============================================================================
#  CREATE POOL
# =============================================================================

def create_pool(
    sport:              str,
    window_start:       datetime,
    window_end:          datetime,
    is_rated:            bool,
    rating_restricted:   bool,
    minimum_rating:       float | None,
    maximum_rating:       float | None,
    min_players:          int,
    max_players:          int,
    expires_at:           datetime,
) -> dict:
    session: Session = SessionLocal()
    try:
        pool = MatchmakingPool(
            sport               = sport,
            window_start        = window_start,
            window_end           = window_end,
            is_rated             = is_rated,
            rating_restricted    = rating_restricted,
            minimum_rating       = Decimal(str(minimum_rating)) if minimum_rating is not None else None,
            maximum_rating       = Decimal(str(maximum_rating)) if maximum_rating is not None else None,
            min_players          = min_players,
            max_players          = max_players,
            status               = "SEARCHING",
            expires_at           = expires_at,
        )
        session.add(pool)
        session.commit()
        session.refresh(pool)
        return _pool_to_dict(pool)
    finally:
        session.close()


# =============================================================================
#  ADD PARTICIPANT  (locks pool row first — prevents overfill races)
# =============================================================================

def add_participant(
    pool_id:              int,
    uid:                   str,
    username_snapshot:     str,
    rating_snapshot:        float,
    departure_lat:          float,
    departure_lng:          float,
    travel_radius_miles:    float,
    window_start:           datetime,
    window_end:             datetime,
    min_notice_minutes:     int,
    candidate_locations:    list[dict],
    is_rated_pref:          bool | None = None,
) -> dict:
    """
    Returns {"success": True, "pool": dict} or {"error": "..."}.
    """
    session: Session = SessionLocal()
    try:
        pool = (
            session.query(MatchmakingPool)
            .filter_by(pool_id=pool_id)
            .with_for_update()
            .first()
        )
        if not pool:
            return {"error": "Pool not found"}
        if pool.status not in ("SEARCHING", "PROVISIONAL"):
            return {"error": f"Pool is {pool.status}, not accepting participants"}

        active_count = sum(1 for p in pool.participants if p.status == "ACTIVE")
        if active_count >= pool.max_players:
            return {"error": "Pool is full"}

        uid_obj = uuid.UUID(uid) if isinstance(uid, str) else uid
        already = any(str(p.uid) == str(uid_obj) and p.status == "ACTIVE" for p in pool.participants)
        if already:
            return {"error": "Already in this pool"}

        participant = MatchmakingParticipant(
            pool_id              = pool_id,
            uid                  = uid_obj,
            username_snapshot    = username_snapshot,
            rating_snapshot       = Decimal(str(rating_snapshot)),
            departure_lat         = departure_lat,
            departure_lng         = departure_lng,
            travel_radius_miles   = Decimal(str(travel_radius_miles)),
            window_start          = window_start,
            window_end            = window_end,
            min_notice_minutes    = min_notice_minutes,
            is_rated_pref         = is_rated_pref,
            candidate_locations   = candidate_locations,
            status                = "ACTIVE",
        )
        session.add(participant)
        session.flush()

        # Recompute pool notice_deadline with the new participant included
        session.refresh(pool)
        _recompute_notice_deadline(session, pool)

        if active_count + 1 >= pool.min_players and pool.status == "SEARCHING":
            pool.status = "PROVISIONAL"

        session.commit()
        session.refresh(pool)
        return {"success": True, "pool": _pool_to_dict(pool), "participant_id": participant.participant_id}
    finally:
        session.close()


# =============================================================================
#  READ
# =============================================================================

def get_pool(pool_id: int) -> dict | None:
    session: Session = SessionLocal()
    try:
        pool = session.query(MatchmakingPool).filter_by(pool_id=pool_id).first()
        return _pool_to_dict(pool) if pool else None
    finally:
        session.close()


def get_participant(participant_id: int) -> dict | None:
    session: Session = SessionLocal()
    try:
        p = session.query(MatchmakingParticipant).filter_by(participant_id=participant_id).first()
        return _participant_to_dict(p) if p else None
    finally:
        session.close()


def get_active_pools_for_sport(sport: str) -> list[dict]:
    """Pools still accepting participants (SEARCHING or PROVISIONAL),
    for the given sport. Used by the engine to look for a compatible
    pool before creating a new one."""
    session: Session = SessionLocal()
    try:
        pools = (
            session.query(MatchmakingPool)
            .filter(
                MatchmakingPool.sport == sport,
                MatchmakingPool.status.in_(["SEARCHING", "PROVISIONAL"]),
            )
            .order_by(MatchmakingPool.created_at)
            .all()
        )
        return [_pool_to_dict(p) for p in pools]
    finally:
        session.close()


# =============================================================================
#  STATUS TRANSITIONS
# =============================================================================

def finalize_pool(pool_id: int, location_id: int, game_id: int, matched_participant_ids: list[int]) -> dict:
    """
    Marks the pool MATCHED with the chosen location/game, marks the
    participants that made it into the game as MATCHED, and leaves any
    overflow participants (more compatible players than sport max allows)
    as EXPIRED_OVERFLOW so the frontend can prompt them to re-request.
    """
    session: Session = SessionLocal()
    try:
        pool = session.query(MatchmakingPool).filter_by(pool_id=pool_id).with_for_update().first()
        if not pool:
            return {"error": "Pool not found"}

        pool.status = "MATCHED"
        pool.finalized_location_id = location_id
        pool.finalized_game_id = game_id

        for p in pool.participants:
            if p.status != "ACTIVE":
                continue
            p.status = "MATCHED" if p.participant_id in matched_participant_ids else "EXPIRED_OVERFLOW"

        session.commit()
        session.refresh(pool)
        return {"success": True, "pool": _pool_to_dict(pool)}
    finally:
        session.close()


def cancel_participant(participant_id: int) -> dict:
    session: Session = SessionLocal()
    try:
        p = session.query(MatchmakingParticipant).filter_by(participant_id=participant_id).first()
        if not p:
            return {"error": "Participant not found"}
        if p.status != "ACTIVE":
            return {"error": f"Participant is already {p.status}"}

        p.status = "LEFT"
        session.flush()

        pool = session.query(MatchmakingPool).filter_by(pool_id=p.pool_id).with_for_update().first()
        remaining_active = sum(1 for pp in pool.participants if pp.status == "ACTIVE")

        if remaining_active == 0 and pool.status in ("SEARCHING", "PROVISIONAL"):
            pool.status = "CANCELLED"
        else:
            _recompute_notice_deadline(session, pool)
            if remaining_active < pool.min_players and pool.status == "PROVISIONAL":
                pool.status = "SEARCHING"

        session.commit()
        return {"success": True}
    finally:
        session.close()


def expire_stale_pools() -> int:
    """
    Cleanup pass: any SEARCHING/PROVISIONAL pool past its expires_at gets
    marked EXPIRED and its active participants marked LEFT. Called lazily
    from the GET status endpoint (and can also be run as a periodic job) —
    no scheduler dependency required for correctness.

    Returns the number of pools expired.
    """
    session: Session = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        stale = (
            session.query(MatchmakingPool)
            .filter(
                MatchmakingPool.status.in_(["SEARCHING", "PROVISIONAL"]),
                MatchmakingPool.expires_at < now,
            )
            .with_for_update()
            .all()
        )
        for pool in stale:
            pool.status = "EXPIRED"
            for p in pool.participants:
                if p.status == "ACTIVE":
                    p.status = "LEFT"
        session.commit()
        return len(stale)
    finally:
        session.close()


def force_expire_pool(pool_id: int):
    """Used by the engine when the notice_deadline has passed and no
    viable group/location could be assembled — terminal state, distinct
    from the generic expires_at sweep in expire_stale_pools()."""
    session: Session = SessionLocal()
    try:
        pool = session.query(MatchmakingPool).filter_by(pool_id=pool_id).with_for_update().first()
        if not pool:
            return
        pool.status = "EXPIRED"
        for p in pool.participants:
            if p.status == "ACTIVE":
                p.status = "LEFT"
        session.commit()
    finally:
        session.close()


def get_pools_needing_finalization() -> list[dict]:
    """PROVISIONAL/SEARCHING pools whose notice_deadline has passed —
    these must be finalized (or expired if under min_players) right now,
    not left waiting. Called from the GET status endpoint before reading
    pool state, so a poll from the frontend is what actually drives
    finalization rather than requiring a background worker."""
    session: Session = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        pools = (
            session.query(MatchmakingPool)
            .filter(
                MatchmakingPool.status.in_(["SEARCHING", "PROVISIONAL"]),
                MatchmakingPool.notice_deadline.isnot(None),
                MatchmakingPool.notice_deadline < now,
            )
            .all()
        )
        return [_pool_to_dict(p) for p in pools]
    finally:
        session.close()


def get_active_participant_for_uid(uid: str) -> dict | None:
    """
    Returns this user's current ACTIVE matchmaking participation, if any,
    across ANY pool/sport. Used by the engine to block a user from
    spinning up a second concurrent search — they must cancel or resolve
    the first before starting another.
    """
    session: Session = SessionLocal()
    try:
        uid_obj = uuid.UUID(uid) if isinstance(uid, str) else uid
        p = (
            session.query(MatchmakingParticipant)
            .join(MatchmakingPool)
            .filter(
                MatchmakingParticipant.uid == uid_obj,
                MatchmakingParticipant.status == "ACTIVE",
                MatchmakingPool.status.in_(["SEARCHING", "PROVISIONAL"]),
            )
            .first()
        )
        return _participant_to_dict(p) if p else None
    finally:
        session.close()