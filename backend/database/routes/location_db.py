"""
location_db.py
──────────────
Handles all read/write operations for the locations database (locations.json).
This will be the format all data from the location api will be stored within the backend server 
Structure of locations.json:
{
  "<location_id>": {
    "location_id": "abc123",          # hash of name + rounded lat/lng
    "name":        "LA Fitness",
    "lat":         34.138,
    "lng":         -117.560,
    "addr":        "123 Main St",     # from Place Details (yet to be implemented because i dont think the frontend pushes this at the moment.)
    "sports":      ["Basketball", "Volleyball"], #stored as a list
    "leaderboard": [
      {
        "sport":       "Basketball",
        "player_name": "John Smith",
        "player_uid":  "A1B2C3D4E5F6G",
        "player_rate": 1450
      }
    ],
    "recent_games_num": 0,
    "created_at":  "2026-01-01T00:00:00",
    "updated_at":  "2026-01-01T00:00:00"
  }
}

"""

"""
location_db.py
--------------
Repository layer for the Locations table.
"""

from sqlalchemy.orm import Session

from database.db import SessionLocal
from database.structs_py.location import Location


# =============================================================================
# PUBLIC API
# =============================================================================
from sqlalchemy.orm import Session

from database.db import SessionLocal
from database.structs_py.location import Location


# =============================================================================
# PUBLIC API
# =============================================================================

def upsert_location(
    place_name: str,
    address: str,
    latitude: float,
    longitude: float,
    google_place_id: str,
    sport: str,
) -> Location:
    """
    Insert a location if it doesn't already exist.

    If it already exists:
        • increment times_used
        • append the searched sport if it isn't already stored
    """

    session: Session = SessionLocal()

    try:
        location = (
            session.query(Location)
            .filter_by(google_place_id=google_place_id)
            .first()
        )

        if location:
            location.times_used += 1

            if location.sports is None:
                location.sports = []
            if sport not in location.sports:
                location.sports = location.sports + [sport]
        else:
            location = Location(
                place_name=place_name,
                address=address,
                latitude=latitude,
                longitude=longitude,
                google_place_id=google_place_id,
                times_used=1,
                sports=[sport],
            )

            session.add(location)

        session.commit()
        print(location.sports)
        session.refresh(location)

        return location

    finally:
        session.close()


def get_location(google_place_id: str) -> Location | None:
    """
    Returns a location given its Google Place ID.
    """

    session: Session = SessionLocal()

    try:
        return (
            session.query(Location)
            .filter_by(google_place_id=google_place_id)
            .first()
        )

    finally:
        session.close()

def get_location_by_id(location_id: int) -> Location | None:
    """
    Additive lookup by primary key. get_location() above is keyed by
    google_place_id (pre-existing behavior, left untouched) — this is a
    separate function so the matchmaking engine can fetch a Location by
    its numeric location_id (which is what's stored on candidate lists,
    Games.location_id, etc.) without disturbing anything already calling
    get_location().
    """
    session: Session = SessionLocal()
    try:
        return (
            session.query(Location)
            .filter_by(location_id=location_id)
            .first()
        )
    finally:
        session.close()

def find_locations_near(
    sport: str,
    latitude: float,
    longitude: float,
    radius_miles: float,
    limit: int = 300,
) -> list[Location]:
    """
    Venues inside a box around (latitude, longitude) that list `sport`, or
    whose name mentions it. The box is a cheap pre-filter on the lat/lng
    index; callers trim to the exact radius with haversine afterwards.
    """
    import math
    from sqlalchemy import and_, or_

    dlat = radius_miles / 69.0
    dlng = radius_miles / (69.0 * max(math.cos(math.radians(latitude)), 0.01))

    session: Session = SessionLocal()
    try:
        return (
            session.query(Location)
            .filter(
                and_(
                    Location.latitude.between(latitude - dlat, latitude + dlat),
                    Location.longitude.between(longitude - dlng, longitude + dlng),
                ),
                or_(
                    Location.sports.any(sport),
                    Location.place_name.ilike(f"%{sport}%"),
                ),
            )
            .limit(limit)
            .all()
        )
    finally:
        session.close()


def get_all_locations() -> list[Location]:
    """
    Returns every location in the database.
    """

    session: Session = SessionLocal()

    try:
        return session.query(Location).all()

    finally:
        session.close()


# =============================================================================
# PLACEHOLDERS
# These will move into their own repository once we build the remaining models.
# =============================================================================

def add_leaderboard_entry(*args, **kwargs):
    raise NotImplementedError(
        "LocationLeaderboard model not implemented yet."
    )


def increment_recent_games(*args, **kwargs):
    raise NotImplementedError(
        "Location model update pending."
    )


def get_leaderboard(*args, **kwargs):
    raise NotImplementedError(
        "LocationLeaderboard model not implemented yet."
    )
