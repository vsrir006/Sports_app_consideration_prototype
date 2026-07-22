"""
location_db.py
──────────────
Handles all read/write operations for the locations database (locations.json).

Structure of locations.json:
{
  "<location_id>": {
    "location_id": "abc123",          # hash of name + rounded lat/lng
    "name":        "LA Fitness",
    "lat":         34.138,
    "lng":         -117.560,
    "addr":        "123 Main St",     # from Place Details (optional for now)
    "sports":      ["Basketball", "Volleyball"],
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

Scaling path (when ready to move off JSON):
  1. SQLite  — swap _load/_save for sqlite3 calls, same logic
  2. PostgreSQL — swap for psycopg2 / SQLAlchemy, same logic
  3. MongoDB  — swap for pymongo, almost identical since we already use dicts
  The public functions (upsert_location, get_location, add_leaderboard_entry)
  stay the same regardless of backend — only the private _load/_save change.
"""

import hashlib
import json
import os
from datetime import datetime
from zoneinfo import ZoneInfo

LOCAL_TZ   = ZoneInfo("America/Los_Angeles")
BASE_DIR   = os.path.dirname(os.path.abspath(__file__))
DATA_DIR   = os.path.join(BASE_DIR, "data")
DB_FILE    = os.path.join(DATA_DIR, "locations.json")

os.makedirs(DATA_DIR, exist_ok=True)


# ══════════════════════════════════════════════════════════════════════════════
#  PRIVATE — storage layer (swap these two functions to change backend)
# ══════════════════════════════════════════════════════════════════════════════

def _load() -> dict:
    """Load the full locations database."""
    if not os.path.exists(DB_FILE):
        return {}
    with open(DB_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def _save(db: dict):
    """Persist the full locations database."""
    with open(DB_FILE, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2, ensure_ascii=False)


# ══════════════════════════════════════════════════════════════════════════════
#  PRIVATE — helpers
# ══════════════════════════════════════════════════════════════════════════════

def _make_location_id(name: str, lat: float, lng: float) -> str:
    """
    Deterministic ID based on name + coordinates rounded to 4 decimal places
    (~11 m precision). Same venue will always produce the same ID.
    """
    key = f"{name.strip().lower()}|{round(lat, 4)}|{round(lng, 4)}"
    return hashlib.md5(key.encode()).hexdigest()[:12]


def _now() -> str:
    return datetime.now(LOCAL_TZ).isoformat()


def _coords_match(existing_lat: float, existing_lng: float,
                  new_lat: float,      new_lng: float,
                  tolerance: float = 0.0002) -> bool:
    """
    Secondary guard: treat two coords as the same location if they're within
    ~20 m of each other (handles minor GPS drift between searches).
    """
    return (abs(existing_lat - new_lat) < tolerance and
            abs(existing_lng - new_lng) < tolerance)


# ══════════════════════════════════════════════════════════════════════════════
#  PUBLIC API
# ══════════════════════════════════════════════════════════════════════════════

def upsert_location(name: str, lat: float, lng: float,
                    sport: str, addr: str = "") -> dict:
    """
    Insert or update a location record.

    - If a location with the same name + coordinates already exists:
        → append the sport to its sports list (if not already there)
        → update updated_at timestamp
    - If it doesn't exist:
        → create a new record with this sport

    Returns the final location record.
    """
    db          = _load()
    location_id = _make_location_id(name, lat, lng)

    if location_id in db:
        record = db[location_id]

        # Double-check coordinates match (guard against hash collision)
        if _coords_match(record["lat"], record["lng"], lat, lng):
            # Append sport if not already listed
            if sport and sport not in record["sports"]:
                record["sports"].append(sport)
            record["updated_at"] = _now()
            _save(db)
            return record

    # ── New location ──────────────────────────────────────────────────────────
    record = {
        "location_id":      location_id,
        "name":             name,
        "lat":              lat,
        "lng":              lng,
        "addr":             addr,
        "sports":           [sport] if sport else [],
        "leaderboard":      [],
        "recent_games_num": 0,
        "created_at":       _now(),
        "updated_at":       _now(),
    }
    db[location_id] = record
    _save(db)
    return record


def get_location(name: str, lat: float, lng: float) -> dict | None:
    """
    Look up a location by name + coordinates.
    Returns the record or None if not found.
    """
    db          = _load()
    location_id = _make_location_id(name, lat, lng)
    return db.get(location_id)


def get_all_locations() -> list:
    """Return all location records as a list."""
    return list(_load().values())


def add_leaderboard_entry(name: str, lat: float, lng: float,
                          sport: str, player_name: str,
                          player_uid: str, player_rate: int) -> dict | None:
    """
    Add or update a leaderboard entry for a specific sport at a location.

    - If the player already has an entry for this sport at this location,
      update their rating.
    - Otherwise append a new entry.

    Returns the updated location record, or None if location not found.
    """
    db          = _load()
    location_id = _make_location_id(name, lat, lng)

    if location_id not in db:
        return None

    record = db[location_id]
    entry  = {
        "sport":       sport,
        "player_name": player_name,
        "player_uid":  player_uid,
        "player_rate": player_rate,
    }

    # Update existing entry if player already on leaderboard for this sport
    for i, existing in enumerate(record["leaderboard"]):
        if existing["player_uid"] == player_uid and existing["sport"] == sport:
            record["leaderboard"][i] = entry
            record["updated_at"]     = _now()
            _save(db)
            return record

    # New entry
    record["leaderboard"].append(entry)
    record["updated_at"] = _now()
    _save(db)
    return record


def increment_recent_games(name: str, lat: float, lng: float) -> dict | None:
    """Increment the recent_games_num counter for a location."""
    db          = _load()
    location_id = _make_location_id(name, lat, lng)

    if location_id not in db:
        return None

    db[location_id]["recent_games_num"] += 1
    db[location_id]["updated_at"]        = _now()
    _save(db)
    return db[location_id]


def get_leaderboard(name: str, lat: float, lng: float,
                    sport: str | None = None) -> list:
    """
    Get the leaderboard for a location, optionally filtered by sport,
    sorted by player_rate descending.
    """
    record = get_location(name, lat, lng)
    if not record:
        return []

    board = record["leaderboard"]
    if sport:
        board = [e for e in board if e["sport"] == sport]

    return sorted(board, key=lambda e: e["player_rate"], reverse=True)