"""

Thin client around a self-hosted Valhalla instance (see docker-compose.yml).

Two Valhalla endpoints are used, for different jobs:

- /sources_to_targets (the "Matrix API"): cheap, one-to-many distance
  and time lookups with NO route geometry. This is what find_game()
  uses to get real driving distance for every candidate location
  Google Places returned, in a single batched call.

- /route: full turn-by-turn route with geometry (an encoded polyline).
  More expensive, so only called for a single location the user has
  actually selected (e.g. a "get directions" screen for one venue),
  not for a whole list of candidates.
"""

import os
import requests

VALHALLA_URL = os.getenv("VALHALLA_URL", "http://localhost:8002")


def _to_valhalla_point(lat: float, lon: float) -> dict:
    return {"lat": lat, "lon": lon}


def get_matrix(
    origin: tuple[float, float],
    destinations: list[tuple[float, float]],
    costing: str = "auto",
    timeout: float = 5.0,
) -> list[dict | None]:
    """
    One user location -> many candidate locations.

    origin: (lat, lng) of the user
    destinations: list of (lat, lng), one per candidate location
    costing: "auto" (driving), "pedestrian" (walking), "bicycle", etc.
    THIS can be built into the frontend at a different date where the user can select the transportation time.
    Returns a list of dicts, one per destination, in the SAME order
    they were passed in:
        [{"distance_miles": 4.2, "time_minutes": 11.3}, ...]

    A None entry means Valhalla couldn't route to that destination
    (e.g. it's outside the loaded tile extract, or unreachable by road).
    """
    if not destinations:
        return []

    payload = {
        "sources": [_to_valhalla_point(*origin)],
        "targets": [_to_valhalla_point(lat, lng) for lat, lng in destinations],
        "costing": costing,
        "units": "miles",
    }

    try:
        resp = requests.post(f"{VALHALLA_URL}/sources_to_targets", json=payload, timeout=timeout)
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as exc:
        # Caller (find_game) should fall back to Haversine-only if this
        # raises or returns all-None - Valhalla being down shouldn't
        # take the whole endpoint down.
        raise RuntimeError(f"Valhalla matrix request failed: {exc}") from exc

    row = data["sources_to_targets"][0]
    results = []
    for cell in row:
        if cell is None or cell.get("distance") is None:
            results.append(None)
            continue
        results.append({
            "distance_miles": cell["distance"],
            "time_minutes": cell["time"] / 60.0,
        })
    return results


def get_route(
    origin: tuple[float, float],
    destination: tuple[float, float],
    costing: str = "auto",
    timeout: float = 5.0,
) -> dict:
    """
    Full route with turn-by-turn geometry for ONE origin/destination pair.
    Use for a "get directions to this venue" screen, after the user has
    picked a specific location - not for ranking a list of candidates.

    Returns:
        {
            "distance_miles": float,
            "time_minutes": float,
            "shape": str,  # encoded polyline, precision 6
        }
    """
    payload = {
        "locations": [
            _to_valhalla_point(*origin),
            _to_valhalla_point(*destination),
        ],
        "costing": costing,
        "units": "miles",
    }

    resp = requests.post(f"{VALHALLA_URL}/route", json=payload, timeout=timeout)
    resp.raise_for_status()
    data = resp.json()

    leg = data["trip"]["legs"][0]
    summary = data["trip"]["summary"]

    return {
        "distance_miles": summary["length"],
        "time_minutes": summary["time"] / 60.0,
        "shape": leg["shape"],
    }