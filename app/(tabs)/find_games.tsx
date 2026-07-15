import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

// ─── replace with your actual backend URL ───────────────────────────────────
const BACKEND_URL = 'http://BAckendIPhere:5000/api/find-game';
// ────────────────────────────────────────────────────────────────────────────

const SPORTS = [
  'Basketball', 'Soccer', 'Baseball', 'Volleyball',
  'Tennis', 'Badminton', 'Football', 'Flag Football',
  'Pickleball', 'Table Tennis',
];

type LocationCoords = { latitude: number; longitude: number } | null;

export default function FindGameScreen() {
  const router = useRouter();

  const [sport, setSport]               = useState('');
  const [sportOpen, setSportOpen]       = useState(false);
  const [radius, setRadius]             = useState('');
  const [coords, setCoords]             = useState<LocationCoords>(null);
  const [locLoading, setLocLoading]     = useState(false);
  const [searching, setSearching]       = useState(false);

  // ── Get device location ──────────────────────────────────────────────────
  const getLocation = useCallback(async () => {
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Denied',
          'Location access is required to find games near you.',
        );
        return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
    } catch {
      Alert.alert('Error', 'Could not retrieve your location. Please try again.');
    } finally {
      setLocLoading(false);
    }
  }, []);

  // ── Send to backend ──────────────────────────────────────────────────────
  const handleSearch = useCallback(async () => {
    if (!sport)    { Alert.alert('Missing info', 'Please select a sport.');  return; }
    if (!radius)   { Alert.alert('Missing info', 'Please enter a radius.');  return; }
    if (!coords)   { Alert.alert('Missing info', 'Please get your location first.'); return; }

    const radiusNum = parseFloat(radius);
    if (isNaN(radiusNum) || radiusNum <= 0) {
      Alert.alert('Invalid radius', 'Enter a positive number (miles).');
      return;
    }

    setSearching(true);
    try {
      console.log("Sending request...");
      console.log({
        sport,
        radius: radiusNum,
        latitude: coords?.latitude,
        longitude: coords?.longitude,
      });
      const res = await fetch(BACKEND_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sport,
          radius: radiusNum,
          latitude:  coords.latitude,
          longitude: coords.longitude,
        }),
      });

      const text = await res.text();
      console.log(text);

      if (!res.ok) {
        throw new Error(text);
      }

      const data = JSON.parse(text);
      

      // Navigate to results screen, passing data as route params
      router.push({
        pathname: '/game_results',
        params: {
          results:  JSON.stringify(data.locations ?? data),
          sport,
          radius,
        },
      });
    } catch (err: any) {
      Alert.alert('Search failed', err.message ?? 'Unknown error');
    } finally {
      setSearching(false);
    }
  }, [sport, radius, coords, router]);

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={s.header}>
            <Text style={s.label}>FIND</Text>
            <Text style={s.title}>A Game</Text>
            <View style={s.accent} />
          </View>

          {/* Sport dropdown */}
          <View style={s.section}>
            <Text style={s.fieldLabel}>SPORT</Text>
            <Pressable style={s.dropdown} onPress={() => setSportOpen(o => !o)}>
              <Text style={sport ? s.dropdownValue : s.dropdownPlaceholder}>
                {sport || 'Select a sport…'}
              </Text>
              <Text style={s.chevron}>{sportOpen ? '▲' : '▼'}</Text>
            </Pressable>

            {sportOpen && (
              <View style={s.dropdownList}>
                {SPORTS.map(sp => (
                  <Pressable
                    key={sp}
                    style={[s.dropdownItem, sport === sp && s.dropdownItemActive]}
                    onPress={() => { setSport(sp); setSportOpen(false); }}
                  >
                    <Text style={[s.dropdownItemText, sport === sp && s.dropdownItemTextActive]}>
                      {sp}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Radius input */}
          <View style={s.section}>
            <Text style={s.fieldLabel}>SEARCH RADIUS (miles)</Text>
            <TextInput
              style={s.input}
              placeholder="e.g. 10"
              placeholderTextColor="#555"
              keyboardType="decimal-pad"
              value={radius}
              onChangeText={setRadius}
            />
          </View>

          {/* Location */}
          <View style={s.section}>
            <Text style={s.fieldLabel}>YOUR LOCATION</Text>
            {coords ? (
              <View style={s.coordsBox}>
                <Text style={s.coordsText}>
                  📍  {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                </Text>
                <Pressable onPress={getLocation} style={s.refreshBtn}>
                  <Text style={s.refreshBtnText}>Refresh</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable style={s.locBtn} onPress={getLocation} disabled={locLoading}>
                {locLoading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={s.locBtnText}>📍  Get My Location</Text>
                }
              </Pressable>
            )}
          </View>

          {/* Search */}
          <Pressable
            style={({ pressed }) => [s.searchBtn, pressed && s.pressed, searching && s.btnDisabled]}
            onPress={handleSearch}
            disabled={searching}
          >
            {searching
              ? <ActivityIndicator color="#000" />
              : <Text style={s.searchBtnText}>Search →</Text>
            }
          </Pressable>

          <Pressable onPress={() => router.replace('/home')} style={s.back}>
            <Text style={s.backText}>← Back</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const BRAND = '#1A73E8';
const GOLD  = '#F4C430';
const DARK  = '#0D0D0D';
const CARD  = '#1C1C1E';
const GREY  = '#6B7280';
const BORDER= '#2C2C2E';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 28 },

  header: { gap: 6, marginBottom: 4 },
  label:  { fontSize: 11, color: GREY, letterSpacing: 3, fontWeight: '700' },
  title:  { fontSize: 44, fontWeight: '900', color: '#FFF', letterSpacing: -1 },
  accent: { width: 40, height: 4, borderRadius: 2, backgroundColor: GOLD },

  section:   { gap: 8 },
  fieldLabel:{ fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },

  dropdown: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  dropdownPlaceholder: { color: '#555', fontSize: 15 },
  dropdownValue:       { color: '#FFF', fontSize: 15, fontWeight: '600' },
  chevron:             { color: GREY, fontSize: 12 },

  dropdownList: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  dropdownItem: {
    paddingHorizontal: 16, paddingVertical: 13,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  dropdownItemActive: { backgroundColor: BRAND + '22' },
  dropdownItemText:   { color: '#BBB', fontSize: 15 },
  dropdownItemTextActive: { color: BRAND, fontWeight: '700' },

  input: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    color: '#FFF', fontSize: 15,
  },

  locBtn: {
    backgroundColor: BRAND,
    borderRadius: 12,
    paddingVertical: 14, alignItems: 'center',
  },
  locBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },

  coordsBox: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BRAND + '55',
    borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  coordsText:    { color: '#FFF', fontSize: 13, flex: 1 },
  refreshBtn:    { paddingHorizontal: 10, paddingVertical: 4 },
  refreshBtnText:{ color: BRAND, fontSize: 13, fontWeight: '600' },

  searchBtn: {
    backgroundColor: GOLD,
    borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginTop: 8,
  },
  searchBtnText: { color: '#000', fontWeight: '900', fontSize: 16, letterSpacing: 0.5 },
  btnDisabled:   { opacity: 0.6 },
  pressed:       { opacity: 0.8, transform: [{ scale: 0.98 }] },

  back:     { alignItems: 'center', marginTop: 4 },
  backText: { color: GREY, fontSize: 13 },
});