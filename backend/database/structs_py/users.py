"""
user.py
───────
SQLAlchemy model for the Users table.
"""

from sqlalchemy import (
    Column,
    String,
    Integer,
    Numeric,
    Boolean,
    DateTime,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import uuid

from database.db import Base


class User(Base):
    __tablename__ = "users"

    uid = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    username = Column(
        String(30),
        unique=True,
        nullable=False,
        
    )

    email = Column(
        String(100),
        unique=True,
        nullable=False,
    )

    phone = Column(
        String(20),
        
        nullable=True,
    )

    

    games_hosted = Column(
        Integer,
        default=0,
    )

    games_joined = Column(
        Integer,
        default=0,
    )

    discrepant_reports = Column(
        Integer,
        nullable=False,
        default=0,
    )

    reliability_score = Column(
        Numeric(6, 2),
        nullable=False,
        default=1.00,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    sports = relationship(
        "UserSport",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    # ── Relationships ─────────────────────────────────────────────────────────
    # hosted_games = relationship(
    #     "Game",
    #     back_populates="host",
    #     foreign_keys="Game.host_uid",
    # )

    # game_participations = relationship(
    #     "GamePlayer",
    #     back_populates="user",
    # )

    # leaderboard_entries = relationship(
    #     "LocationLeaderboard",
    #     back_populates="user",
    # )

    # def __repr__(self):
    #     return (
    #         f"<User("
    #         f"uid='{self.uid}', "
    #         f"username='{self.username}', "
    #         
    #     )