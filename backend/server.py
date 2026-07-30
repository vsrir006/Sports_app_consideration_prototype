import json
import math
import os
import time
from datetime import datetime
from zoneinfo import ZoneInfo

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from uuid import UUID

from database.routes.game_db import (
    create_game,
    join_game,
    get_game,
    #get_games_by_location,
    find_games_in_radius,
    get_user_hosted_games,
    get_user_joined_games,
    cancel_game,
)

from database.routes.location_db import (
    upsert_location,
    get_location,
    #get_all_locations,
)

from database.routes.UserSports_db import (
    add_user_sport,
    get_all_user_sports,
    #get_user_sport,
    #update_rating,
)

from database.routes.user_db import (
    create_user,
    get_user,
    get_user_by_username,
)

# ─── Setup ────────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, '.env'))          # backend/.env
load_dotenv(os.path.join(BASE_DIR, '..', '.env')) 

API_KEY  = os.getenv("API_KEY")
LOCAL_TZ = ZoneInfo("America/Los_Angeles")

app = Flask(__name__)
CORS(app)

# # ─── Data directories (users / photos) ───────────────────────────────────────
# DATA_DIR   = os.path.join(BASE_DIR, "data")
# PHOTOS_DIR = os.path.join(DATA_DIR, "photos")
# USERS_FILE = os.path.join(DATA_DIR, "users.json")
# os.makedirs(PHOTOS_DIR, exist_ok=True) old json paths


# ══════════════════════════════════════════════════════════════════════════════
#  HELPERS
# ══════════════════════════════════════════════════════════════════════════════

def haversine_miles(lat1, lng1, lat2, lng2):
    R    = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a    = (math.sin(dlat / 2) ** 2
            + math.cos(math.radians(lat1))
            * math.cos(math.radians(lat2))
            * math.sin(dlng / 2) ** 2)
    return (R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))) / 1.609


def get_place_hours(place_id: str):
    """Fetch weekday_text from Place Details API."""
    url    = "https://maps.googleapis.com/maps/api/place/details/json"
    params = {"place_id": place_id, "fields": "opening_hours", "key": API_KEY}
    try:
        
        res  = requests.get(url, params=params, timeout=5)
        data = res.json()
        return data.get("result", {}).get("opening_hours", {}).get("weekday_text")
    except Exception:
        return None


# def load_users() -> dict:
#     if not os.path.exists(USERS_FILE):
#         return {}
#     with open(USERS_FILE, "r") as f:
#         return json.load(f)


# def save_users(users: dict):
#     with open(USERS_FILE, "w") as f:
#         json.dump(users, f, indent=2)


# ══════════════════════════════════════════════════════════════════════════════
#  LOCATION ROUTES
# ══════════════════════════════════════════════════════════════════════════════
@app.route("/api/ping", methods=["GET"])
def ping():
    print("PING RECEIVED")
    return jsonify({"message": "Backend is alive"})

@app.route("/api/add_sport", methods=["POST"])
def add_sport():

    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    uid = data.get("uid")
    sport = data.get("sport")
    rating_system = data.get("ratingSystem", "native")
    official_rating = data.get("officialRating")

    if not uid or not sport:
        return jsonify({"error": "Missing uid or sport"}), 400

    record = add_user_sport(
        uid=UUID(uid),
        sport=sport,
        rating_system=rating_system,
        official_rating=official_rating,
    )

    return jsonify({
        "success": True,
        "sport": record.sport,
        "rating": float(record.rating),
        "ratingSystem": record.rating_system,
    }), 201
@app.route("/api/find-game", methods=["POST"])
def find_game():
    print("\n" + "─" * 50)
    print(f"[{datetime.now(LOCAL_TZ).strftime('%H:%M:%S')}] {request.method} {request.path}")
    print("REQUEST RECEIVED")
    print(request.headers)
    print(request.get_data(as_text=True))
    
    print("===================")
    data = request.get_json(silent=True)
    print("BODY:", data)
    """
    Body: { sport, radius (miles), latitude, longitude }
    Returns: { locations: [ { place_name, distance_m, hours, lat, lng, location_id, sports } ] }
    """
    data = request.get_json(silent=True)
   
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    sport    = data.get("sport")
    radius   = data.get("radius")
    user_lat = data.get("latitude")
    user_lng = data.get("longitude")

    if not all([sport, radius, user_lat, user_lng]):
        return jsonify({"error": "Missing required fields: sport, radius, latitude, longitude"}), 400

    try:
        radius   = float(radius)
        user_lat = float(user_lat)
        user_lng = float(user_lng)
    except (TypeError, ValueError):
        return jsonify({"error": "radius, latitude, and longitude must be numbers"}), 400

    radius_metres   = radius * 1609.34
    url             = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
    all_locations   = []
    next_page_token = None

    for page in range(1):
        params = (
            {"pagetoken": next_page_token, "key": API_KEY}
            if next_page_token else
            {"location": f"{user_lat},{user_lng}", "radius": radius_metres,
             "keyword": sport, "key": API_KEY}
        )

        try:
            print("Calling Google Places...")
            response = requests.get(url, params=params, timeout=10)
            print("Google responded!")
            response.raise_for_status()
            places_data = response.json()
            print(places_data)
        except requests.RequestException as e:
            return jsonify({"error": f"Google Maps request failed: {str(e)}"}), 502

        print(f"[page {page+1}] status={places_data.get('status')} | "
              f"results={len(places_data.get('results', []))} | "
              f"next_page={'YES' if places_data.get('next_page_token') else 'NONE'}")

        if places_data.get("status") not in ("OK", "ZERO_RESULTS"):
            return jsonify({
                "error":   f"Google Maps error: {places_data.get('status')}",
                "details": places_data.get("error_message", ""),
            }), 502

        for place in places_data.get("results", []):
            place_lat = place["geometry"]["location"]["lat"]
            place_lng = place["geometry"]["location"]["lng"]

            distance = haversine_miles(user_lat, user_lng, place_lat, place_lng)

    # Skip anything outside the requested radius
            if distance > radius:
                continue

            record = upsert_location(
                place_name=place["name"],
                latitude=place_lat,
                longitude=place_lng,
                
                address=place.get("vicinity", ""),
                google_place_id=place["place_id"],
                sport = sport,
            )

            hours = get_place_hours(place["place_id"])


            all_locations.append({
                "place_name": place["name"],
                "distance_m": round(distance, 2),
                "hours": hours,
                "lat": place_lat,
                "lng": place_lng,
                "location_id": record.location_id,
                "sports": record.sports,
            })
        next_page_token = places_data.get("next_page_token")
        if not next_page_token:
            break
        time.sleep(2)

    all_locations.sort(key=lambda x: x["distance_m"])
    return jsonify({"locations": all_locations}), 200


@app.route("/api/select-venue", methods=["POST"])
def select_venue():
    """
    Body: { sport, place_name, distance_m, lat, lng }
    Increments the recent_games_num counter for the venue.
    """
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    required = ["sport", "place_name", "lat", "lng"]
    missing  = [k for k in required if k not in data]
    if missing:
        return jsonify({"error": f"Missing fields: {missing}"}), 400

    # increment_times_used(location_id)
    # return jsonify({"success": True}), 200


@app.route("/api/location/<location_id>", methods=["GET"])
def get_location_detail(location_id):
    """Return full record for a single location by its DB id."""
    location = get_location(location_id)

    if location is None:
        return jsonify({"error": "Location not found"}),404



    return jsonify({

        "location_id": location.location_id,

        "place_name": location.place_name,

        "address": location.address,

        "latitude": location.latitude,

        "longitude": location.longitude,

        "google_place_id": location.google_place_id,

        "times_used": location.times_used,

        "sports": location.sports,

    }),200

"""
@app.route("/api/location/<location_id>/leaderboard", methods=["GET"])
def location_leaderboard(location_id):
   
    sport  = request.args.get("sport")
    db     = {loc["location_id"]: loc for loc in get_all_locations()}
    if location_id not in db:
        return jsonify({"error": "Location not found"}), 404

    record = db[location_id]
    board  = record["leaderboard"]
    if sport:
        board = [e for e in board if e["sport"] == sport]
    board  = sorted(board, key=lambda e: e["player_rate"], reverse=True)
    return jsonify({"leaderboard": board}), 200
"""

@app.route("/api/location/<location_id>/leaderboard", methods=["POST"])
# def add_leaderboard(location_id):
#     """
#     Body: { sport, player_name, player_uid, player_rate }
#     Adds or updates a leaderboard entry.
#     """
#     data = request.get_json(silent=True)
#     if not data:
#         return jsonify({"error": "No JSON body received"}), 400

#     required = ["sport", "player_name", "player_uid", "player_rate"]
#     missing  = [k for k in required if k not in data]
#     if missing:
#         return jsonify({"error": f"Missing fields: {missing}"}), 400

#     db = {loc["location_id"]: loc for loc in get_all_locations()}
#     if location_id not in db:
#         return jsonify({"error": "Location not found"}), 404

#     record = db[location_id]
#     result = add_leaderboard_entry(
#         name        = record.name,
#         lat         = record.lat,
#         lng         = record.lng,
#         sport       = data["sport"],
#         player_name = data["player_name"],
#         player_uid  = data["player_uid"],
#         player_rate = int(data["player_rate"]),
#     )
#     return jsonify({"success": True, "location": result}), 200


# ══════════════════════════════════════════════════════════════════════════════
#  USER ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/signup", methods=["POST"])
def signup():
    uid      = request.form.get("uid")
    name     = request.form.get("name")
    phone    = request.form.get("phone")
    username = request.form.get("username")
    gender   = request.form.get("gender")
    age      = request.form.get("age")

    missing = [f for f, v in {
        "uid": uid, "name": name, "phone": phone,
        "username": username, "gender": gender, "age": age,
    }.items() if not v]
    if missing:
        return jsonify({"error": f"Missing fields: {', '.join(missing)}"}), 400

    try:
        age = int(age)
    except ValueError:
        return jsonify({"error": "Age must be a number"}), 400

    user = create_user(
        username=username,
        email=request.form.get("email"),
        phone=phone,
    )
    return jsonify({
        "success": True,
        "uid": str(user.uid)
    }), 201

    





    profile = {
        "uid":       uid,
        "name":      name,
        "phone":     phone,
        "username":  username,
        "gender":    gender,
        "age":       age,
        "sports":    [],
        "createdAt": datetime.now(LOCAL_TZ).isoformat(),
    }

    user = create_user(
        username=username,
        email=request.form.get("email"),
        phone=phone,
    )

    
    
    return jsonify({"success": True, "profile": profile}), 201

# retrival route for users loading their sport data.
@app.route("/api/user/<uid>/sports", methods=["GET"])
def get_user_sports(uid):

    sports = get_all_user_sports(UUID(uid))

    return jsonify([
        {
            "sport": s.sport,
            "rating": float(s.rating),
            "gamesPlayed": s.games_played,
            "wins": s.wins,
            "losses": s.losses,
            "ratingSystem": s.rating_system,
            "officialRating": (
                float(s.official_rating)
                if s.official_rating is not None
                else None
            ),
        }
        for s in sports
    ])


# needs to be routed once password storage is setup
@app.route("/api/user/<uid>", methods=["GET"])
def get_user_route(uid):
    user = get_user(UUID(uid))

    if user is None:
        return jsonify({"error": "User not found"}), 404

    return jsonify({
        "uid": str(user.uid),
        "username": user.username,
        "email": user.email,
        "phone": user.phone,
        "games_hosted": user.games_hosted,
        "games_joined": user.games_joined,
        "reliability_score": float(user.reliability_score),
    }), 200



    # game booking and editing related routes. 
@app.route("/api/games", methods=["POST"])
def api_create_game():
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    required = ["host_uid", "host_username", "game_sport", "location_id", "scheduled_time", "max_players"]
    missing  = [k for k in required if not data.get(k)]
    if missing:
        return jsonify({"error": f"Missing fields: {missing}"}), 400

    try:
        scheduled_time = datetime.fromisoformat(data["scheduled_time"].replace("Z", "+00:00"))
    except ValueError:
        return jsonify({"error": "Invalid scheduled_time. Use ISO 8601."}), 400

    result = create_game(
        host_uid               = data["host_uid"],
        host_username          = data["host_username"],
        host_rating            = float(data.get("host_rating", 700)),
        game_name              = data.get("game_name", f"{data['game_sport']} game"),
        game_sport             = data["game_sport"],
        location_id            = int(data["location_id"]),
        location_lat           = float(data.get("location_lat", 0)),
        location_lng           = float(data.get("location_lng", 0)),
        scheduled_time         = scheduled_time,
        max_players            = int(data["max_players"]),
        game_time              = data.get("game_time", ""),
        is_private             = bool(data.get("is_private", False)),
        is_rated               = bool(data.get("is_rated", True)),
        rating_restricted      = bool(data.get("rating_restricted", False)),
        minimum_rating         = float(data["minimum_rating"]) if data.get("minimum_rating") else None,
        maximum_rating         = float(data["maximum_rating"]) if data.get("maximum_rating") else None,
        join_requires_approval = bool(data.get("join_requires_approval", False)),
    )
    return jsonify({"success": True, "game": result}), 201


@app.route("/api/games/nearby", methods=["GET"])
def api_find_games_nearby():
    try:
        lat    = float(request.args.get("latitude",  0))
        lng    = float(request.args.get("longitude", 0))
        radius = float(request.args.get("radius",   10))
        sport  = request.args.get("sport") or None
    except ValueError:
        return jsonify({"error": "latitude, longitude, radius must be numbers"}), 400

    games = find_games_in_radius(lat, lng, radius, sport)
    return jsonify({"games": games}), 200


@app.route("/api/games/<int:game_id>", methods=["GET"])
def api_get_game(game_id):
    game = get_game(game_id)
    if not game:
        return jsonify({"error": "Game not found"}), 404
    return jsonify(game), 200


@app.route("/api/games/<int:game_id>/join", methods=["POST"])
def api_join_game(game_id):
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    required = ["player_uid", "player_username"]
    missing  = [k for k in required if not data.get(k)]
    if missing:
        return jsonify({"error": f"Missing fields: {missing}"}), 400

    result = join_game(
        game_id         = game_id,
        player_uid      = data["player_uid"],
        player_username = data["player_username"],
        player_rating   = float(data.get("player_rating", 700)),
    )
    if "error" in result:
        return jsonify(result), 400
    return jsonify(result), 200


@app.route("/api/games/<int:game_id>/cancel", methods=["POST"])
def api_cancel_game(game_id):
    data = request.get_json(silent=True)
    if not data or "requesting_uid" not in data:
        return jsonify({"error": "Missing requesting_uid"}), 400

    result = cancel_game(game_id, data["requesting_uid"])
    if "error" in result:
        return jsonify(result), 403
    return jsonify(result), 200


@app.route("/api/user/<uid>/games", methods=["GET"])
def api_user_games(uid):
    """Returns both hosted and joined games for a user."""
    hosted = get_user_hosted_games(uid)
    joined = [g for g in get_user_joined_games(uid) if g["host_uid"] != uid]
    return jsonify({"hosted": hosted, "joined": joined}), 200
#execute command
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)