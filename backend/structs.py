from dataclasses import dataclass

@dataclass


class Sport:
    Name: str
    Rating: int


class PubTeam:
    vectPlayers: PubPlayer
    SportT: Sport
    VectUID: float
    TUID: float
    size:int 


class PrivPlayer:
    Name: str
    Age: int 
    VectSport: Sport
    Gender: str
    VectTeam: PubTeam
    UID:float

class PubPlayer:
    Name: str
    Age: int 
    Gender: str
    VectSport: Sport

class Leaderboard: 
    Sport:Sport
    Player_name: str
    Player_UID:float 
    Player_rate: int
    Rate: int


class location: 
    name: str
    LUID: float
    Lat_Long: float
    addr: str
    Sports: Sport
    Leaderboard: Leaderboard

