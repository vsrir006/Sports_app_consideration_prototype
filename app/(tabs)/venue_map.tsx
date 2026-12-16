import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as BaseWebView, type WebViewMessageEvent } from 'react-native-webview';

import { getRoute, getWeather, type LatLng, type RouteResult, type WeatherResult } from '@/utils/mapApi';

// Same shape /api/find-game returns (services/venue_search.py).
type Venue = {
  place_name: string;
  address?: string;
  distance_m: number;
  driving_distance_miles?: number | null;
  driving_time_minutes?: number | null;
  distance_source?: 'valhalla' | 'haversine';
  location_id?: number;
  hours?: string[] | null;
  indoor?: boolean;
  lat: number;
  lng: number;
};

// react-native-webview 14's typings default the generic to `undefined`, which makes its
// props `never` under current TypeScript. Pinning the generic to `{}` restores them.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
const WebView = BaseWebView<{}>;
type WebViewRef = InstanceType<typeof WebView>;

const FALLBACK: LatLng = { lat: 33.9806, lng: -117.3755 };

const miles = (v: Venue) => v.driving_distance_miles ?? v.distance_m;

// Same colours as the list on game_results.tsx.
const distanceColor = (mi: number) => (mi <= 2 ? '#34A853' : mi <= 6 ? '#FBBC04' : '#EA4335');

// Leaflet + OpenStreetMap tiles inside a WebView: no Google, no API key, works in Expo Go.
const buildHtml = (center: LatLng) => `<!DOCTYPE html>
<html><head>
<meta name='viewport' content='width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no'>
<link rel='stylesheet' href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'>
<style>
  html,body,#map{height:100%;margin:0;background:#0D0D0D}
  .pin{width:28px;height:28px;border-radius:14px;border:2px solid #fff;color:#fff;font:700 13px -apple-system,Roboto,sans-serif;
       display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.5)}
  .pin.sel{transform:scale(1.25);border-color:#1A73E8}
</style>
</head><body>
<div id='map'></div>
<script src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'></script>
<script>
var map = L.map('map', { zoomControl: false }).setView([${center.lat}, ${center.lng}], 13);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

function send(o) { window.ReactNativeWebView.postMessage(JSON.stringify(o)); }

var meLayer = null;
function setMe(me) {
  if (meLayer) { map.removeLayer(meLayer); meLayer = null; }
  if (!me) return;
  meLayer = L.circleMarker([me.lat, me.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#1A73E8', fillOpacity: 1 }).addTo(map);
}

// One numbered pin per venue. Numbers match the list on the results screen.
var venueLayer = L.layerGroup().addTo(map);
var markers = [];
function setVenues(items) {
  venueLayer.clearLayers();
  markers = [];
  items.forEach(function (v, i) {
    var el = document.createElement('div');
    el.className = 'pin';
    el.style.background = v.color;
    el.textContent = String(i + 1);
    var icon = L.divIcon({ html: el.outerHTML, className: '', iconSize: [28, 28], iconAnchor: [14, 14] });
    var m = L.marker([v.lat, v.lng], { icon: icon }).addTo(venueLayer);
    m.on('click', function () { send({ type: 'select', index: i }); });
    markers.push({ marker: m, color: v.color, n: i + 1 });
  });
}
function highlight(index) {
  markers.forEach(function (m, i) {
    var el = m.marker.getElement();
    if (el && el.firstChild) { el.firstChild.className = 'pin' + (i === index ? ' sel' : ''); }
    if (i === index) { m.marker.setZIndexOffset(1000); map.panTo(m.marker.getLatLng()); } else { m.marker.setZIndexOffset(0); }
  });
}
function fitAll(items, me) {
  var pts = items.map(function (v) { return [v.lat, v.lng]; });
  if (me) { pts.push([me.lat, me.lng]); }
  if (pts.length > 1) { map.fitBounds(pts, { padding: [50, 50], maxZoom: 16 }); }
  else if (pts.length === 1) { map.setView(pts[0], 15); }
}

var routeLine = null;
function drawRoute(coords) {
  if (routeLine) { map.removeLayer(routeLine); routeLine = null; }
  if (!coords || !coords.length) { return; }
  routeLine = L.polyline(coords, { weight: 5, color: '#1A73E8' }).addTo(map);
  map.fitBounds(routeLine.getBounds(), { padding: [50, 50] });
}

map.on('click', function () { send({ type: 'deselect' }); });
send({ type: 'ready' });
</script>
</body></html>`;

export default function VenueMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const web = useRef<WebViewRef>(null);

  const [venues, setVenues] = useState<Venue[]>([]);
  const [sport, setSport] = useState('');
  const [me, setMe] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(true);
  const [ready, setReady] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const selected = selectedIndex != null ? venues[selectedIndex] ?? null : null;

  // Venues come from the last search (game_results.tsx saves it to AsyncStorage).
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem('last_game_search').then((raw) => {
        if (!raw) return;
        try {
          const cached = JSON.parse(raw);
          setVenues(cached.locations ?? []);
          setSport(cached.sport ?? '');
        } catch {
          // ignore a corrupt cache
        }
      });
    }, []),
  );

  // Player position, once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (!cancelled) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        }
      } catch {
        // fall back to the default area / the venues themselves
      }
      if (!cancelled) setLocating(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Build the page once we know where to centre it. Later changes are injected, not rebuilt.
  const html = useMemo(() => {
    if (locating) return '';
    return buildHtml(me ?? FALLBACK);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locating]);

  const inject = (js: string) => web.current?.injectJavaScript(`${js}; true;`);

  // Push pins whenever the venue list or position changes.
  useEffect(() => {
    if (!ready) return;
    const pins = venues.map((v) => ({ lat: v.lat, lng: v.lng, color: distanceColor(miles(v)) }));
    inject(`setMe(${JSON.stringify(me)})`);
    inject(`setVenues(${JSON.stringify(pins)})`);
    inject(`fitAll(${JSON.stringify(pins)}, ${JSON.stringify(me)})`);
  }, [ready, venues, me]);

  // Selecting a pin: highlight it, clear the old route, load weather for that spot.
  useEffect(() => {
    if (!ready) return;
    inject(`highlight(${selectedIndex ?? -1})`);
    inject('drawRoute([])');
    if (!selected) return;

    let cancelled = false;
    getWeather({ lat: selected.lat, lng: selected.lng })
      .then((w) => !cancelled && setWeather(w))
      .catch((e: Error) => !cancelled && setWeatherError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, ready]);

  const showRoute = async () => {
    if (!selected || !me) return;
    setRouteLoading(true);
    setRouteError(null);
    try {
      const r = await getRoute(me, { lat: selected.lat, lng: selected.lng });
      setRoute(r);
      inject(`drawRoute(${JSON.stringify(r.path)})`);
    } catch (e: any) {
      setRouteError(e?.message ?? 'Route unavailable');
    } finally {
      setRouteLoading(false);
    }
  };

  const selectVenue = async () => {
    if (!selected) return;
    // Same payload game_results.tsx saves, so create_game.tsx works unchanged.
    await AsyncStorage.setItem(
      'selected_venue',
      JSON.stringify({
        place_name: selected.place_name,
        location_id: selected.location_id,
        lat: selected.lat,
        lng: selected.lng,
        hours: selected.hours ?? [],
      }),
    );
    router.push('/create_game');
  };

  const choose = (index: number | null) => {
    setSelectedIndex(index);
    setRoute(null);
    setRouteError(null);
    setWeather(null);
    setWeatherError(null);
  };

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data);
      if (m.type === 'ready') setReady(true);
      if (m.type === 'select') choose(m.index);
      if (m.type === 'deselect') choose(null);
    } catch {
      // ignore malformed messages
    }
  };

  const weatherLine = () => {
    if (!selected) return '';
    if (weatherError) return 'Weather unavailable';
    if (!weather) return 'Loading weather…';
    const c = weather.current;
    const base = `${c.summary} · ${Math.round(c.temp_f)}°F · wind ${Math.round(c.wind_mph)} mph`;
    return selected.indoor ? `${base} (indoor venue)` : base;
  };

  return (
    <View style={s.root}>
      <View style={s.mapWrap}>
        {locating ? (
          <View style={s.center}>
            <ActivityIndicator color={BRAND} />
          </View>
        ) : (
          <WebView
            ref={web}
            javaScriptEnabled
            onMessage={onMessage}
            originWhitelist={['*']}
            // OSM tile servers want a real referer; any https base URL you control works.
            source={{ html, baseUrl: 'https://sportsapp.example.com' }}
            style={s.map}
          />
        )}

        <Pressable
          accessibilityLabel="Back to list"
          onPress={() => router.back()}
          style={[s.back, { top: insets.top + 8 }]}
        >
          <Text style={s.backText}>← List</Text>
        </Pressable>
      </View>

      <View style={[s.sheet, { paddingBottom: 16 + insets.bottom }]}>
        {selected ? (
          <>
            <Text style={s.title} numberOfLines={1}>
              {selectedIndex! + 1}. {selected.place_name}
            </Text>
            {!!selected.address && <Text style={s.sub}>{selected.address}</Text>}
            <Text style={s.sub}>
              {miles(selected).toFixed(1)} mi
              {selected.driving_time_minutes != null
                ? ` · ${Math.round(selected.driving_time_minutes)} min drive`
                : ' (straight-line)'}
            </Text>
            <Text style={s.sub}>🕐 {selected.hours?.length ? selected.hours.join(' · ') : 'Hours not listed'}</Text>
            <Text style={s.sub}>{weatherLine()}</Text>
            {(route || routeError) && (
              <Text style={s.sub}>
                {route ? `Route: ${route.miles} mi · ${Math.round(route.minutes)} min` : routeError}
              </Text>
            )}
            <View style={s.row}>
              <Pressable
                style={[s.btn, s.btnGhost, (!me || routeLoading) && s.btnDisabled]}
                disabled={!me || routeLoading}
                onPress={showRoute}
              >
                <Text style={s.btnGhostText}>{routeLoading ? 'Routing…' : 'Show route'}</Text>
              </Pressable>
              <Pressable style={[s.btn, s.btnPrimary]} onPress={selectVenue}>
                <Text style={s.btnPrimaryText}>Select venue</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={s.title}>{sport ? `${sport} venues` : 'Venues'}</Text>
            <Text style={s.sub}>
              {venues.length
                ? `${venues.length} venue${venues.length === 1 ? '' : 's'} · tap a pin for details`
                : 'No venues yet. Run a search first.'}
            </Text>
          </>
        )}
        {!locating && !me && (
          <Text style={[s.sub, { marginTop: 6 }]}>
            Couldn’t get your location, so routes are unavailable.
          </Text>
        )}
        <Text style={s.credit}>Map data © OpenStreetMap contributors</Text>
      </View>
    </View>
  );
}

const DARK = '#0D0D0D';
const CARD = '#1C1C1E';
const BORDER = '#2C2C2E';
const GREY = '#9CA3AF';
const BRAND = '#1A73E8';

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: DARK },
  mapWrap: { flex: 1 },
  map: { flex: 1, backgroundColor: DARK },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  back: {
    position: 'absolute',
    left: 14,
    paddingHorizontal: 12,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
  },
  backText: { color: '#fff', fontWeight: '700' },
  sheet: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: CARD,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    gap: 3,
  },
  title: { color: '#fff', fontSize: 17, fontWeight: '700' },
  sub: { color: GREY, fontSize: 13 },
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnPrimary: { backgroundColor: BRAND },
  btnPrimaryText: { color: '#fff', fontWeight: '700' },
  btnGhost: { borderWidth: 1, borderColor: BORDER },
  btnGhostText: { color: '#fff', fontWeight: '600' },
  btnDisabled: { opacity: 0.5 },
  credit: { color: '#4B5563', fontSize: 10, marginTop: 10 },
});
