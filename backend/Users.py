import os
import json
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
os.makedirs(DATA_DIR, exist_ok=True)

PHOTOS_DIR = os.path.join(DATA_DIR, "photos")
os.makedirs(PHOTOS_DIR, exist_ok=True)

USERS_FILE = os.path.join(DATA_DIR, "users.json")

app = Flask(__name__)
CORS(app)

LOCAL_TZ = ZoneInfo("America/Los_Angeles")


# ─── Load / save helpers ──────────────────────────────────────────────────────

def load_users() -> dict:
    if not os.path.exists(USERS_FILE):
        return {}
    with open(USERS_FILE, "r") as f:
        return json.load(f)


def save_users(users: dict):
    with open(USERS_FILE, "w") as f:
        json.dump(users, f, indent=2)


# ─── /api/signup ─────────────────────────────────────────────────────────────

@app.route("/api/signup", methods=["POST"])
def signup():
    """
    Accepts multipart/form-data with fields:
        uid, name, phone, username, gender, age
        photo (optional file)

    Saves user to data/users.json
    Saves photo to data/photos/<uid>.<ext>
    Returns the saved profile as JSON
    """

    uid      = request.form.get("uid")
    name     = request.form.get("name")
    phone    = request.form.get("phone")
    username = request.form.get("username")
    gender   = request.form.get("gender")
    age      = request.form.get("age")

    # ── Validate ──────────────────────────────────────────────────────────────
    missing = [f for f, v in {"uid": uid, "name": name, "phone": phone,
                               "username": username, "gender": gender, "age": age}.items() if not v]
    if missing:
        return jsonify({"error": f"Missing fields: {', '.join(missing)}"}), 400

    try:
        age = int(age)
    except ValueError:
        return jsonify({"error": "Age must be a number"}), 400

    # ── Check username uniqueness ─────────────────────────────────────────────
    users = load_users()
    for existing in users.values():
        if existing.get("username", "").lower() == username.lower():
            return jsonify({"error": "Username already taken"}), 409

    # ── Handle photo upload ───────────────────────────────────────────────────
    photo_path = None
    if "photo" in request.files:
        file = request.files["photo"]
        ext  = file.filename.rsplit(".", 1)[-1] if "." in file.filename else "jpg"
        filename   = f"{uid}.{ext}"
        photo_path = os.path.join(PHOTOS_DIR, filename)
        file.save(photo_path)
        photo_path = f"data/photos/{filename}"   # relative path stored in JSON

    # ── Build profile ─────────────────────────────────────────────────────────
    profile = {
        "uid":       uid,
        "name":      name,
        "phone":     phone,
        "username":  username,
        "gender":    gender,
        "age":       age,
        "photo":     photo_path,
        "sports":    [],
        "createdAt": datetime.now(LOCAL_TZ).isoformat(),
    }

    users[uid] = profile
    save_users(users)

    return jsonify({"success": True, "profile": profile}), 201


# ─── /api/user/<uid> — fetch profile ─────────────────────────────────────────

@app.route("/api/user/<uid>", methods=["GET"])
def get_user(uid):
    users = load_users()
    if uid not in users:
        return jsonify({"error": "User not found"}), 404
    return jsonify(users[uid]), 200


# ─── Run ──────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)