"""
game_db.py
──────────
Repository layer for the Games table.
Mirrors the pattern established in location_db.py and user_db.py.
"""

import uuid
import math
from datetime import datetime
from decimal import Decimal

from sqlalchemy.orm import Session
from database.db import SessionLocal
from database.structs_py.game import Game


# =============================================================================
#  HELPERS
# =============================================================================

def _game_to_dict(game: Game) -> dict:
    """Serialize a Game ORM object to a JSON-safe dict."""
    return {
        "game_id":               game.game_id,
        "game_name":             game.game_name,
        "game_sport":            game.game_sport,
        "host_uid":              str(game.host_uid),
        "host_username":         game.host_username,
        "rated_unrated":         game.rated_unrated,
        "game_time":             game.game_time,
        "scheduled_time":        game.scheduled_time.isoformat() if game.scheduled_time else None,
        "max_players":           game.max_players,
        "player_uids":           game.player_uids      or [],
        "player_usernames":      game.player_usernames or [],
        "player_ratings":        game.player_ratings   or [],
        "average_rating":        float(game.average_rating) if game.average_rating else None,
        "status":                game.status,
        "location_id":           game.location_id,
        "location_lat_lng":      game.location_lat_lng or [],
        "is_private":            game.is_private,
        "is_rated":              game.is_rated,
        "rating_restricted":     game.rating_restricted,
        "minimum_rating":        float(game.minimum_rating) if game.minimum_rating else None,
        "maximum_rating":        float(game.maximum_rating) if game.maximum_rating else None,
        "is_matchmade":          game.is_matchmade,
        "join_requires_approval":game.join_requires_approval,
        "created_at":            game.created_at.isoformat() if game.created_at else None,
        "place_name":            game.location.place_name if game.location else None,
    }


# =============================================================================
#  CREATE
# =============================================================================

def create_game(
    host_uid:               str,
    host_username:          str,
    host_rating:            float,
    game_name:              str,
    game_sport:             str,
    location_id:            int,
    location_lat:           float,
    location_lng:           float,
    scheduled_time:         datetime,
    max_players:            int,
    game_time:              str  = "",
    is_private:             bool = False,
    is_rated:               bool = True,
    rating_restricted:      bool = False,
    minimum_rating:         float | None = None,
    maximum_rating:         float | None = None,
    join_requires_approval: bool = False,
) -> dict:
    """
    Create a new game. Host is automatically added as the first player.
    Returns a JSON-safe dict.
    """
    session: Session = SessionLocal()
    try:
        uid = uuid.UUID(host_uid) if isinstance(host_uid, str) else host_uid

        game = Game(
            game_name              = game_name,
            host_uid               = uid,
            host_username          = host_username,
            game_sport             = game_sport,
            sport                  = game_sport,
            location_id            = location_id,
            location_lat_lng       = [str(location_lat), str(location_lng)],
            scheduled_time         = scheduled_time,
            max_players            = max_players,
            game_time              = game_time,
            is_private             = is_private,
            is_rated               = is_rated,
            rated_unrated          = is_rated,
            rating_restricted      = rating_restricted,
            minimum_rating         = Decimal(str(minimum_rating)) if minimum_rating else None,
            maximum_rating         = Decimal(str(maximum_rating)) if maximum_rating else None,
            join_requires_approval = join_requires_approval,
            is_matchmade           = False,
            status                 = "open",
            player_uids            = [str(host_uid)],
            player_usernames       = [host_username],
            player_ratings         = [str(host_rating)],
            average_rating         = Decimal(str(round(host_rating, 2))),
        )

        session.add(game)
        session.commit()
        session.refresh(game)
        return _game_to_dict(game)

    finally:
        session.close()


# =============================================================================
#  JOIN
# =============================================================================

def join_game(
    game_id:         int,
    player_uid:      str,
    player_username: str,
    player_rating:   float,
) -> dict:
    """
    Add a player to a game.
    Returns { "success": True, "game": dict } or { "error": "..." }
    """
    session: Session = SessionLocal()
    try:
        game = session.query(Game).filter_by(game_id=game_id).with_for_update().first()

        if not game:
            return {"error": "Game not found"}
        if game.status != "open":
            return {"error": f"Game is {game.status}"}

        current_count = len(game.player_uids or [])
        if current_count >= (game.max_players or 999):
            return {"error": "Game is full"}

        uid_str = str(player_uid)
        if uid_str in (game.player_uids or []):
            return {"error": "Already in this game"}

        if game.rating_restricted:
            if game.minimum_rating and player_rating < float(game.minimum_rating):
                return {"error": f"Minimum rating of {game.minimum_rating} required"}
            if game.maximum_rating and player_rating > float(game.maximum_rating):
                return {"error": f"Maximum rating of {game.maximum_rating} allowed"}

        game.player_uids      = (game.player_uids      or []) + [uid_str]
        game.player_usernames = (game.player_usernames or []) + [player_username]
        game.player_ratings   = (game.player_ratings   or []) + [str(player_rating)]

        if len(game.player_uids) >= (game.max_players or 999):
            game.status = "full"

        ratings = [float(r) for r in game.player_ratings if r]
        if ratings:
            game.average_rating = Decimal(str(round(sum(ratings) / len(ratings), 2)))

        session.commit()
        session.refresh(game)
        return {"success": True, "game": _game_to_dict(game)}

    finally:
        session.close()


# =============================================================================
#  READ
# =============================================================================

def get_game(game_id: int) -> dict | None:
    session: Session = SessionLocal()
    try:
        game = session.query(Game).filter_by(game_id=game_id).first()
        return _game_to_dict(game) if game else None
    finally:
        session.close()


def get_games_by_location(location_id: int) -> list[dict]:
    session: Session = SessionLocal()
    try:
        games = (
            session.query(Game)
            .filter_by(location_id=location_id, status="open")
            .order_by(Game.scheduled_time)
            .all()
        )
        return [_game_to_dict(g) for g in games]
    finally:
        session.close()


def find_games_in_radius(
    center_lat:   float,
    center_lng:   float,
    radius_miles: float,
    sport:        str | None = None,
) -> list[dict]:
    """
    Bounding box search — haversine filtering happens client-side.
    1 degree lat ≈ 69 miles; 1 degree lng ≈ 69*cos(lat) miles.
    """
    from database.structs_py.location import Location

    lat_delta = radius_miles / 69.0
    lng_delta = radius_miles / (69.0 * math.cos(math.radians(center_lat)))

    min_lat, max_lat = center_lat - lat_delta, center_lat + lat_delta
    min_lng, max_lng = center_lng - lng_delta, center_lng + lng_delta

    session: Session = SessionLocal()
    try:
        query = (
            session.query(Game)
            .join(Game.location)
            .filter(
                Game.status == "open",
                Location.latitude.between(min_lat, max_lat),
                Location.longitude.between(min_lng, max_lng),
            )
        )
        if sport:
            query = query.filter(Game.game_sport == sport)

        return [_game_to_dict(g) for g in query.order_by(Game.scheduled_time).all()]
    finally:
        session.close()


def get_user_hosted_games(host_uid: str) -> list[dict]:
    session: Session = SessionLocal()
    try:
        uid   = uuid.UUID(host_uid) if isinstance(host_uid, str) else host_uid
        games = (
            session.query(Game)
            .filter_by(host_uid=uid)
            .order_by(Game.scheduled_time.desc())
            .all()
        )
        return [_game_to_dict(g) for g in games]
    finally:
        session.close()


def get_user_joined_games(player_uid: str) -> list[dict]:
    """Uses PostgreSQL array contains operator on player_uids column."""
    session: Session = SessionLocal()
    try:
        games = (
            session.query(Game)
            .filter(
                Game.player_uids.contains([str(player_uid)]),
                Game.status == "open",
            )
            .order_by(Game.scheduled_time)
            .all()
        )
        return [_game_to_dict(g) for g in games]
    finally:
        session.close()


# =============================================================================
#  CANCEL
# =============================================================================

def cancel_game(game_id: int, requesting_uid: str) -> dict:
    session: Session = SessionLocal()
    try:
        game = session.query(Game).filter_by(game_id=game_id).first()
        if not game:
            return {"error": "Game not found"}
        if str(game.host_uid) != str(requesting_uid):
            return {"error": "Only the host can cancel this game"}
        game.status = "cancelled"
        session.commit()
        return {"success": True}
    finally:
        session.close()