import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type GameLocation = {
  place_name: string;
  distance_m: number;
  driving_distance_miles?: number | null;
  driving_time_minutes?: number | null;
  distance_source?: 'valhalla' | 'haversine';
  location_id?: number;
  hours?: string[] | null;
  address?: string;
  indoor?: boolean;
  lat: number;
  lng: number;
};

const displayDistance = (loc: GameLocation): number =>
  loc.driving_distance_miles ?? loc.distance_m;

export default function GameResultsScreen() {
  const router = useRouter();
  const { results, sport, radius } = useLocalSearchParams<{
    results: string;
    sport: string;
    radius: string;
  }>();

  const incomingLocations: GameLocation[] = useMemo(() => {
    try { return JSON.parse(results ?? '[]'); }
    catch { return []; }
  }, [results]);

  const [locations, setLocations]       = useState<GameLocation[]>([]);
  const [cachedSport, setCachedSport]   = useState(sport ?? '');
  const [cachedRadius, setCachedRadius] = useState(radius ?? '');

  // If we have fresh results from a search, save them
  useEffect(() => {
    if (incomingLocations.length > 0) {
      setLocations(incomingLocations);
      setCachedSport(sport ?? '');
      setCachedRadius(radius ?? '');
      AsyncStorage.setItem('last_game_search', JSON.stringify({
        locations: incomingLocations,
        sport,
        radius,
      }));
    }
  }, [results]);

  // On focus, restore last search if no fresh results came in
  useFocusEffect(
    useCallback(() => {
      if (incomingLocations.length === 0) {
        AsyncStorage.getItem('last_game_search').then(raw => {
          if (raw) {
            const cached = JSON.parse(raw);
            setLocations(cached.locations ?? []);
            setCachedSport(cached.sport ?? '');
            setCachedRadius(cached.radius ?? '');
          }
        });
      }
    }, [])
  );

  // ── Clear cache and go back to search ────────────────────────────────────
  const handleBackHome = () => {
    router.replace('/');
  };
  const handleNewSearch = async () => {
    await AsyncStorage.removeItem('last_game_search');
    router.replace('/find_games');
  };

  const handleSelect = useCallback((loc: GameLocation) => {
    const miles = displayDistance(loc);
    const distanceLabel = loc.driving_distance_miles != null
      ? `${miles.toFixed(2)} miles away by road`
      : `${miles.toFixed(2)} miles away (straight-line estimate)`;
 
    Alert.alert(
      loc.place_name,
      `${
        loc.hours ? loc.hours.join('\n') : 'Hours not available'
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Select This Venue',
          onPress: async () => {
            
            await AsyncStorage.setItem('selected_venue', JSON.stringify({
              place_name:  loc.place_name,
              location_id: loc.location_id,
              lat:         loc.lat,
              lng:         loc.lng,
              hours:       loc.hours ?? [],
            }));
            router.push('/create_game');
          },
        },
      ],
    );
  }, []);

  const distanceColor = (miles: number) => {
    if (miles <= 2) return '#34A853';
    if (miles <= 6) return '#FBBC04';
    return '#EA4335';
  };

  const hoursToday = (hours?: string[] | null): string => {
    if (!hours?.length) return 'Hours unavailable';
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const today = days[new Date().getDay()];
    const todayEntry = hours.find(h => h.startsWith(today));
    return todayEntry ?? hours[0];
  };

  return (
   
    <SafeAreaView style={s.safe}>

      {/* Header */}
      <View style={s.headerBar}>
        {/* Back to search form */}
        <Pressable onPress={handleBackHome} style={s.backBtn}>
          <Text style={s.backBtnText}>←</Text>
        </Pressable>

        <View style={s.headerText}>
          <Text style={s.headerSport}>{cachedSport}</Text>
          <Text style={s.headerSub}>within {cachedRadius} mi</Text>
        </View>

        {/* Count + new search */}
        <View style={s.headerRight}>
          <View style={s.countBadge}>
            <Text style={s.countBadgeText}>{locations.length}</Text>
          </View>
          <Pressable onPress={handleNewSearch} style={s.newSearchBtn}>
            <Text style={s.newSearchText}>New Search</Text>
          </Pressable>
          {locations.length > 0 && (
            <Pressable onPress={() => router.push('/venue_map')} style={s.newSearchBtn}>
              <Text style={s.newSearchText}>🗺 Map</Text>
            </Pressable>
          )}
        </View>
      </View>

      {locations.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyIcon}>🔍</Text>
          <Text style={s.emptyTitle}>No venues found</Text>
          <Text style={s.emptySubtitle}>Try expanding your radius or changing the sport.</Text>
          <Pressable style={s.retryBtn} onPress={handleNewSearch}>
            <Text style={s.retryBtnText}>New Search</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.list}>
          {locations.map((loc, i) => {
            const miles = displayDistance(loc);
            const dc = distanceColor(miles);
            return (
              <Pressable
                key={`${loc.place_name}-${i}`}
                style={({ pressed }) => [s.card, pressed && s.cardPressed]}
                onPress={() => handleSelect(loc)}
              >
                <View style={[s.indexBubble, { borderColor: dc }]}>
                  <Text style={[s.indexText, { color: dc }]}>{i + 1}</Text>
                </View>

                <View style={s.cardBody}>
                  <Text style={s.placeName} numberOfLines={1}>{loc.place_name}</Text>
                  <Text style={s.hoursText} numberOfLines={1}>
                    🕐  {hoursToday(loc.hours)}
                  </Text>
                </View>

                <View style={s.distanceCol}>
                  <Text style={[s.distanceMi, { color: dc }]}>
                    {miles.toFixed(1)} 
                  </Text>
                  <Text style={s.distanceUnit}>mi</Text>
                </View>
              </Pressable>
            );
          })}

          <Pressable style={s.newSearchBtnFull} onPress={handleNewSearch}>
            <Text style={s.newSearchBtnFullText}>← New Search</Text>
          </Pressable>

          <Text style={s.listFooter}>Tap a venue for hours & to select it</Text>
        </ScrollView>
      )}
    </SafeAreaView>

  );
}

const DARK = '#0D0D0D'; const CARD = '#1C1C1E'; const GREY = '#6B7280';
const BORDER = '#2C2C2E'; const BRAND = '#1A73E8';

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DARK },

  headerBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: BORDER, gap: 12,
  },
  backBtn:     { padding: 4 },
  backBtnText: { color: '#FFF', fontSize: 22 },
  headerText:  { flex: 1 },
  headerSport: { color: '#FFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  headerSub:   { color: GREY, fontSize: 12 },

  headerRight:   { alignItems: 'flex-end', gap: 4 },
  countBadge: {
    backgroundColor: BRAND, borderRadius: 20, minWidth: 32, height: 32,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  countBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  newSearchBtn:   { paddingHorizontal: 4 },
  newSearchText:  { color: BRAND, fontSize: 11, fontWeight: '600' },

  list: { padding: 16, gap: 10, paddingBottom: 40 },

  card: {
    backgroundColor: CARD, borderRadius: 14,
    borderWidth: 1, borderColor: BORDER,
    flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12,
  },
  cardPressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },

  indexBubble: {
    width: 36, height: 36, borderRadius: 18,
    borderWidth: 2, alignItems: 'center', justifyContent: 'center',
  },
  indexText:    { fontWeight: '900', fontSize: 15 },
  cardBody:     { flex: 1, gap: 4 },
  placeName:    { color: '#FFF', fontSize: 15, fontWeight: '700' },
  hoursText:    { color: GREY, fontSize: 12 },
  distanceCol:  { alignItems: 'flex-end' },
  distanceMi:   { fontSize: 22, fontWeight: '900' },
  distanceUnit: { color: GREY, fontSize: 11, fontWeight: '600', marginTop: -2 },

  newSearchBtnFull: {
    backgroundColor: '#1C1C1E', borderRadius: 12, borderWidth: 1, borderColor: BRAND,
    paddingVertical: 14, alignItems: 'center', marginTop: 8,
  },
  newSearchBtnFullText: { color: BRAND, fontWeight: '700', fontSize: 15 },

  listFooter: { color: GREY, fontSize: 12, textAlign: 'center', marginTop: 8 },

  empty: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 40, gap: 12,
  },
  emptyIcon:     { fontSize: 48 },
  emptyTitle:    { color: '#FFF', fontSize: 22, fontWeight: '800' },
  emptySubtitle: { color: GREY, fontSize: 14, textAlign: 'center' },
  retryBtn: {
    marginTop: 8, backgroundColor: BRAND, borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 24,
  },
  retryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
});