"""
game.py
───────
SQLAlchemy model for the Games table.
"""

from sqlalchemy import (
    Column,
    String,
    Integer,
    Numeric,
    Boolean,
    DateTime,
    Text,
    ARRAY,
    ForeignKey,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database.db import Base


class Game(Base):
    __tablename__ = "games"

    game_id = Column(Integer, primary_key=True, autoincrement=True)
    game_name     = Column(String(80),  nullable=True)
    host_uid      = Column(UUID(as_uuid=True), ForeignKey("users.uid"), nullable=False)
    host_username = Column(String(30),  nullable=False)
    game_sport    = Column(String(30),  nullable=False)
    rated_unrated = Column(Boolean,     default=True)
    game_time     = Column(Text,        nullable=True)

    # Player arrays
    player_usernames = Column(ARRAY(Text), default=list, server_default="{}")
    player_uids      = Column(ARRAY(Text), default=list, server_default="{}")
    player_ratings   = Column(ARRAY(Text), default=list, server_default="{}")

    # Location
    location_id      = Column(Integer, ForeignKey("locations.location_id"), nullable=True)
    location_lat_lng = Column(ARRAY(Text), default=list, server_default="{}", nullable=False)

    # Game settings
    sport          = Column(String(40),    nullable=True)
    scheduled_time = Column(DateTime(timezone=True), nullable=True)
    max_players    = Column(Integer,       nullable=True)
    average_rating = Column(Numeric(6, 2), nullable=True)
    status         = Column(String(20),    default="open")  # open|full|cancelled|completed
    created_at     = Column(DateTime(timezone=True), server_default=func.now())

    is_private             = Column(Boolean,      default=False)
    is_rated               = Column(Boolean,      default=True)
    rating_restricted      = Column(Boolean,      default=False)
    minimum_rating         = Column(Numeric(5,2), nullable=True)
    maximum_rating         = Column(Numeric(5,2), nullable=True)
    is_matchmade           = Column(Boolean,      default=False)
    join_requires_approval = Column(Boolean,      default=False)

    # Relationships
    host = relationship("User", foreign_keys=[host_uid])
    location = relationship("Location",   backref="games")
    

    def __repr__(self):
        return f"<Game(id={self.game_id}, name='{self.game_name}', sport='{self.game_sport}', status='{self.status}')>"