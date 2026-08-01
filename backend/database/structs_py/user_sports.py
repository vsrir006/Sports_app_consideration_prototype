"""
user_sports.py
--------------
SQLAlchemy model for the UserSports table.
"""

from sqlalchemy import (
    Column,
    String,
    Integer,
    Numeric,
    ForeignKey,
)

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from database.db import Base


class UserSport(Base):
    __tablename__ = "usersports"

    uid = Column(
        UUID(as_uuid=True),
        ForeignKey("users.uid"),
        primary_key=True,
    )

    sport = Column(
        String(40),
        primary_key=True,
    )

    rating = Column(
        Numeric(6, 2),
        nullable=False,
        default=700.00,
    )

    games_played = Column(
        Integer,
        nullable=False,
        default=0,
    )

    wins = Column(
        Integer,
        nullable=False,
        default=0,
    )

    losses = Column(
        Integer,
        nullable=False,
        default=0,
    )

    official_rating = Column(
        Numeric(6, 2),
        nullable=True,
    )

    rating_system = Column(
        String(30),
        nullable=False,
        default="native",
    )

    # Relationship back to User
    user = relationship(
        "User",
        back_populates="sports",
    )

    def __repr__(self):
        return (
            f"<UserSport("
            f"uid='{self.uid}', "
            f"sport='{self.sport}', "
            f"rating={self.rating})>"
        )