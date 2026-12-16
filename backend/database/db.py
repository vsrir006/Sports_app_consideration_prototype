import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from dotenv import load_dotenv

# Connection string comes from backend/.env, never from code:
#   Local:    DATABASE_URL=postgresql+psycopg2://postgres:YOUR_PASSWORD@localhost:5432/sports_app
#   Supabase: DATABASE_URL=postgresql+psycopg2://postgres.PROJECTREF:YOUR_PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres?sslmode=require
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env"))
DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is not set. Add it to backend/.env (see .env.example).")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,      # drops stale connections automatically
    echo=False,              # set True to log every SQL statement
)

SessionLocal = sessionmaker(
    autoflush=False,
    autocommit=False,
    bind=engine
)

Base = declarative_base()

def init_db():
    """
    Create all tables that don't exist yet.
    Call once at server startup (server.py imports and calls this).
    Safe to call repeatedly — won't drop existing tables.
    """
    # Import every model here so Base knows about them before create_all
    from backend.database.structs_py import (
        location,users,user_sports
    )
    Base.metadata.create_all(bind=engine)
