import requests
import math
from dotenv import load_dotenv
import os
from datetime import datetime
from zoneinfo import ZoneInfo
from google.oauth2.service_account import Credentials
from googleapiclient.discovery import build

load_dotenv()
API_KEY = os.getenv("API_KEY")

spreadsheet_id = os.getenv("spreadsheet_id")



url = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"

LOCAL_TZ = ZoneInfo("America/Los_Angeles")

keyword = input("sport Type: ")
radius = input("enter radius ")
user_lat = 34.1381407763556
user_lng = -117.56053967256484

params = {
    "location": f"{user_lat},{user_lng}",
    "radius": radius,
    "keyword": keyword,
    "key": API_KEY
}

# GOOGLE SHEETS AUTH
SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]

creds = Credentials.from_service_account_file(
    "backend/credentials.json",
    scopes=SCOPES
)

service = build("sheets", "v4", credentials=creds)


# ---------------------------------------------------
# LOCATION CLASS
# ---------------------------------------------------

class Location:

    def __init__(self, place_name, distance_m, hours=None):

        self.place_name = place_name
        self.distance_m = distance_m
        self.hours = hours




# ---------------------------------------------------
# GOOGLE MAPS REQUEST
# ---------------------------------------------------

response = requests.get(url, params=params)
data = response.json()

R = 6371.0
locations = []

for place in data.get("results", []):

    place_lat = place["geometry"]["location"]["lat"]
    place_lng = place["geometry"]["location"]["lng"]

    dlat = math.radians(place_lat - user_lat)
    dlon = math.radians(place_lng - user_lng)

    a = (math.sin(dlat/2)**2 +
         math.cos(math.radians(user_lat)) *
         math.cos(math.radians(place_lat)) *
         math.sin(dlon/2)**2)

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    distance_m = (R * c) / 1.609

    loc = Location(
        place_name=place["name"],
        distance_m=distance_m,
        hours=place.get("opening_hours", {}).get("weekday_text")
    )

    loc.lat = place_lat
    loc.lng = place_lng

    locations.append(loc)
    

# ---------------------------------------------------
# DISPLAY LOCATIONS
# ---------------------------------------------------

print("\nAvailable Locations:\n")

for i, loc in enumerate(locations):
    name = loc.place_name
    distance = round(loc.distance_m, 2)
    
    # Default message if hours are not available
    hours_text = ", ".join(loc.hours) if loc.hours else "Hours unavailable"
    print(f"{i+1}) {loc.place_name} - {round(loc.distance_m,2)} miles - {hours_text}")
    



# ---------------------------------------------------
# USER SELECTS LOCATION
# ---------------------------------------------------

choice = int(input("\nSelect a location number: ")) - 1

selected_location = locations[choice]

print("\nSelected:", selected_location.place_name)

