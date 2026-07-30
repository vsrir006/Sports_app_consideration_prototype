CREATE TABLE Users (

    uid UUID PRIMARY KEY,

    username VARCHAR(30) UNIQUE NOT NULL,

    email VARCHAR(100) UNIQUE NOT NULL,

    phone VARCHAR(20),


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

    google_place_id TEXT UNIQUE,

    times_used INTEGER DEFAULT 0,

    sports TEXT[] DEFAULT '{}'
);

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

    PRIMARY KEY (uid, sport)
);

