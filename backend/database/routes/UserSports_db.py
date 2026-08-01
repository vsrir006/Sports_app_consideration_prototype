"""
user_sports_db.py
-----------------
Repository layer for the UserSports table.
"""

from uuid import UUID

from database.db import SessionLocal
from database.structs_py.user_sports import UserSport



# CREATE could maybe be merged with update at a later date.


def add_user_sport(
    uid: UUID,
    sport: str,
    rating_system: str = "native",
    official_rating=None,
):
    session = SessionLocal()

    try:
        existing = (
            session.query(UserSport)
            .filter(
                UserSport.uid == uid,
                UserSport.sport == sport,
            )
            .first()
        )

        if existing:
            return existing

        record = UserSport(
            uid=uid,
            sport=sport,
            rating_system=rating_system,
            official_rating=official_rating,
        )

        session.add(record)
        session.commit()
        session.refresh(record)

        return record

    finally:
        session.close()



# READ


def get_user_sport(uid: UUID, sport: str):
    session = SessionLocal()

    try:
        return (
            session.query(UserSport)
            .filter(
                UserSport.uid == uid,
                UserSport.sport == sport,
            )
            .first()
        )

    finally:
        session.close()


def get_all_user_sports(uid: UUID):
    session = SessionLocal()

    try:
        return (
            session.query(UserSport)
            .filter(UserSport.uid == uid)
            .order_by(UserSport.sport)
            .all()
        )

    finally:
        session.close()



# UPDATE this will be used to change around the ratings.


def update_rating(uid: UUID, sport: str, rating: float):
    session = SessionLocal()

    try:
        record = (
            session.query(UserSport)
            .filter(
                UserSport.uid == uid,
                UserSport.sport == sport,
            )
            .first()
        )

        if record:
            record.rating = rating
            session.commit()

        return record

    finally:
        session.close()


def record_win(uid: UUID, sport: str):
    session = SessionLocal()

    try:
        record = get_user_sport(uid, sport)

        if record:
            record.games_played += 1
            record.wins += 1
            session.commit()

        return record

    finally:
        session.close()


def record_loss(uid: UUID, sport: str):
    session = SessionLocal()

    try:
        record = get_user_sport(uid, sport)

        if record:
            record.games_played += 1
            record.losses += 1
            session.commit()

        return record

    finally:
        session.close()


# DELETE


def remove_user_sport(uid: UUID, sport: str):
    session = SessionLocal()

    try:
        record = (
            session.query(UserSport)
            .filter(
                UserSport.uid == uid,
                UserSport.sport == sport,
            )
            .first()
        )

        if record:
            session.delete(record)
            session.commit()
            return True

        return False

    finally:
        session.close()