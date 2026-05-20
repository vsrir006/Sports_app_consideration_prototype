import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import {
    Alert,
    Pressable,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

// Shape returned by your Python backend (matches your Location class)
type GameLocation = {
  place_name: string;
  distance_m: number;   // already in miles in your script
  hours?: string[];
  lat: number;
  lng: number;
};

export default function GameResultsScreen() {
  const router = useRouter();
  const { results, sport, radius } = useLocalSearchParams<{
    results: string;
    sport: string;
    radius: string;
  }>();

  const locations: GameLocation[] = useMemo(() => {
    try { return JSON.parse(results ?? '[]'); }
    catch { return []; }
  }, [results]);

  const handleSelect = useCallback((loc: GameLocation) => {
    Alert.alert(
      loc.place_name,
      `${loc.distance_m.toFixed(2)} miles away\n\n${
        loc.hours ? loc.hours.join('\n') : 'Hours not available'
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Select This Venue',
          onPress: () => {
            // TODO: wire this into your game-creation flow
            Alert.alert('Venue selected!', loc.place_name);
          },
        },
      ],
    );
  }, []);

  // ── Helpers ──────────────────────────────────────────────────────────────
  const distanceColor = (miles: number) => {
    if (miles <= 2)  return '#34A853';  // green  – very close
    if (miles <= 6)  return '#FBBC04';  // yellow – moderate
    return '#EA4335';                   // red    – far
  };

  const hoursToday = (hours?: string[]): string => {
    if (!hours?.length) return 'Hours unavailable';
    const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const today = days[new Date().getDay()];
    const todayEntry = hours.find(h => h.startsWith(today));
    return todayEntry ?? hours[0];
  };

  return (
    <SafeAreaView style={s.safe}>
      {/* Header */}
      <View style={s.headerBar}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>←</Text>
        </Pressable>
        <View style={s.headerText}>
          <Text style={s.headerSport}>{sport}</Text>
          <Text style={s.headerSub}>within {radius} mi</Text>
        </View>
        <View style={s.countBadge}>
          <Text style={s.countBadgeText}>{locations.length}</Text>
        </View>
      </View>

      {locations.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyIcon}>🔍</Text>
          <Text style={s.emptyTitle}>No venues found</Text>
          <Text style={s.emptySubtitle}>Try expanding your radius or changing the sport.</Text>
          <Pressable style={s.retryBtn} onPress={() => router.back()}>
            <Text style={s.retryBtnText}>Adjust Search</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.list}>
          {locations.map((loc, i) => {
            const dc = distanceColor(loc.distance_m);
            return (
              <Pressable
                key={`${loc.place_name}-${i}`}
                style={({ pressed }) => [s.card, pressed && s.cardPressed]}
                onPress={() => handleSelect(loc)}
              >
                {/* index number */}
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
                    {loc.distance_m.toFixed(1)}
                  </Text>
                  <Text style={s.distanceUnit}>mi</Text>
                </View>
              </Pressable>
            );
          })}

          <Text style={s.listFooter}>
            Tap a venue for hours & to select it
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const DARK   = '#0D0D0D';
const CARD   = '#1C1C1E';
const GREY   = '#6B7280';
const BORDER = '#2C2C2E';
const BRAND  = '#1A73E8';

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DARK },

  /* header bar */
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
    gap: 12,
  },
  backBtn:      { padding: 4 },
  backBtnText:  { color: '#FFF', fontSize: 22 },
  headerText:   { flex: 1 },
  headerSport:  { color: '#FFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  headerSub:    { color: GREY, fontSize: 12 },
  countBadge: {
    backgroundColor: BRAND,
    borderRadius: 20, minWidth: 32, height: 32,
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 8,
  },
  countBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 14 },

  /* list */
  list: { padding: 16, gap: 10, paddingBottom: 40 },

  card: {
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1, borderColor: BORDER,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  cardPressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },

  indexBubble: {
    width: 36, height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  indexText: { fontWeight: '900', fontSize: 15 },

  cardBody:  { flex: 1, gap: 4 },
  placeName: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  hoursText: { color: GREY, fontSize: 12 },

  distanceCol:  { alignItems: 'flex-end' },
  distanceMi:   { fontSize: 22, fontWeight: '900' },
  distanceUnit: { color: GREY, fontSize: 11, fontWeight: '600', marginTop: -2 },

  listFooter: {
    color: GREY, fontSize: 12, textAlign: 'center', marginTop: 8,
  },

  /* empty state */
  empty: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 40, gap: 12,
  },
  emptyIcon:     { fontSize: 48 },
  emptyTitle:    { color: '#FFF', fontSize: 22, fontWeight: '800' },
  emptySubtitle: { color: GREY, fontSize: 14, textAlign: 'center' },
  retryBtn: {
    marginTop: 8,
    backgroundColor: BRAND,
    borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 24,
  },
  retryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
});