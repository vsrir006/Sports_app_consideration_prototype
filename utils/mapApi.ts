import { API_BASE } from '@/constants/api';

export type LatLng = { lat: number; lng: number };

export type RouteResult = { miles: number; minutes: number; path: [number, number][] };

export type WeatherNow = { temp_f: number; wind_mph: number; precip_in: number; summary: string };
export type WeatherAtTime = {
  time_utc: string;
  temp_f: number;
  rain_chance_pct: number;
  wind_mph: number;
  summary: string;
};
export type WeatherResult = { current: WeatherNow; at_time?: WeatherAtTime };

async function fetchJson(url: string, init?: RequestInit, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
    return json;
  } finally {
    clearTimeout(timer);
  }
}

/** Driving route from the backend's Valhalla server (POST /api/route-eta). */
export async function getRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
  const json = await fetchJson(`${API_BASE}/api/route-eta`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin_lat: from.lat,
      origin_lng: from.lng,
      dest_lat: to.lat,
      dest_lng: to.lng,
    }),
  });
  return { miles: json.distance_miles, minutes: json.eta_minutes, path: json.path };
}

/** Weather at a spot, optionally the forecast for a game time (GET /api/weather). */
export async function getWeather(at: LatLng, when?: string | Date): Promise<WeatherResult> {
  const params = new URLSearchParams({ latitude: String(at.lat), longitude: String(at.lng) });
  if (when) params.set('when', typeof when === 'string' ? when : when.toISOString());
  return fetchJson(`${API_BASE}/api/weather?${params}`);
}
