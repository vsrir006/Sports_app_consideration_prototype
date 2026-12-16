"""
location.py
───────────
SQLAlchemy model for the Locations table.

Each record represents a unique physical location.

Sports and leaderboards are stored in separate tables
(LocationSports and LocationLeaderboard).
"""

from sqlalchemy import (
    Text,
    Column,
    String,
    Float,
    Integer,
    DateTime,
    Boolean,
    
)
from sqlalchemy.dialects.postgresql import ARRAY
from database.db import Base


class Location(Base):
    __tablename__ = "locations"

    location_id = Column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    place_name = Column(
        Text,
        nullable=False
    )

    address = Column(
        Text
    )

    latitude = Column(
        Float
    )

    longitude = Column(
        Float
    )

    google_place_id = Column(
        Text,
        unique=True
    )

    times_used = Column(
        Integer,
        default=0
    )
    sports = Column(
        ARRAY(Text),
        nullable =False,
        default = list
    )

    # Raw OpenStreetMap opening_hours, e.g. "Mo-Fr 09:00-21:00" (often None).
    opening_hours = Column(
        Text
    )

    # True for sports centres / halls / gyms.
    indoor = Column(
        Boolean,
        default=False
    )
    def __repr__(self):
        return (
            f"<Location_id='{self.location_id}', "
            f"name='{self.place_name}', "
            f"lat={self.latitude}, "
            f"lng={self.longitude})>"
            f"sports={self.sports}"
        )