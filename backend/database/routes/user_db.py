"""
user_db.py
----------
Repository layer for the Users table.
"""

from uuid import UUID

from sqlalchemy.exc import IntegrityError

from database.db import SessionLocal
from database.structs_py.users import User


# ─────────────────────────────────────────────────────────────────────────────
# CREATE
# ─────────────────────────────────────────────────────────────────────────────

def create_user(
    username: str,
    email: str,
    phone: str | None = None,
) -> User:
    """
    Create a new user.
    """
    session = SessionLocal()

    try:
        user = User(
            username=username,
            email=email,
            phone=phone,
        )

        session.add(user)
        session.commit()
        session.refresh(user)

        return user

    except IntegrityError:
        session.rollback()
        raise

    finally:
        session.close()


# ─────────────────────────────────────────────────────────────────────────────
# READ
# ─────────────────────────────────────────────────────────────────────────────

def get_user(uid: UUID) -> User | None:
    session = SessionLocal()

    try:
        return (
            session.query(User)
            .filter(User.uid == uid)
            .first()
        )

    finally:
        session.close()


def get_user_by_username(username: str) -> User | None:
    session = SessionLocal()

    try:
        return (
            session.query(User)
            .filter(User.username == username)
            .first()
        )

    finally:
        session.close()


def get_user_by_email(email: str) -> User | None:
    session = SessionLocal()

    try:
        return (
            session.query(User)
            .filter(User.email == email)
            .first()
        )

    finally:
        session.close()


def get_all_users() -> list[User]:
    session = SessionLocal()

    try:
        return (
            session.query(User)
            .order_by(User.username)
            .all()
        )

    finally:
        session.close()


# ─────────────────────────────────────────────────────────────────────────────
# UPDATE
# ─────────────────────────────────────────────────────────────────────────────

def update_user(
    uid: UUID,
    **fields,
) -> User | None:
    """
    Update arbitrary user fields.

    Example:
        update_user(uid, phone="555-1234")
        update_user(uid, rating=845.25)
    """

    session = SessionLocal()

    try:
        user = (
            session.query(User)
            .filter(User.uid == uid)
            .first()
        )

        if user is None:
            return None

        for key, value in fields.items():
            if hasattr(user, key):
                setattr(user, key, value)

        session.commit()
        session.refresh(user)

        return user

    finally:
        session.close()


def increment_games_hosted(uid: UUID):
    session = SessionLocal()

    try:
        user = (
            session.query(User)
            .filter(User.uid == uid)
            .first()
        )

        if user:
            user.games_hosted += 1
            session.commit()

    finally:
        session.close()


def increment_games_joined(uid: UUID):
    session = SessionLocal()

    try:
        user = (
            session.query(User)
            .filter(User.uid == uid)
            .first()
        )

        if user:
            user.games_joined += 1
            session.commit()

    finally:
        session.close()



def increment_discrepant_reports(uid: UUID):
    session = SessionLocal()

    try:
        user = (
            session.query(User)
            .filter(User.uid == uid)
            .first()
        )

        if user:
            user.discrepant_reports += 1
            session.commit()

    finally:
        session.close()


# ─────────────────────────────────────────────────────────────────────────────
# DELETE
# ─────────────────────────────────────────────────────────────────────────────

def delete_user(uid: UUID) -> bool:
    session = SessionLocal()

    try:
        user = (
            session.query(User)
            .filter(User.uid == uid)
            .first()
        )

        if user is None:
            return False

        session.delete(user)
        session.commit()

        return True

    finally:
        session.close()