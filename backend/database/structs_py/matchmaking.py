"""
matchmaking.py
──────────────
SQLAlchemy models for automatic matchmaking.

MatchmakingPool         — a temporary "waiting room" for a sport/time-window,
                           NOT a Game. Converted into a real Games row (via
                           the existing create_game/join_game repository
                           functions) once a viable group + location is found.

MatchmakingParticipant   — one user's active matchmaking request within a
                           pool. Holds snapshots (username, rating) rather
                           than a live join, and a pre-computed candidate
                           location list (with per-location driving
                           distance) so the engine never has to re-call
                           Google Places / Valhalla just to check pool
                           membership.
"""

from sqlalchemy import (
    Column, String, Integer, Numeric, Boolean,
    DateTime, ForeignKey, Float,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database.db import Base


class MatchmakingPool(Base):
    __tablename__ = "matchmaking_pools"

    pool_id = Column(Integer, primary_key=True, autoincrement=True)

    sport = Column(String(40), nullable=False)

    # Desired playing window (not a single instant — participants can
    # have narrower windows within this, checked at the participant level)
    window_start = Column(DateTime(timezone=True), nullable=False)
    window_end   = Column(DateTime(timezone=True), nullable=False)

    is_rated          = Column(Boolean, nullable=False, default=True)
    rating_restricted = Column(Boolean, nullable=False, default=False)
    minimum_rating     = Column(Numeric(6, 2), nullable=True)
    maximum_rating     = Column(Numeric(6, 2), nullable=True)

    # Snapshotted from sport_config at creation time so a later config
    # change doesn't retroactively change an in-flight pool's target size.
    min_players = Column(Integer, nullable=False)
    max_players = Column(Integer, nullable=False)

    # SEARCHING | PROVISIONAL | MATCHED | EXPIRED | CANCELLED
    status = Column(String(20), nullable=False, default="SEARCHING")

    # Earliest (soonest) notice_deadline across current participants.
    # Recomputed whenever participants join/leave. Once this passes,
    # the engine finalizes (or expires) the pool — no more venue changes.
    notice_deadline = Column(DateTime(timezone=True), nullable=True)

    # Hard outer lifetime — cleanup safety net independent of notice_deadline
    # (e.g. a pool with no notice_deadline yet, or one nobody ever finalizes).
    expires_at = Column(DateTime(timezone=True), nullable=False)

    finalized_location_id = Column(Integer, ForeignKey("locations.location_id"), nullable=True)
    finalized_game_id     = Column(Integer, ForeignKey("games.game_id"), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    participants = relationship(
        "MatchmakingParticipant",
        back_populates="pool",
        cascade="all, delete-orphan",
    )

    def __repr__(self):
        return f"<MatchmakingPool(id={self.pool_id}, sport='{self.sport}', status='{self.status}')>"


class MatchmakingParticipant(Base):
    __tablename__ = "matchmaking_participants"

    participant_id = Column(Integer, primary_key=True, autoincrement=True)
    pool_id        = Column(Integer, ForeignKey("matchmaking_pools.pool_id"), nullable=False)

    uid = Column(UUID(as_uuid=True), ForeignKey("users.uid"), nullable=False)

    # Snapshots — authoritative for THIS request even if the user's live
    # profile/rating changes later. Mirrors the pattern already used for
    # player_usernames/player_ratings on Games.
    username_snapshot = Column(String(30), nullable=False)
    rating_snapshot    = Column(Numeric(6, 2), nullable=False)

    departure_lat       = Column(Float, nullable=False)
    departure_lng        = Column(Float, nullable=False)
    travel_radius_miles  = Column(Numeric(6, 2), nullable=False)

    # This participant's own desired window — must overlap the pool's
    # window_start/window_end. Kept per-participant since different
    # users in the same pool may have slightly different flexibility.
    window_start = Column(DateTime(timezone=True), nullable=False)
    window_end   = Column(DateTime(timezone=True), nullable=False)

    min_notice_minutes = Column(Integer, nullable=False, default=60)

    # None = no preference; True/False = must match pool.is_rated
    is_rated_pref = Column(Boolean, nullable=True)

    # Pre-computed candidate locations for THIS participant, generated
    # once via services/venue_search.py at request time.
    # [{"location_id": 12, "driving_distance_miles": 3.4}, ...]
    # Stored so the engine can rank groups/locations without re-hitting
    # Google Places or Valhalla on every pool evaluation.
    candidate_locations = Column(JSONB, nullable=False, default=list)

    # ACTIVE | MATCHED | LEFT
    status = Column(String(20), nullable=False, default="ACTIVE")

    joined_at = Column(DateTime(timezone=True), server_default=func.now())

    pool = relationship("MatchmakingPool", back_populates="participants")
    user = relationship("User", foreign_keys=[uid])

    def __repr__(self):
        return f"<MatchmakingParticipant(id={self.participant_id}, pool={self.pool_id}, uid='{self.uid}')>"
