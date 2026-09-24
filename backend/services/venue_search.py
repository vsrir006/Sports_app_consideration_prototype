"""
venue_search.py
────────────────
Single source of truth for "given a sport + lat/lng + radius, find nearby
venues" — Google Places → Haversine trim → upsert into Locations →
Valhalla driving distance.

Extracted out of server.py's /api/find-game handler so it can be reused
by the matchmaking engine (candidate location generation) WITHOUT
duplicating the Google Places / Haversine / Valhalla call sequence.

server.py's /api/find-game route should now just call
search_and_upsert_venues() and jsonify the result — no behavior change,
just moved code.
"""

import math
import os
import time

import requests
from dotenv import load_dotenv

from database.routes.location_db import upsert_location
from database.routes.valhalla import get_matrix

load_dotenv()
API_KEY = os.getenv("API_KEY")


def haversine_miles(lat1, lng1, lat2, lng2) -> float:
    R    = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a    = (math.sin(dlat / 2) ** 2
            + math.cos(math.radians(lat1))
            * math.cos(math.radians(lat2))
            * math.sin(dlng / 2) ** 2)
    return (R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))) / 1.609


def get_place_hours(place_id: str):
    url    = "https://maps.googleapis.com/maps/api/place/details/json"
    params = {"place_id": place_id, "fields": "opening_hours", "key": API_KEY}
    try:
        res  = requests.get(url, params=params, timeout=5)
        data = res.json()
        return data.get("result", {}).get("opening_hours", {}).get("weekday_text")
    except Exception:
        return None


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

    Each result:
        {
            "place_name": str,
            "distance_m": float,               # haversine miles
            "driving_distance_miles": float|None,
            "driving_time_minutes": float|None,
            "distance_source": "valhalla"|"haversine",
            "hours": list[str]|None,
            "lat": float, "lng": float,
            "location_id": int,
            "sports": list[str],
        }

    This is exactly the logic that used to live inline in
    server.py's find_game() — moved here so matchmaking can call it
    without re-implementing the Places/Haversine/Valhalla sequence.
    """
    radius_metres   = radius_miles * 1609.34
    url             = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
    all_locations   = []
    next_page_token = None

    # NOTE: preserves the existing single-page behavior (range(1)) —
    # not changing pagination semantics as part of this refactor.
    for _page in range(1):
        params = (
            {"pagetoken": next_page_token, "key": API_KEY}
            if next_page_token else
            {"location": f"{user_lat},{user_lng}", "radius": radius_metres,
             "keyword": sport, "key": API_KEY}
        )

        try:
            response = requests.get(url, params=params, timeout=10)
            response.raise_for_status()
            places_data = response.json()
        except requests.RequestException as e:
            raise RuntimeError(f"Google Maps request failed: {e}") from e

        if places_data.get("status") not in ("OK", "ZERO_RESULTS"):
            raise RuntimeError(
                f"Google Maps error: {places_data.get('status')} "
                f"{places_data.get('error_message', '')}"
            )

        for place in places_data.get("results", []):
            place_lat = place["geometry"]["location"]["lat"]
            place_lng = place["geometry"]["location"]["lng"]

            distance = haversine_miles(user_lat, user_lng, place_lat, place_lng)
            if distance > radius_miles:
                continue

            record = upsert_location(
                place_name       = place["name"],
                latitude         = place_lat,
                longitude        = place_lng,
                address          = place.get("vicinity", ""),
                google_place_id  = place["place_id"],
                sport            = sport,
            )

            hours = get_place_hours(place["place_id"]) if fetch_hours else None

            all_locations.append({
                "place_name":  place["name"],
                "distance_m":  round(distance, 2),
                "hours":       hours,
                "lat":         place_lat,
                "lng":         place_lng,
                "location_id": record.location_id,
                "sports":      record.sports,
            })

        next_page_token = places_data.get("next_page_token")
        if not next_page_token:
            break
        time.sleep(2)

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
        # Valhalla being down/unreachable shouldn't break the whole
        # endpoint — fall back to Haversine-only distance for everyone.
        # Printing the full exception (not just a generic message) tells
        # you WHY it failed — connection refused (wrong VALHALLA_URL /
        # container not running) vs malformed request vs something else.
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
        # Per-location None (rather than the whole batch failing) means
        # Valhalla responded fine but couldn't route to THAT specific
        # point — usually because it's outside the OSM extract the tiles
        # were built for.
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