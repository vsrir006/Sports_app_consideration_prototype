import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE } from '@/constants/api';


const SPORTS = [
  'Basketball','Soccer','Baseball','Volleyball','Tennis',
  'Badminton','Football','Flag Football','Pickleball','Table Tennis',
];

type Coords = { latitude: number; longitude: number } | null;

export default function JoinGameScreen() {
  const router = useRouter();

  const [radius, setRadius]         = useState('');
  const [sport, setSport]           = useState('');
  const [sportOpen, setSportOpen]   = useState(false);
  const [coords, setCoords]         = useState<Coords>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [searching, setSearching]   = useState(false);

  const getLocation = async () => {
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location access is required.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    } catch {
      Alert.alert('Error', 'Could not get location. Please try again.');
    } finally {
      setLocLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!coords)  { Alert.alert('Missing', 'Please get your location first.'); return; }
    if (!radius)  { Alert.alert('Missing', 'Please enter a search radius.');   return; }

    const radiusNum = parseFloat(radius);
    if (isNaN(radiusNum) || radiusNum <= 0) {
      Alert.alert('Invalid', 'Enter a positive number for miles.');
      return;
    }

    setSearching(true);
    try {
      const params = new URLSearchParams({
        latitude:  String(coords.latitude),
        longitude: String(coords.longitude),
        radius:    String(radiusNum),
        ...(sport ? { sport } : {}),
      });

      const res  = await fetch(`${API_BASE}/api/games/nearby?${params}`);
      const text = await res.text();
      if (!res.ok) throw new Error(text);
      const data = JSON.parse(text);

      router.push({
        pathname: '/find_game_results',
        params: {
          games:  JSON.stringify(data.games ?? []),
          radius: String(radiusNum),
          sport,
          lat:    String(coords.latitude),
          lng:    String(coords.longitude),
        },
      });
    } catch (err: any) {
      Alert.alert('Search failed', err.message ?? 'Unknown error');
    } finally {
      setSearching(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          <View style={s.header}>
            <Text style={s.eyebrow}>FIND A GAME</Text>
            <Text style={s.title}>Join Game</Text>
            <View style={s.accent} />
          </View>

          {/* Sport filter (optional) */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>SPORT (optional filter)</Text>
            <Pressable style={s.dropdown} onPress={() => setSportOpen(o => !o)}>
              <Text style={sport ? s.dropVal : s.dropPlaceholder}>
                {sport || 'Any sport'}
              </Text>
              <Text style={s.chevron}>{sportOpen ? '▲' : '▼'}</Text>
            </Pressable>
            {sportOpen && (
              <View style={s.dropList}>
                <Pressable style={s.dropItem} onPress={() => { setSport(''); setSportOpen(false); }}>
                  <Text style={s.dropItemText}>Any sport</Text>
                </Pressable>
                {SPORTS.map(sp => (
                  <Pressable key={sp} style={[s.dropItem, sport === sp && s.dropItemActive]}
                    onPress={() => { setSport(sp); setSportOpen(false); }}>
                    <Text style={[s.dropItemText, sport === sp && s.dropItemTextActive]}>{sp}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Radius */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>SEARCH RADIUS (miles)</Text>
            <TextInput
              style={s.input} placeholderTextColor="#444"
              placeholder="e.g. 5" keyboardType="decimal-pad"
              value={radius} onChangeText={setRadius}
            />
          </View>

          {/* Location */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>YOUR LOCATION</Text>
            {coords ? (
              <View style={s.coordsBox}>
                <Text style={s.coordsText}>
                  📍  {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                </Text>
                <Pressable onPress={getLocation} style={s.refreshBtn}>
                  <Text style={s.refreshText}>Refresh</Text>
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

          <Pressable
            style={({ pressed }) => [s.searchBtn, pressed && s.pressed, searching && s.disabled]}
            onPress={handleSearch} disabled={searching}
          >
            {searching
              ? <ActivityIndicator color="#000" />
              : <Text style={s.searchBtnText}>Find Games →</Text>
            }
          </Pressable>

          <Pressable onPress={() => router.back()} style={s.back}>
            <Text style={s.backText}>← Back</Text>
          </Pressable>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const DARK = '#0D0D0D'; const CARD = '#1C1C1E'; const GREY = '#6B7280';
const BORDER = '#2C2C2E'; const BRAND = '#1A73E8'; const GOLD = '#F4C430';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 20, paddingBottom: 48 },

  header:  { gap: 6, marginBottom: 4 },
  eyebrow: { fontSize: 11, color: GREY, letterSpacing: 3, fontWeight: '700' },
  title:   { fontSize: 44, fontWeight: '900', color: '#FFF', letterSpacing: -1 },
  accent:  { width: 40, height: 4, borderRadius: 2, backgroundColor: GOLD },

  field:      { gap: 8 },
  fieldLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },

  input: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, color: '#FFF', fontSize: 15,
  },

  dropdown: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  dropPlaceholder:    { color: '#444', fontSize: 15 },
  dropVal:            { color: '#FFF', fontSize: 15, fontWeight: '600' },
  chevron:            { color: GREY, fontSize: 11 },
  dropList: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, overflow: 'hidden',
  },
  dropItem:           { paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: BORDER },
  dropItemActive:     { backgroundColor: BRAND + '22' },
  dropItemText:       { color: '#BBB', fontSize: 15 },
  dropItemTextActive: { color: BRAND, fontWeight: '700' },

  locBtn:      { backgroundColor: BRAND, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  locBtnText:  { color: '#FFF', fontWeight: '700', fontSize: 15 },
  coordsBox: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BRAND + '55', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  coordsText:  { color: '#FFF', fontSize: 13, flex: 1 },
  refreshBtn:  { paddingHorizontal: 10, paddingVertical: 4 },
  refreshText: { color: BRAND, fontSize: 13, fontWeight: '600' },

  searchBtn:     { backgroundColor: GOLD, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  searchBtnText: { color: '#000', fontWeight: '900', fontSize: 16 },
  disabled:      { opacity: 0.6 },
  pressed:       { opacity: 0.8, transform: [{ scale: 0.98 }] },
  back:          { alignItems: 'center' },
  backText:      { color: GREY, fontSize: 13 },
});