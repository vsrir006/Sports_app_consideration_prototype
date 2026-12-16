"""
weather.py
──────────
Weather for any lat/lng via Open-Meteo (no API key). Free tier is for
non-commercial use; check https://open-meteo.com/en/terms before launch.

get_weather(lat, lng, when=None) never raises for provider problems. It returns:

    Fresh or cached data:
        {"current": {...}, "at_time": {...}?, "stale": bool, "fetched_at": iso}
    Provider busy/unreachable and nothing cached yet:
        {"unavailable": True, "message": "Weather unavailable currently", "retry_after_s": int}

When a lookup fails, the location goes into a background queue. A worker
thread retries it with exponential backoff and fills the cache, so the next
request for that area gets real data. One queue entry per ~1 km area, so
many venues near each other cost one retry, not many.
"""

import threading
import time
from datetime import datetime, timedelta, timezone

import requests

OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
FRESH_SECONDS = 600            # serve from cache without refetching for 10 min
STALE_OK_SECONDS = 3 * 3600    # if the provider is down, older data is still shown (marked stale)
REQUEST_TIMEOUT = 6
RETRY_BASE_SECONDS = 30        # first retry after 30 s, then 60, 120, ... capped below
RETRY_MAX_SECONDS = 15 * 60
GIVE_UP_AFTER = 8              # drop a queued location after this many failed retries

WMO = {
    0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow",
    80: "Rain showers", 81: "Rain showers", 82: "Heavy showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
}

_lock = threading.Lock()
_cache: dict[tuple, tuple[float, dict]] = {}     # key -> (fetched_at, raw Open-Meteo json)
_queue: dict[tuple, dict] = {}                   # key -> {"lat", "lng", "attempts", "next_try"}
_provider_busy_until = 0.0                       # skip live calls while the provider is backing us off
_wake = threading.Event()
_worker_started = False


class WeatherUnavailable(Exception):
    pass


def _key(lat: float, lng: float) -> tuple:
    return (round(lat, 2), round(lng, 2))  # ~1 km; nearby venues share an entry


def _fetch_live(lat: float, lng: float) -> dict:
    try:
        res = requests.get(OPEN_METEO, params={
            "latitude": lat, "longitude": lng,
            "current": "temperature_2m,precipitation,weather_code,wind_speed_10m",
            "hourly": "temperature_2m,precipitation_probability,weather_code,wind_speed_10m",
            "temperature_unit": "fahrenheit", "wind_speed_unit": "mph",
            "timezone": "GMT",          # hourly timestamps come back in UTC
            "forecast_days": 7,
        }, timeout=REQUEST_TIMEOUT)
    except requests.RequestException as e:
        raise WeatherUnavailable(f"unreachable: {e}") from e
    if res.status_code != 200:
        raise WeatherUnavailable(f"HTTP {res.status_code}")
    try:
        data = res.json()
        data["current"]  # make sure it's a real forecast, not an error body
    except (ValueError, KeyError) as e:
        raise WeatherUnavailable("bad response") from e
    return data


def _enqueue(key: tuple, lat: float, lng: float) -> int:
    """Add a location to the retry queue (once). Returns seconds until its next retry."""
    with _lock:
        item = _queue.get(key)
        if item is None:
            item = {"lat": lat, "lng": lng, "attempts": 0, "next_try": time.time() + RETRY_BASE_SECONDS}
            _queue[key] = item
            print(f"[weather] queued {key} for retry")
        wait = max(1, int(item["next_try"] - time.time()))
    _ensure_worker()
    _wake.set()
    return wait


def _worker():
    global _provider_busy_until
    while True:
        _wake.wait(timeout=5)
        _wake.clear()
        now = time.time()
        with _lock:
            due = [(k, dict(v)) for k, v in _queue.items() if v["next_try"] <= now]
        for key, item in due:
            try:
                data = _fetch_live(item["lat"], item["lng"])
            except WeatherUnavailable as e:
                with _lock:
                    q = _queue.get(key)
                    if q is None:
                        continue
                    q["attempts"] += 1
                    if q["attempts"] >= GIVE_UP_AFTER:
                        _queue.pop(key, None)
                        print(f"[weather] giving up on {key} after {q['attempts']} retries ({e})")
                        continue
                    delay = min(RETRY_MAX_SECONDS, RETRY_BASE_SECONDS * 2 ** q["attempts"])
                    q["next_try"] = time.time() + delay
                    _provider_busy_until = q["next_try"]
                print(f"[weather] retry for {key} failed ({e}); next try in {delay}s")
                continue
            with _lock:
                _cache[key] = (time.time(), data)
                _queue.pop(key, None)
                _provider_busy_until = 0.0
            print(f"[weather] retry for {key} succeeded; cache updated")


def _ensure_worker():
    global _worker_started
    with _lock:
        if _worker_started:
            return
        _worker_started = True
    threading.Thread(target=_worker, name="weather-retry", daemon=True).start()


def _shape(data: dict, when: datetime | None) -> dict:
    cur = data["current"]
    out = {"current": {
        "temp_f": cur["temperature_2m"],
        "wind_mph": cur["wind_speed_10m"],
        "precip_in": cur["precipitation"],
        "summary": WMO.get(cur["weather_code"], "Unknown"),
    }}
    if when:
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        # Round to the nearest hour.
        utc = (when.astimezone(timezone.utc) + timedelta(minutes=30)).replace(
            minute=0, second=0, microsecond=0)
        h = data["hourly"]
        stamp = utc.strftime("%Y-%m-%dT%H:00")
        if stamp in h["time"]:
            i = h["time"].index(stamp)
            out["at_time"] = {
                "time_utc": stamp,
                "temp_f": h["temperature_2m"][i],
                "rain_chance_pct": h["precipitation_probability"][i],
                "wind_mph": h["wind_speed_10m"][i],
                "summary": WMO.get(h["weather_code"][i], "Unknown"),
            }
    return out


def get_weather(lat: float, lng: float, when: datetime | None = None) -> dict:
    """Current conditions, plus the forecast for `when` (a game time) if given."""
    global _provider_busy_until
    key = _key(lat, lng)
    now = time.time()

    with _lock:
        cached = _cache.get(key)
        busy = now < _provider_busy_until
        queued = key in _queue

    if cached and now - cached[0] < FRESH_SECONDS:
        return _result(cached, when, stale=False)

    # Only call the provider live if it isn't currently backing us off
    # and this area isn't already waiting in the retry queue.
    if not busy and not queued:
        try:
            data = _fetch_live(lat, lng)
            with _lock:
                _cache[key] = (time.time(), data)
            return _result((time.time(), data), when, stale=False)
        except WeatherUnavailable as e:
            print(f"[weather] live lookup for {key} failed ({e}); queuing")
            with _lock:
                _provider_busy_until = time.time() + RETRY_BASE_SECONDS

    wait = _enqueue(key, lat, lng)

    if cached and now - cached[0] < STALE_OK_SECONDS:
        return _result(cached, when, stale=True)

    return {"unavailable": True, "message": "Weather unavailable currently", "retry_after_s": wait}


def _result(cached: tuple, when: datetime | None, stale: bool) -> dict:
    fetched_at, data = cached
    out = _shape(data, when)
    out["stale"] = stale
    out["fetched_at"] = datetime.fromtimestamp(fetched_at, timezone.utc).isoformat()
    return out
