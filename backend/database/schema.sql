-- Full schema for a NEW database (local Postgres or Supabase).
-- For an EXISTING database, run migrations/001_local_venues.sql instead.

CREATE TABLE Users (

    uid UUID PRIMARY KEY,

    username VARCHAR(30) UNIQUE NOT NULL,

    email VARCHAR(100) UNIQUE NOT NULL,

    phone VARCHAR(20),

    ratings TEXT[] DEFAULT '{}',

    sports TEXT[] DEFAULT '{}',

    games_hosted INTEGER DEFAULT 0,

    games_joined INTEGER DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    discrepant_reports INTEGER DEFAULT 0,

    reliability_score DECIMAL(6,2) DEFAULT 1.00
);

CREATE TABLE Locations (

    location_id SERIAL PRIMARY KEY,

    place_name TEXT NOT NULL,

    address TEXT,

    latitude DOUBLE PRECISION,

    longitude DOUBLE PRECISION,

    -- Source id. Venues imported from OpenStreetMap use "osm:node/123",
    -- "osm:way/456". Name kept from the Google era so nothing else changes.
    google_place_id TEXT UNIQUE,

    times_used INTEGER DEFAULT 0,

    sports TEXT[] DEFAULT '{}',

    -- Raw OpenStreetMap opening_hours string, e.g. "Mo-Fr 09:00-21:00". Often NULL.
    opening_hours TEXT,

    -- TRUE for sports centres / halls / gyms (weather doesn't matter there).
    indoor BOOLEAN DEFAULT FALSE
);

-- Venue search: "venues in this box that support this sport".
CREATE INDEX idx_locations_lat_lng ON Locations (latitude, longitude);
CREATE INDEX idx_locations_sports ON Locations USING GIN (sports);

CREATE TABLE Games (

    game_id SERIAL PRIMARY KEY,

    game_name VARCHAR(80),

    host_uid UUID REFERENCES Users(uid),

    host_username VARCHAR(30) NOT NULL,

    game_sport VARCHAR(30) NOT NULL,

    rated_unrated BOOLEAN,

    game_time TEXT,

    player_usernames TEXT[] DEFAULT '{}',

    player_uids TEXT[] DEFAULT '{}',

    player_ratings TEXT[] DEFAULT '{}',

    location_id INTEGER REFERENCES Locations(location_id),

    location_lat_lng TEXT[] DEFAULT '{}' NOT NULL,

    sport VARCHAR(40),

    scheduled_time TIMESTAMP,

    max_players INTEGER,

    average_rating DECIMAL(6,2),

    status VARCHAR(20) DEFAULT 'open',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    is_private BOOLEAN DEFAULT FALSE,

    is_rated BOOLEAN DEFAULT TRUE,

    rating_restricted BOOLEAN DEFAULT FALSE,

    minimum_rating DECIMAL(5,2),

    maximum_rating DECIMAL(5,2),

    is_matchmade BOOLEAN DEFAULT FALSE,

    join_requires_approval BOOLEAN DEFAULT FALSE

);


CREATE TABLE UserSports (

    uid UUID REFERENCES Users(uid),

    sport VARCHAR(40),

    rating DECIMAL(6,2) DEFAULT 700.00,

    games_played INTEGER DEFAULT 0,

    wins INTEGER DEFAULT 0,

    losses INTEGER DEFAULT 0,

    official_rating DECIMAL(6,2),

    rating_system VARCHAR(30) DEFAULT 'native',

    reliability_score DECIMAL(6,2) DEFAULT 1.00,

    PRIMARY KEY (uid, sport)
);


-- Matchmaking pools: temporary "waiting rooms", NOT games.
-- Converted into a real Games row (existing infrastructure) once a
-- viable group + location is found by the engine.

CREATE TABLE matchmaking_pools (
    pool_id SERIAL PRIMARY KEY,
    sport VARCHAR(40) NOT NULL,

    window_start TIMESTAMPTZ NOT NULL,
    window_end   TIMESTAMPTZ NOT NULL,

    is_rated BOOLEAN NOT NULL DEFAULT TRUE,
    rating_restricted BOOLEAN NOT NULL DEFAULT FALSE,
    minimum_rating NUMERIC(6,2),
    maximum_rating NUMERIC(6,2),

    min_players INTEGER NOT NULL,
    max_players INTEGER NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'SEARCHING',
    -- SEARCHING | PROVISIONAL | MATCHED | EXPIRED | CANCELLED

    notice_deadline TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,

    finalized_location_id INTEGER REFERENCES locations(location_id),
    finalized_game_id INTEGER REFERENCES games(game_id),

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_matchmaking_pools_sport_status
    ON matchmaking_pools (sport, status);

CREATE INDEX idx_matchmaking_pools_notice_deadline
    ON matchmaking_pools (notice_deadline)
    WHERE status IN ('SEARCHING', 'PROVISIONAL');


-- One row per user's active matchmaking request within a pool.
-- Snapshots (username/rating), NOT live joins — mirrors the pattern
-- already used for player_usernames/player_ratings on Games.

CREATE TABLE matchmaking_participants (
    participant_id SERIAL PRIMARY KEY,
    pool_id INTEGER NOT NULL REFERENCES matchmaking_pools(pool_id),
    uid UUID NOT NULL REFERENCES users(uid),

    username_snapshot VARCHAR(30) NOT NULL,
    rating_snapshot NUMERIC(6,2) NOT NULL,

    departure_lat DOUBLE PRECISION NOT NULL,
    departure_lng DOUBLE PRECISION NOT NULL,
    travel_radius_miles NUMERIC(6,2) NOT NULL,

    window_start TIMESTAMPTZ NOT NULL,
    window_end   TIMESTAMPTZ NOT NULL,
    min_notice_minutes INTEGER NOT NULL DEFAULT 60,

    is_rated_pref BOOLEAN,

    -- [{"location_id": 12, "driving_distance_miles": 3.4}, ...]
    -- Precomputed once via services/venue_search.py at request time.
    candidate_locations JSONB NOT NULL DEFAULT '[]',

    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    -- ACTIVE | MATCHED | LEFT | EXPIRED_OVERFLOW

    joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (pool_id, uid)
);

CREATE INDEX idx_matchmaking_participants_pool
    ON matchmaking_participants (pool_id)
    WHERE status = 'ACTIVE';

CREATE INDEX idx_matchmaking_participants_uid
    ON matchmaking_participants (uid);
