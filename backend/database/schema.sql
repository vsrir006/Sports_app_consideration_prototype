CREATE TABLE Users (

    uid UUID PRIMARY KEY,

    username VARCHAR(30) NOT NULL,

    email VARCHAR(100) UNIQUE NOT NULL,

    phone VARCHAR(20),

    rating DECIMAL(3,2) DEFAULT 5.00,

    games_hosted INTEGER DEFAULT 0,

    games_joined INTEGER DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

	discrepant_reports INTEGER DEFAULT 0,

    reliability_score DECIMAL(3,2) DEFAULT 1.00
);

CREATE TABLE Locations (

    location_id SERIAL PRIMARY KEY,

    place_name TEXT NOT NULL,

    address TEXT,

    latitude DOUBLE PRECISION,

    longitude DOUBLE PRECISION,

    google_place_id TEXT UNIQUE,

    times_used INTEGER DEFAULT 0
);

CREATE TABLE Games (

    game_id SERIAL PRIMARY KEY,

    host_uid UUID REFERENCES Users(uid),

	host_username VARCHAR(30) NOT NULL,

    location_id INTEGER REFERENCES Locations(location_id),

    sport VARCHAR(40),

    scheduled_time TIMESTAMP,

    max_players INTEGER,

    average_rating DECIMAL(3,2),

    status VARCHAR(20),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

	is_private BOOLEAN DEFAULT FALSE,

	is_rated BOOLEAN DEFAULT TRUE,

	rating_restricted BOOLEAN DEFAULT FALSE,

	minimum_rating DECIMAL(5,2),

	maximum_rating DECIMAL(5,2),

	is_matchmade BOOLEAN DEFAULT FALSE,

	join_requires_approval BOOLEAN
);

CREATE TABLE GamePlayers (

    game_id INTEGER REFERENCES Games(game_id),

    uid UUID REFERENCES Users(uid),

    username VARCHAR(30) NOT NULL,

    rating_at_join DECIMAL(3,2),

    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY(game_id, uid)
);

CREATE TABLE LocationLeaderboard (

    location_id INTEGER REFERENCES Locations(location_id),

    sport VARCHAR(40),

    uid UUID REFERENCES Users(uid),

    username VARCHAR(30),

    rating DECIMAL(3,2),

    games_played INTEGER DEFAULT 0,

    PRIMARY KEY(location_id, sport, uid)
);
