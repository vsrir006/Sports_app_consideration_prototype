import os
from datetime import datetime
from zoneinfo import ZoneInfo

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
from database.routes.valhalla import get_route

from database.routes.location_db import (
    upsert_location,
    get_location_by_id,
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

from services.venue_search import (
    search_and_upsert_venues,
)
from services.weather import get_weather

from matchmaking.engine import (
    request_match,
    get_match_status,
    cancel_match_request,
)

# ─── Setup ────────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, '.env'))          # backend/.env
load_dotenv(os.path.join(BASE_DIR, '..', '.env')) 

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

def decode_polyline6(encoded: str) -> list[list[float]]:
    """Decode a Valhalla shape (Google polyline algorithm, precision 6) into
    [[lat, lng], ...] so the app can draw it without a polyline library."""
    coords, index, lat, lng = [], 0, 0, 0
    while index < len(encoded):
        for which in (0, 1):
            shift = result = 0
            while True:
                b = ord(encoded[index]) - 63
                index += 1
                result |= (b & 0x1F) << shift
                shift += 5
                if b < 0x20:
                    break
            delta = ~(result >> 1) if result & 1 else result >> 1
            if which == 0:
                lat += delta
            else:
                lng += delta
        coords.append([lat / 1e6, lng / 1e6])
    return coords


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
    """
    Body: { sport, radius (miles), latitude, longitude }
    Returns: { locations: [ { place_name, distance_m, driving_distance_miles,
                               driving_time_minutes, distance_source, hours,
                               lat, lng, location_id, sports } ] }

    Thin wrapper — the OpenStreetMap / Haversine / Valhalla pipeline now
    lives in services.venue_search.search_and_upsert_venues(), which is
    the same function the matchmaking engine calls to build candidate
    location lists. One implementation, two callers — the debug logging
    you added lives there now too.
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

    try:
        locations = search_and_upsert_venues(sport, user_lat, user_lng, radius)
    except RuntimeError as e:
        print(f"[find-game] venue search failed: {e}")
        return jsonify({"error": str(e)}), 502

    return jsonify({"locations": locations}), 200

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
    try:
        location = get_location_by_id(int(location_id))
    except ValueError:
        return jsonify({"error": "location_id must be a number"}), 400

    if location is None:
        return jsonify({"error": "Location not found"}),404



    return jsonify({

        "location_id": location.location_id,

        "place_name": location.place_name,

        "address": location.address,

        "latitude": location.latitude,

        "longitude": location.longitude,

        "source_id": location.google_place_id,   # e.g. "osm:node/123"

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
#  MATCHMAKING ROUTES
#  Priority order (enforced inside matchmaking.engine.request_match):
#    1. compatible manual game  2. compatible generated game
#    3. compatible pool         4. new pool
# ─────────────────────────────────────────────────────────────────────────────

@app.route("/api/matchmake", methods=["POST"])
def api_matchmake():
    """
    Body: {
        uid, username, sport,
        latitude, longitude, max_travel_miles,
        window_start, window_end,          # ISO 8601
        min_notice_minutes,
        is_rated, rating_restricted, minimum_rating, maximum_rating
    }

    Returns immediately — either a direct MATCHED result (an existing
    game had room) or a SEARCHING/PROVISIONAL state with a request_id
    to poll via GET /api/matchmake/<request_id>.
    """
    print("[api_matchmake] HTTP request received")
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    required = ["uid", "username", "sport", "latitude", "longitude",
                "max_travel_miles", "window_start", "window_end",
                "min_notice_minutes", "is_rated"]
    missing = [k for k in required if data.get(k) is None]
    if missing:
        return jsonify({"error": f"Missing fields: {missing}"}), 400

    try:
        window_start = datetime.fromisoformat(data["window_start"].replace("Z", "+00:00"))
        window_end   = datetime.fromisoformat(data["window_end"].replace("Z", "+00:00"))
    except ValueError:
        return jsonify({"error": "window_start/window_end must be ISO 8601"}), 400

    try:
        result = request_match(
            uid                 = data["uid"],
            username             = data["username"],
            sport                = data["sport"],
            departure_lat        = float(data["latitude"]),
            departure_lng        = float(data["longitude"]),
            max_travel_miles     = float(data["max_travel_miles"]),
            window_start         = window_start,
            window_end            = window_end,
            min_notice_minutes    = int(data["min_notice_minutes"]),
            is_rated              = bool(data["is_rated"]),
            rating_restricted     = bool(data.get("rating_restricted", False)),
            minimum_rating        = float(data["minimum_rating"]) if data.get("minimum_rating") else None,
            maximum_rating        = float(data["maximum_rating"]) if data.get("maximum_rating") else None,
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500

    if "error" in result:
        return jsonify(result), 400

    status_code = 201 if result.get("status") == "MATCHED" else 202
    return jsonify(result), status_code


@app.route("/api/matchmake/<int:request_id>", methods=["GET"])
def api_matchmake_status(request_id):
    result = get_match_status(request_id)
    if "error" in result:
        return jsonify(result), 404
    return jsonify(result), 200


@app.route("/api/matchmake/<int:request_id>", methods=["DELETE"])
def api_matchmake_cancel(request_id):
    result = cancel_match_request(request_id)
    if "error" in result:
        return jsonify(result), 400
    return jsonify(result), 200


#  MAP / WEATHER ROUTES

@app.route("/api/route-eta", methods=["POST"])
def route_eta():
    """
    Body: { origin_lat, origin_lng, dest_lat, dest_lng, costing? }
    Returns: { distance_miles, eta_minutes, path: [[lat, lng], ...] }
    Driving route from your own Valhalla server, for drawing on the venue map.
    """
    data = request.get_json(silent=True) or {}
    try:
        origin = (float(data["origin_lat"]), float(data["origin_lng"]))
        dest   = (float(data["dest_lat"]),   float(data["dest_lng"]))
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "origin_lat, origin_lng, dest_lat, dest_lng required"}), 400
    try:
        route = get_route(origin, dest, costing=data.get("costing", "auto"), timeout=15)
    except Exception as exc:
        # Body of Valhalla's reply, if it sent one (it explains "no route" errors).
        detail = getattr(getattr(exc, "response", None), "text", "") or ""
        print(f"[route-eta] Valhalla route {origin} -> {dest} failed: {exc!r} {detail[:300]}")
        return jsonify({"error": f"No route: {detail[:200] or exc}"}), 503
    return jsonify({
        "distance_miles": round(route["distance_miles"], 2),
        "eta_minutes":    round(route["time_minutes"], 1),
        "path":           decode_polyline6(route["shape"]),
    }), 200


@app.route("/api/weather", methods=["GET"])
def api_weather():
    """
    Query: latitude, longitude, when? (ISO 8601, e.g. a game's scheduled_time)
    Returns: { current, at_time?, stale, fetched_at }
          or { unavailable: true, message, retry_after_s }  — see services/weather.py
    """
    try:
        lat = float(request.args["latitude"])
        lng = float(request.args["longitude"])
    except (KeyError, ValueError):
        return jsonify({"error": "latitude and longitude required"}), 400

    when = None
    if request.args.get("when"):
        try:
            when = datetime.fromisoformat(request.args["when"].replace("Z", "+00:00"))
        except ValueError:
            return jsonify({"error": "when must be ISO 8601"}), 400

    # Never fails on provider trouble: returns {"unavailable": true, ...} and
    # queues the location for a background retry (see services/weather.py).
    return jsonify(get_weather(lat, lng, when)), 200


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)