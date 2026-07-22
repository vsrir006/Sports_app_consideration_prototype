import math
import os
from datetime import datetime
from zoneinfo import ZoneInfo

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from google.oauth2.service_account import Credentials
from googleapiclient.discovery import build

# ─── Setup ───────────────────────────────────────────────────────────────────
load_dotenv()
API_KEY        = os.getenv("API_KEY")
SPREADSHEET_ID = os.getenv("spreadsheet_id")
LOCAL_TZ       = ZoneInfo("America/Los_Angeles")

app = Flask(__name__)
CORS(app)  # allows your Expo app to reach this server

# ─── Google Sheets auth (done once at startup) ────────────────────────────────
SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]
creds  = Credentials.from_service_account_file(
    "backend/credentials.json", scopes=SCOPES
)
sheets_service = build("sheets", "v4", credentials=creds)


# ─── Haversine distance (miles) ───────────────────────────────────────────────
def haversine_miles(lat1, lng1, lat2, lng2):
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2) ** 2
    )
    return (R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))) / 1.609


# ─── Log selected venue to Google Sheets ─────────────────────────────────────
def log_to_sheets(sport, place_name, distance_miles, lat, lng):
    timestamp = datetime.now(LOCAL_TZ).strftime("%Y-%m-%d %H:%M:%S")
    row = [[timestamp, sport, place_name, round(distance_miles, 2), lat, lng]]
    sheets_service.spreadsheets().values().append(
        spreadsheetId=SPREADSHEET_ID,
        range="Sheet1!A1",
        valueInputOption="RAW",
        body={"values": row},
    ).execute()


# ─── /api/find-game ───────────────────────────────────────────────────────────
@app.route("/api/find-game", methods=["POST"])
def find_game():
    """
    Expects JSON body:
        {
            "sport":     "Basketball",
            "radius":    10,          # miles
            "latitude":  34.138,
            "longitude": -117.560
        }

    Returns:
        {
            "locations": [
                {
                    "place_name": "...",
                    "distance_m": 2.34,   # miles (keeping your field name)
                    "hours":      ["Monday: 9AM-9PM", ...] | null,
                    "lat":        34.12,
                    "lng":        -117.55
                },
                ...
            ]
        }
    """
    data = request.get_json(silent=True)

    # ── Validate incoming fields ──────────────────────────────────────────────
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    sport     = data.get("sport")
    radius    = data.get("radius")
    user_lat  = data.get("latitude")
    user_lng  = data.get("longitude")

    if not all([sport, radius, user_lat, user_lng]):
        return jsonify({"error": "Missing required fields: sport, radius, latitude, longitude"}), 400

    try:
        radius   = float(radius)
        user_lat = float(user_lat)
        user_lng = float(user_lng)
    except (TypeError, ValueError):
        return jsonify({"error": "radius, latitude, and longitude must be numbers"}), 400

    # Convert miles → metres for Google Places API
    radius_metres = radius * 1609.34

    # ── Call Google Maps Places API ───────────────────────────────────────────
    url    = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
    params = {
        "location": f"{user_lat},{user_lng}",
        "radius":   radius_metres,
        "keyword":  sport,
        "key":      API_KEY,
    }

    try:
        response = requests.get(url, params=params, timeout=10)
        response.raise_for_status()
        places_data = response.json()
    except requests.RequestException as e:
        return jsonify({"error": f"Google Maps request failed: {str(e)}"}), 502

    if places_data.get("status") not in ("OK", "ZERO_RESULTS"):
        return jsonify({
            "error": f"Google Maps error: {places_data.get('status')}",
            "details": places_data.get("error_message", "")
        }), 502

    # ── Build location list ───────────────────────────────────────────────────
    locations = []

    for place in places_data.get("results", []):
        place_lat = place["geometry"]["location"]["lat"]
        place_lng = place["geometry"]["location"]["lng"]

        distance  = haversine_miles(user_lat, user_lng, place_lat, place_lng)
        hours     = place.get("opening_hours", {}).get("weekday_text")  # list or None

        locations.append({
            "place_name": place["name"],
            "distance_m": round(distance, 2),   # miles — keeping your field name
            "hours":      hours,
            "lat":        place_lat,
            "lng":        place_lng,
        })

    # Sort closest first
    locations.sort(key=lambda x: x["distance_m"])

    return jsonify({"locations": locations}), 200


# ─── /api/select-venue  (optional — logs choice to Sheets) ───────────────────
@app.route("/api/select-venue", methods=["POST"])
def select_venue():
    """
    Call this when the user taps 'Select This Venue' in the app.

    Expects JSON body:
        {
            "sport":      "Basketball",
            "place_name": "LA Fitness",
            "distance_m": 1.23,
            "lat":        34.12,
            "lng":        -117.55
        }
    """
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "No JSON body received"}), 400

    required = ["sport", "place_name", "distance_m", "lat", "lng"]
    if not all(k in data for k in required):
        return jsonify({"error": f"Missing fields. Required: {required}"}), 400

    try:
        log_to_sheets(
            sport          = data["sport"],
            place_name     = data["place_name"],
            distance_miles = float(data["distance_m"]),
            lat            = float(data["lat"]),
            lng            = float(data["lng"]),
        )
    except Exception as e:
        return jsonify({"error": f"Sheets write failed: {str(e)}"}), 500

    return jsonify({"success": True}), 200


# ─── Run ──────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    # 0.0.0.0 makes it reachable from your phone on the same WiFi
    app.run(host="0.0.0.0", port=5000, debug=True)