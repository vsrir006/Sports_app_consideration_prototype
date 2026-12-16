"""
venue_search.py
────────────────
Single source of truth for "given a sport + lat/lng + radius, find nearby
venues": Locations table (filled from OpenStreetMap by import_venues.py)
→ Haversine trim → Valhalla driving distance.

Used by /api/find-game and by the matchmaking engine. No external venue
service is called at search time, so a search can't fail because a
public server is busy.
"""

import math

from database.routes.location_db import find_locations_near
from database.routes.valhalla import get_matrix

MAX_CANDIDATES = 30  # caps the Valhalla matrix size

# Case-insensitive lookup to the exact names stored by import_venues.py.
APP_SPORTS = ["Basketball", "Soccer", "Baseball", "Volleyball", "Tennis", "Badminton",
              "Football", "Flag Football", "Pickleball", "Table Tennis"]


def haversine_miles(lat1, lng1, lat2, lng2) -> float:
    R    = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a    = (math.sin(dlat / 2) ** 2
            + math.cos(math.radians(lat1))
            * math.cos(math.radians(lat2))
            * math.sin(dlng / 2) ** 2)
    return (R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))) / 1.609


def _canonical_sport(sport: str) -> str:
    s = sport.strip()
    for name in APP_SPORTS:
        if name.lower() == s.lower():
            return name
    return s.title()


def search_and_upsert_venues(
    sport: str,
    user_lat: float,
    user_lng: float,
    radius_miles: float,
    fetch_hours: bool = True,
) -> list[dict]:
    """
    Returns venues within radius_miles, sorted by real driving distance
    (falls back to straight-line if Valhalla can't route to a given point).
    Name kept from when this also saved Google results, so callers don't change.

    Each result:
        {
            "place_name": str,
            "address": str,
            "distance_m": float,               # haversine miles (name kept for the app)
            "driving_distance_miles": float|None,
            "driving_time_minutes": float|None,
            "distance_source": "valhalla"|"haversine",
            "hours": list[str]|None,           # one raw OSM string, e.g. ["Mo-Fr 09:00-21:00"]
            "indoor": bool,
            "lat": float, "lng": float,
            "location_id": int,
            "sports": list[str],
        }
    """
    sport = _canonical_sport(sport)
    rows = find_locations_near(sport, user_lat, user_lng, radius_miles)
    if not rows:
        print(f"[venue_search] no {sport} venues in the database near "
              f"({user_lat:.3f}, {user_lng:.3f}). If this is unexpected, run import_venues.py.")

    # Haversine trim, then keep the closest MAX_CANDIDATES for the matrix call.
    candidates = []
    for r in rows:
        d = haversine_miles(user_lat, user_lng, r.latitude, r.longitude)
        if d <= radius_miles:
            candidates.append((d, r))
    candidates.sort(key=lambda c: c[0])
    candidates = candidates[:MAX_CANDIDATES]

    all_locations = []
    for d, r in candidates:
        all_locations.append({
            "place_name":  r.place_name,
            "address":     r.address or "",
            "distance_m":  round(d, 2),
            "hours":       [r.opening_hours] if (fetch_hours and r.opening_hours) else None,
            "indoor":      bool(r.indoor),
            "lat":         r.latitude,
            "lng":         r.longitude,
            "location_id": r.location_id,
            "sports":      r.sports or [],
        })

    if not all_locations:
        return []

    # ── Real driving distance via Valhalla (single batched matrix call) ──────
    destinations = [(loc["lat"], loc["lng"]) for loc in all_locations]
    try:
        matrix_results = get_matrix(
            origin       = (user_lat, user_lng),
            destinations = destinations,
            costing      = "auto",
        )
    except Exception as exc:
        print(f"[venue_search] Valhalla matrix call failed entirely, "
              f"falling back to Haversine for all {len(all_locations)} location(s).")
        print(f"[venue_search] Underlying error: {exc!r}")
        matrix_results = [None] * len(all_locations)

    fallback_count = 0
    for loc, route_info in zip(all_locations, matrix_results):
        if route_info is not None:
            loc["driving_distance_miles"] = round(route_info["distance_miles"], 2)
            loc["driving_time_minutes"]   = round(route_info["time_minutes"], 1)
            loc["distance_source"]        = "valhalla"
        else:
            loc["driving_distance_miles"] = None
            loc["driving_time_minutes"]   = None
            loc["distance_source"]        = "haversine"
            fallback_count += 1

    if fallback_count:
        print(f"[venue_search] {fallback_count}/{len(all_locations)} location(s) fell back "
              f"to Haversine (outside the built tile extract, most likely).")

    all_locations = [
        loc for loc in all_locations
        if loc["driving_distance_miles"] is None or loc["driving_distance_miles"] <= radius_miles
    ]
    all_locations.sort(
        key=lambda x: (
            x["driving_distance_miles"] is None,
            x["driving_distance_miles"] if x["driving_distance_miles"] is not None else x["distance_m"],
        )
    )
    return all_locations
