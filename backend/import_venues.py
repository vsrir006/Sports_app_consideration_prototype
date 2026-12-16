"""
import_venues.py
────────────────
Load sports venues from an OpenStreetMap extract (.osm.pbf) into the
Locations table, so venue search is a database query instead of a call to a
public server.

Use the same file Valhalla routes on (./maps/*.osm.pbf). Re-run whenever you
download a newer extract; existing rows are updated in place (matched on
their OpenStreetMap id) and their location_id, times_used and any sports
added by searches are kept.

    cd backend
    pip install osmium
    python import_venues.py ../maps/california-latest.osm.pbf
    python import_venues.py ../maps/california-latest.osm.pbf --dry-run   # count only

What counts as a venue:
  • anything tagged sport=*                          (courts, pitches, fields)
  • leisure = pitch / sports_centre / sports_hall /
    fitness_centre / stadium / track, if it has a name or a sport
  • a named sports_centre / sports_hall with no sport tag gets
    INDOOR_DEFAULT_SPORTS (see below), because OSM rarely maps indoor courts
Points (nodes) and outlines (ways, stored at their centre) are both imported.
"""

import argparse
import sys
import time

import osmium
from sqlalchemy import text

# Maps an OpenStreetMap sport value to the names the app uses
# (app/(tabs)/find_games.tsx and matchmaking/sport_config.py).
OSM_TO_APP_SPORT = {
    "basketball": ["Basketball"],
    "soccer": ["Soccer"],
    "baseball": ["Baseball"],
    "softball": ["Baseball"],
    "volleyball": ["Volleyball"],
    "beachvolleyball": ["Volleyball"],
    "tennis": ["Tennis"],
    "badminton": ["Badminton"],
    "american_football": ["Football", "Flag Football"],
    "pickleball": ["Pickleball"],
    "table_tennis": ["Table Tennis"],
    "climbing": ["Climbing"],
    "climbing_adventure": ["Climbing"],
}

# OpenStreetMap often tags a gym building only as leisure=sports_centre /
# sports_hall, with no sport=* (e.g. UCR's Student Recreation Center), and
# doesn't map the indoor courts. Such a venue would never match a sport search,
# so a NAMED sports centre/hall with no sport tag gets these instead.
# Edit this list to change what an unlabelled indoor centre is assumed to have.
# (fitness_centre is left out on purpose: most commercial gyms have no courts.)
INDOOR_DEFAULT_SPORTS = ["Basketball", "Volleyball", "Badminton", "Table Tennis"]
INDOOR_DEFAULT_LEISURE = {"sports_centre", "sports_hall"}

# OSM tags every individual climbing route with sport=climbing. Those are
# routes on a wall, not places to meet, so skip them (crags and gyms are kept).
CLIMBING_ROUTE_TAGS = {"route", "route_bottom", "route_top"}

VENUE_LEISURE = {"pitch", "sports_centre", "sports_hall", "fitness_centre", "stadium", "track"}
INDOOR_LEISURE = {"sports_centre", "sports_hall", "fitness_centre"}

UPSERT = text("""
    INSERT INTO locations
        (place_name, address, latitude, longitude, google_place_id,
         sports, opening_hours, indoor, times_used)
    VALUES
        (:name, :address, :lat, :lng, :osm_id,
         CAST(:sports AS text[]), :hours, :indoor, 0)
    ON CONFLICT (google_place_id) DO UPDATE SET
        place_name    = EXCLUDED.place_name,
        address       = EXCLUDED.address,
        latitude      = EXCLUDED.latitude,
        longitude     = EXCLUDED.longitude,
        opening_hours = EXCLUDED.opening_hours,
        indoor        = EXCLUDED.indoor,
        -- keep sports that searches added earlier, add the ones from the map
        sports        = ARRAY(SELECT DISTINCT unnest(locations.sports || EXCLUDED.sports))
""")


def app_sports(sport_tag: str | None) -> list[str]:
    """'tennis;pickleball' -> ['Tennis', 'Pickleball']. Unknown sports are kept,
    title-cased, so adding a sport to the app later needs no re-import."""
    out: list[str] = []
    for raw in (sport_tag or "").split(";"):
        value = raw.strip().lower()
        if not value:
            continue
        for name in OSM_TO_APP_SPORT.get(value, [value.replace("_", " ").title()]):
            if name not in out:
                out.append(name)
    return out


def to_venue(osm_id: str, lat: float, lng: float, tags: dict) -> dict | None:
    if tags.get("climbing") in CLIMBING_ROUTE_TAGS:
        return None

    leisure = tags.get("leisure")
    sports = app_sports(tags.get("sport"))
    name = tags.get("name")

    if not sports and leisure not in VENUE_LEISURE:
        return None
    if not sports and not name:
        return None  # an unnamed sports centre with no sport can't be searched for

    if not sports and leisure in INDOOR_DEFAULT_LEISURE:
        sports = list(INDOOR_DEFAULT_SPORTS)

    if not name:
        name = f"{sports[0]} court" if len(sports) == 1 else "Sports facility"

    address = " ".join(filter(None, [
        tags.get("addr:housenumber"), tags.get("addr:street"), tags.get("addr:city"),
    ]))
    return {
        "name": name,
        "address": address or None,
        "lat": lat,
        "lng": lng,
        "osm_id": osm_id,
        "sports": sports,
        "hours": tags.get("opening_hours"),
        "indoor": leisure in INDOOR_LEISURE or tags.get("indoor") == "yes",
    }


class VenueHandler(osmium.SimpleHandler):
    def __init__(self, on_venue):
        super().__init__()
        self.on_venue = on_venue
        self.seen = 0

    @staticmethod
    def _interesting(tags) -> bool:
        return "sport" in tags or tags.get("leisure") in VENUE_LEISURE

    def node(self, n):
        if not self._interesting(n.tags) or not n.location.valid():
            return
        v = to_venue(f"osm:node/{n.id}", n.location.lat, n.location.lon, dict(n.tags))
        if v:
            self.on_venue(v)

    def way(self, w):
        if not self._interesting(w.tags):
            return
        pts = [(nd.location.lat, nd.location.lon) for nd in w.nodes if nd.location.valid()]
        if not pts:
            return
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]  # closed outline: don't count the first corner twice
        lat = sum(p[0] for p in pts) / len(pts)
        lng = sum(p[1] for p in pts) / len(pts)
        v = to_venue(f"osm:way/{w.id}", lat, lng, dict(w.tags))
        if v:
            self.on_venue(v)


def dedupe(venues: list[dict]) -> list[dict]:
    """Big complexes are often mapped as many courts with the same name.
    Keep one per name per ~100 m, merging their sports."""
    kept: dict[tuple, dict] = {}
    for v in venues:
        key = (v["name"].lower(), round(v["lat"], 3), round(v["lng"], 3))
        if key in kept:
            for s in v["sports"]:
                if s not in kept[key]["sports"]:
                    kept[key]["sports"].append(s)
            kept[key]["indoor"] = kept[key]["indoor"] or v["indoor"]
            kept[key]["hours"] = kept[key]["hours"] or v["hours"]
        else:
            kept[key] = v
    return list(kept.values())


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pbf", help="path to an .osm.pbf (or .osm) extract")
    ap.add_argument("--dry-run", action="store_true", help="read the file and report counts, write nothing")
    ap.add_argument("--batch", type=int, default=1000)
    args = ap.parse_args()

    started = time.time()
    found: list[dict] = []
    print(f"Reading {args.pbf} ... (a state-sized file takes a few minutes)")
    # locations=True gives every way's corner coordinates; 'flex_mem' picks a
    # memory layout that suits the file size.
    VenueHandler(found.append).apply_file(args.pbf, locations=True, idx="flex_mem")
    venues = dedupe(found)
    print(f"Found {len(found)} tagged places -> {len(venues)} venues after merging duplicates "
          f"({time.time() - started:.0f}s)")

    by_sport: dict[str, int] = {}
    for v in venues:
        for s in v["sports"]:
            by_sport[s] = by_sport.get(s, 0) + 1
    for s, n in sorted(by_sport.items(), key=lambda kv: -kv[1])[:15]:
        print(f"  {s:<16} {n}")

    if args.dry_run:
        print("Dry run: nothing written.")
        return 0

    from database.db import engine  # imported late so --dry-run works without a database

    written = 0
    with engine.begin() as conn:
        for i in range(0, len(venues), args.batch):
            conn.execute(UPSERT, venues[i:i + args.batch])
            written += len(venues[i:i + args.batch])
            print(f"  wrote {written}/{len(venues)}", end="\r")
    print(f"\nDone: {written} venues upserted in {time.time() - started:.0f}s.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
