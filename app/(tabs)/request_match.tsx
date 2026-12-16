import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE } from '@/constants/api';


const SPORTS = [
  'Basketball', 'Soccer', 'Baseball', 'Volleyball', 'Tennis',
  'Badminton', 'Football', 'Flag Football', 'Pickleball', 'Table Tennis',
];

// Options for "how much advance notice do you need before your game
// location is locked in" — this drives notice_deadline server-side.
const NOTICE_OPTIONS = [
  { label: '30 min', minutes: 30 },
  { label: '1 hr',   minutes: 60 },
  { label: '2 hr',   minutes: 120 },
  { label: '4 hr',   minutes: 240 },
  { label: '1 day',  minutes: 1440 },
];

type Profile = { uid: string; username: string; name: string };
type Coords = { latitude: number; longitude: number } | null;

export default function RequestMatchScreen() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);

  // Sport
  const [sport, setSport]         = useState('');
  const [sportOpen, setSportOpen] = useState(false);

  // Location + travel
  const [coords, setCoords]         = useState<Coords>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [maxTravel, setMaxTravel]   = useState('');

  // "When do you want to play?"
  const [windowStart, setWindowStart] = useState(() => {
    const d = new Date(); d.setHours(d.getHours() + 2); return d;
  });
  const [windowEnd, setWindowEnd] = useState(() => {
    const d = new Date(); d.setHours(d.getHours() + 4); return d;
  });
  const [showStartDate, setShowStartDate] = useState(false);
  const [showStartTime, setShowStartTime] = useState(false);
  const [showEndDate, setShowEndDate]     = useState(false);
  const [showEndTime, setShowEndTime]     = useState(false);

  // "Is there a time you want to know where your game will be?"
  const [noticeMinutes, setNoticeMinutes] = useState(60);

  // Preferences
  const [isRated, setIsRated] = useState(true);
  const [ratingRestricted, setRatingRestricted] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [maxRating, setMaxRating] = useState('');

  const [submitting, setSubmitting] = useState(false);

  React.useEffect(() => {
    AsyncStorage.getItem('player_profile').then(raw => {
      if (raw) setProfile(JSON.parse(raw));
    });
  }, []);

  const getLocation = async () => {
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location access is required to find a match near you.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    } catch {
      Alert.alert('Error', 'Could not get your location. Please try again.');
    } finally {
      setLocLoading(false);
    }
  };

  const fmtDate = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const fmtTime = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  const handleSubmit = async () => {
    if (!profile)    { Alert.alert('Error', 'No profile found. Please sign up first.'); return; }
    if (!sport)      { Alert.alert('Missing', 'Please select a sport.'); return; }
    if (!coords)     { Alert.alert('Missing', 'Please share your location.'); return; }
    if (!maxTravel)  { Alert.alert('Missing', 'Please enter how far you can travel.'); return; }
    if (windowEnd <= windowStart) {
      Alert.alert('Invalid window', 'End time must be after start time.');
      return;
    }
    if (ratingRestricted && (!minRating || !maxRating)) {
      Alert.alert('Missing', 'Enter a min and max rating, or turn off rating restriction.');
      return;
    }

    setSubmitting(true);
    try {
      const body = {
        uid:                 profile.uid,
        username:            profile.username,
        sport,
        latitude:            coords.latitude,
        longitude:           coords.longitude,
        max_travel_miles:    parseFloat(maxTravel),
        window_start:        windowStart.toISOString(),
        window_end:          windowEnd.toISOString(),
        min_notice_minutes:  noticeMinutes,
        is_rated:            isRated,
        rating_restricted:   ratingRestricted,
        minimum_rating:      ratingRestricted ? parseFloat(minRating) : null,
        maximum_rating:      ratingRestricted ? parseFloat(maxRating) : null,
      };

      const res  = await fetch(`${API_BASE}/api/matchmake`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Server error ${res.status}`);

      if (data.status === 'MATCHED') {
        // Existing game had room — no waiting room needed.
        router.replace({
          pathname: '/match_status',
          params: { initial: JSON.stringify(data) },
        });
      } else if (data.status === 'ALREADY_SEARCHING') {
        Alert.alert(
          'Search already in progress',
          'You already have an active matchmaking search. Taking you back to it.',
        );
        router.replace({
          pathname: '/match_status',
          params: { request_id: String(data.request_id) },
        });
      } else {
        // Pool created/joined — go watch it fill.
        router.replace({
          pathname: '/match_status',
          params: {
            request_id: String(data.request_id),
            initial:    JSON.stringify(data),
          },
        });
      }
    } catch (err: any) {
      Alert.alert('Request failed', err.message ?? 'Unknown error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          {/* Header */}
          <View style={s.header}>
            <Text style={s.eyebrow}>AUTOMATIC MATCHMAKING</Text>
            <Text style={s.title}>Find Me{'\n'}A Game</Text>
            <View style={s.accent} />
            <Text style={s.subhead}>
              Tell us your preferences — we’ll match you with a compatible game
              or start filling one for you.
            </Text>
          </View>

          {/* Sport */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>SPORT</Text>
            <Pressable style={s.dropdown} onPress={() => setSportOpen(o => !o)}>
              <Text style={sport ? s.dropVal : s.dropPlaceholder}>{sport || 'Select a sport…'}</Text>
              <Text style={s.chevron}>{sportOpen ? '▲' : '▼'}</Text>
            </Pressable>
            {sportOpen && (
              <View style={s.dropList}>
                {SPORTS.map(sp => (
                  <Pressable key={sp} style={[s.dropItem, sport === sp && s.dropItemActive]}
                    onPress={() => { setSport(sp); setSportOpen(false); }}>
                    <Text style={[s.dropItemText, sport === sp && s.dropItemTextActive]}>{sp}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Location + travel distance */}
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
                {locLoading ? <ActivityIndicator color="#fff" /> : <Text style={s.locBtnText}>📍  Get My Location</Text>}
              </Pressable>
            )}
          </View>

          <View style={s.field}>
            <Text style={s.fieldLabel}>MAX TRAVEL DISTANCE (miles)</Text>
            <TextInput
              style={s.input} placeholderTextColor="#444"
              placeholder="e.g. 8" keyboardType="decimal-pad"
              value={maxTravel} onChangeText={setMaxTravel}
            />
          </View>

          {/* When do you want to play */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>WHEN DO YOU WANT TO PLAY?</Text>
            <Text style={s.fieldHint}>Give a window — the wider it is, the easier it is to find you a match.</Text>

            <Text style={s.subLabel}>Earliest</Text>
            <View style={s.dateRow}>
              <Pressable style={[s.dateBtn, { flex: 1.4 }]} onPress={() => setShowStartDate(true)}>
                <Text style={s.dateBtnText}>📅  {fmtDate(windowStart)}</Text>
              </Pressable>
              <Pressable style={[s.dateBtn, { flex: 1 }]} onPress={() => setShowStartTime(true)}>
                <Text style={s.dateBtnText}>🕐  {fmtTime(windowStart)}</Text>
              </Pressable>
            </View>

            <Text style={s.subLabel}>Latest</Text>
            <View style={s.dateRow}>
              <Pressable style={[s.dateBtn, { flex: 1.4 }]} onPress={() => setShowEndDate(true)}>
                <Text style={s.dateBtnText}>📅  {fmtDate(windowEnd)}</Text>
              </Pressable>
              <Pressable style={[s.dateBtn, { flex: 1 }]} onPress={() => setShowEndTime(true)}>
                <Text style={s.dateBtnText}>🕐  {fmtTime(windowEnd)}</Text>
              </Pressable>
            </View>
          </View>

          {showStartDate && (
            <DateTimePicker value={windowStart} mode="date" display="default" minimumDate={new Date()}
              onChange={(_, d) => { setShowStartDate(false); if (d) setWindowStart(prev => merge(d, prev)); }} />
          )}
          {showStartTime && (
            <DateTimePicker value={windowStart} mode="time" display="default"
              onChange={(_, d) => { setShowStartTime(false); if (d) setWindowStart(prev => merge(prev, d)); }} />
          )}
          {showEndDate && (
            <DateTimePicker value={windowEnd} mode="date" display="default" minimumDate={new Date()}
              onChange={(_, d) => { setShowEndDate(false); if (d) setWindowEnd(prev => merge(d, prev)); }} />
          )}
          {showEndTime && (
            <DateTimePicker value={windowEnd} mode="time" display="default"
              onChange={(_, d) => { setShowEndTime(false); if (d) setWindowEnd(prev => merge(prev, d)); }} />
          )}

          {/* Notice deadline */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>IS THERE A TIME YOU WANT TO KNOW WHERE YOUR GAME WILL BE?</Text>
            <Text style={s.fieldHint}>
              We’ll keep searching for the best possible match until this deadline — then lock in a venue and tell everyone.
            </Text>
            <View style={s.chipRow}>
              {NOTICE_OPTIONS.map(opt => (
                <Pressable
                  key={opt.minutes}
                  style={[s.chip, noticeMinutes === opt.minutes && s.chipActive]}
                  onPress={() => setNoticeMinutes(opt.minutes)}
                >
                  <Text style={[s.chipText, noticeMinutes === opt.minutes && s.chipTextActive]}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.deadlinePreview}>
              You’ll be notified by {new Date(windowStart.getTime() - noticeMinutes * 60000)
                .toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            </Text>
          </View>

          {/* Preferences */}
          <View style={s.toggleSection}>
            <Text style={s.fieldLabel}>PREFERENCES</Text>
            <ToggleRow label="Rated game" sub="Affects player ratings" value={isRated} onChange={setIsRated} />
            <ToggleRow label="Rating restricted" sub="Only match with players in a rating range"
              value={ratingRestricted} onChange={setRatingRestricted} />
          </View>

          {ratingRestricted && (
            <View style={s.ratingRow}>
              <View style={[s.field, { flex: 1 }]}>
                <Text style={s.fieldLabel}>MIN RATING</Text>
                <TextInput style={s.input} placeholderTextColor="#444" placeholder="e.g. 500"
                  keyboardType="decimal-pad" value={minRating} onChangeText={setMinRating} />
              </View>
              <View style={[s.field, { flex: 1 }]}>
                <Text style={s.fieldLabel}>MAX RATING</Text>
                <TextInput style={s.input} placeholderTextColor="#444" placeholder="e.g. 900"
                  keyboardType="decimal-pad" value={maxRating} onChangeText={setMaxRating} />
              </View>
            </View>
          )}

          {/* Submit */}
          <Pressable
            style={({ pressed }) => [s.submitBtn, pressed && s.pressed, submitting && s.disabled]}
            onPress={handleSubmit} disabled={submitting}
          >
            {submitting ? <ActivityIndicator color="#000" /> : <Text style={s.submitText}>Find My Match →</Text>}
          </Pressable>

          <Pressable onPress={() => router.back()} style={s.back}>
            <Text style={s.backText}>← Back</Text>
          </Pressable>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function merge(datePart: Date, timePart: Date): Date {
  const d = new Date(datePart);
  d.setHours(timePart.getHours(), timePart.getMinutes(), 0, 0);
  return d;
}

function ToggleRow({ label, sub, value, onChange }: {
  label: string; sub: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <View style={s.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleLabel}>{label}</Text>
        <Text style={s.toggleSub}>{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange}
        trackColor={{ false: '#2C2C2E', true: '#1A73E8' }} thumbColor="#FFF" />
    </View>
  );
}

const DARK = '#0D0D0D'; const CARD = '#1C1C1E'; const GREY = '#6B7280';
const BORDER = '#2C2C2E'; const BRAND = '#1A73E8'; const GOLD = '#F4C430';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 22, paddingBottom: 48 },

  header:  { gap: 6, marginBottom: 4 },
  eyebrow: { fontSize: 11, color: GREY, letterSpacing: 3, fontWeight: '700' },
  title:   { fontSize: 40, fontWeight: '900', color: '#FFF', letterSpacing: -1, lineHeight: 44 },
  accent:  { width: 40, height: 4, borderRadius: 2, backgroundColor: GOLD, marginTop: 4 },
  subhead: { fontSize: 13, color: GREY, marginTop: 8, lineHeight: 19 },

  field:      { gap: 8 },
  fieldLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },
  fieldHint:  { fontSize: 12, color: '#555', lineHeight: 17, marginTop: -4 },
  subLabel:   { fontSize: 11, color: '#888', fontWeight: '600', marginTop: 4 },

  input: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, color: '#FFF', fontSize: 15,
  },

  dropdown: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  dropPlaceholder: { color: '#444', fontSize: 15 },
  dropVal:         { color: '#FFF', fontSize: 15, fontWeight: '600' },
  chevron:         { color: GREY, fontSize: 11 },
  dropList: { backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12, overflow: 'hidden' },
  dropItem: { paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: BORDER },
  dropItemActive:     { backgroundColor: BRAND + '22' },
  dropItemText:       { color: '#BBB', fontSize: 15 },
  dropItemTextActive: { color: BRAND, fontWeight: '700' },

  coordsBox: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BRAND + '55', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  coordsText:  { color: '#FFF', fontSize: 13, flex: 1 },
  refreshBtn:  { paddingHorizontal: 10, paddingVertical: 4 },
  refreshText: { color: BRAND, fontSize: 13, fontWeight: '600' },
  locBtn:      { backgroundColor: BRAND, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  locBtnText:  { color: '#FFF', fontWeight: '700', fontSize: 15 },

  dateRow: { flexDirection: 'row', gap: 10 },
  dateBtn: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12,
    paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center',
  },
  dateBtnText: { color: '#FFF', fontSize: 13, fontWeight: '600' },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 9,
  },
  chipActive: { backgroundColor: GOLD + '22', borderColor: GOLD },
  chipText:   { color: '#AAA', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: GOLD, fontWeight: '800' },
  deadlinePreview: { color: GREY, fontSize: 12, marginTop: 6 },

  toggleSection: { gap: 4 },
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: CARD, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: BORDER, marginTop: 8,
  },
  toggleLabel: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  toggleSub:   { color: GREY, fontSize: 12, marginTop: 2 },

  ratingRow: { flexDirection: 'row', gap: 12 },

  submitBtn: { backgroundColor: GOLD, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  submitText: { color: '#000', fontWeight: '900', fontSize: 16 },
  disabled:   { opacity: 0.6 },
  pressed:    { opacity: 0.8, transform: [{ scale: 0.98 }] },
  back:       { alignItems: 'center' },
  backText:   { color: GREY, fontSize: 13 },
});