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
from database.routes.valhalla import get_matrix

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


#  LOCATION ROUTES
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
    Returns: { locations: [ { place_name, distance_m, driving_distance_miles,
                               driving_time_minutes, hours, lat, lng,
                               location_id, sports } ] }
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

    # ── Real driving distance via Valhalla ──────────────────────────────
    # all_locations at this point has already been Haversine-filtered
    # (the `if distance > radius: continue` above), so this is a small,
    # nearby batch - safe to send to Valhalla's matrix API in one call
    # rather than one request per location.
    if all_locations:
        destinations = [(loc["lat"], loc["lng"]) for loc in all_locations]
        try:
            matrix_results = get_matrix(
                origin=(user_lat, user_lng),
                destinations=destinations,
                costing="auto",
            )
        except Exception as exc:
            # Valhalla being down/unreachable shouldn't break the whole
            # endpoint - fall back to Haversine-only distance for everyone.
            # Printing the full exception (not just a generic message) is
            # what actually tells you WHY it failed - e.g. connection
            # refused (wrong VALHALLA_URL / container not running) vs a
            # malformed request vs something else.
            print(f"[find_game] Valhalla matrix call failed entirely, falling back to Haversine for all {len(all_locations)} location(s).")
            print(f"[find_game] Underlying error: {exc!r}")
            matrix_results = [None] * len(all_locations)

        fallback_count = 0
        for loc, route_info in zip(all_locations, matrix_results):
            if route_info is not None:
                loc["driving_distance_miles"] = round(route_info["distance_miles"], 2)
                loc["driving_time_minutes"] = round(route_info["time_minutes"], 1)
                loc["distance_source"] = "valhalla"
                # Straight side-by-side comparison - if driving_distance_miles
                # keeps landing suspiciously close to distance_m for every
                # single location, that's a signal the FRONTEND is reading
                # distance_m instead of driving_distance_miles, not that
                # Valhalla is failing (the backend response itself proves
                # Valhalla ran, via "source: valhalla" below).
                print(f"[find_game] OK  \"{loc['place_name']}\" -> "
                      f"haversine={loc['distance_m']} mi | "
                      f"valhalla={loc['driving_distance_miles']} mi "
                      f"({loc['driving_time_minutes']} min) | source=valhalla")
            else:
                loc["driving_distance_miles"] = None
                loc["driving_time_minutes"] = None
                loc["distance_source"] = "haversine"
                fallback_count += 1
                print(f"[find_game] FALLBACK \"{loc['place_name']}\" -> "
                      f"haversine={loc['distance_m']} mi | valhalla=None | source=haversine")

        if fallback_count:
            # Per-location None (rather than the whole batch failing) means
            # Valhalla responded fine but couldn't route to THAT specific
            # point - usually because it's outside the OSM extract you
            # built tiles for (e.g. a search result outside southern India
            # if that's the extract currently loaded).
            print(f"[find_game] {fallback_count}/{len(all_locations)} location(s) fell back to Haversine "
                  f"(Valhalla returned no route for them - check they're inside your built tile extract).")
        else:
            print(f"[find_game] Valhalla matrix call succeeded for all {len(all_locations)} location(s). "
                  f"Response includes driving_distance_miles + distance_source='valhalla' on each - "
                  f"if the app is still showing haversine-looking numbers, check the frontend is "
                  f"reading driving_distance_miles rather than distance_m.")

        # Sort by real driving distance when we have it, falling back to
        # straight-line distance for any location Valhalla couldn't route to
        all_locations = [
            loc for loc in all_locations
            if loc["driving_distance_miles"] is None or loc["driving_distance_miles"] <= radius
        ]
        all_locations.sort(
            key=lambda x: (
                x["driving_distance_miles"] is None,
                x["driving_distance_miles"] if x["driving_distance_miles"] is not None else x["distance_m"],
            )
        )
    else:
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


#  USER ROUTES -pertains to all accses to the user table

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