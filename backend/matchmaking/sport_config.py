"""
sport_config.py
────────────────
Per-sport min/max player counts for matchmaking pools.

Kept as a plain dict (not a DB table) deliberately — it's read through
a single function (get_sport_limits), so moving this to a database table
later is a one-function change, nothing else in the matchmaking engine
needs to know where the numbers came from.
"""

SPORT_LIMITS: dict[str, dict[str, int]] = {
    "Basketball":     {"min": 4,  "max": 10},
    "Soccer":         {"min": 6,  "max": 14},
    "Baseball":       {"min": 8,  "max": 18},
    "Volleyball":     {"min": 4,  "max": 12},
    "Tennis":         {"min": 2,  "max": 4},
    "Badminton":      {"min": 2,  "max": 4},
    "Football":       {"min": 6,  "max": 22},
    "Flag Football":  {"min": 6,  "max": 14},
    "Pickleball":     {"min": 2,  "max": 4},
    "Table Tennis":   {"min": 2,  "max": 4},
}

DEFAULT_LIMITS = {"min": 2, "max": 10}


def get_sport_limits(sport: str) -> dict[str, int]:
    """Returns {"min": int, "max": int} for a sport, falling back to a
    conservative default if the sport isn't explicitly configured."""
    return SPORT_LIMITS.get(sport, DEFAULT_LIMITS)
