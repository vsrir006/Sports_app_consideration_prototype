import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';

const BACKEND_URL = 'http://192.168.31.204:5000';

const SPORTS = [
  'Basketball','Soccer','Baseball','Volleyball','Tennis',
  'Badminton','Football','Flag Football','Pickleball','Table Tennis',
];

type Profile = {
  uid: string; username: string; name: string;
  rating?: number; sports: any[];
};

type SelectedLocation = {
  place_name: string; location_id: number;
  lat: number; lng: number;
  hours?: string[];
};

export default function CreateGameScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ selected_location?: string }>();

  const [profile, setProfile]       = useState<Profile | null>(null);
  const [location, setLocation]     = useState<SelectedLocation | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form fields
  const [gameName, setGameName]         = useState('');
  const [sport, setSport]               = useState('');
  const [sportOpen, setSportOpen]       = useState(false);
  const [maxPlayers, setMaxPlayers]     = useState('');
  const [isPrivate, setIsPrivate]       = useState(false);
  const [isRated, setIsRated]           = useState(true);
  const [ratingRestricted, setRatingRestricted] = useState(false);
  const [minRating, setMinRating]       = useState('');
  const [maxRating, setMaxRating]       = useState('');
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [scheduledTime, setScheduledTime] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Load profile + selected location from params
  useEffect(() => {
    AsyncStorage.getItem('player_profile').then(raw => {
      if (raw) setProfile(JSON.parse(raw));
    });

    if (params.selected_location) {
      try {
        setLocation(JSON.parse(params.selected_location));
      } catch {}
    } else {
      // Check if there's a cached selection
      AsyncStorage.getItem('selected_venue').then(raw => {
        if (raw) setLocation(JSON.parse(raw));
      });
    }
  }, []);

  // Check if selected time is within location hours
  const isTimeAllowed = (): boolean => {
    if (!location?.hours?.length) return true; // no hours data — allow all
    const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const day  = days[scheduledTime.getDay()];
    const entry = location.hours.find(h => h.startsWith(day));
    if (!entry) return true;
    if (entry.includes('Closed')) return false;
    // e.g. "Monday: 6:00 AM – 10:00 PM"
    const match = entry.match(/(\d+:\d+\s?[AP]M)\s*[–-]\s*(\d+:\d+\s?[AP]M)/i);
    if (!match) return true;
    const toMin = (t: string) => {
      const [time, meridiem] = t.trim().split(/\s+/);
      let [h, m] = time.split(':').map(Number);
      if (meridiem?.toUpperCase() === 'PM' && h !== 12) h += 12;
      if (meridiem?.toUpperCase() === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    };
    const openMin  = toMin(match[1]);
    const closeMin = toMin(match[2]);
    const nowMin   = scheduledTime.getHours() * 60 + scheduledTime.getMinutes();
    return nowMin >= openMin && nowMin <= closeMin;
  };

  const formatDateTime = (d: Date) =>
    d.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' }) +
    ' at ' +
    d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });

  const handleSubmit = async () => {
    if (!profile)      { Alert.alert('Error', 'No profile found.');           return; }
    if (!location)     { Alert.alert('Error', 'Please select a venue first.'); return; }
    if (!gameName.trim()){ Alert.alert('Missing', 'Please enter a game name.'); return; }
    if (!sport)        { Alert.alert('Missing', 'Please select a sport.');     return; }
    if (!maxPlayers)   { Alert.alert('Missing', 'Please enter max players.');  return; }

    if (!isTimeAllowed()) {
      Alert.alert(
        'Outside hours',
        `${location.place_name} may be closed at that time. Check hours and adjust.`,
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Continue anyway', onPress: submit }]
      );
      return;
    }
    submit();
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      const body = {
        game_name:              gameName.trim(),
        host_uid:               profile!.uid,
        host_username:          profile!.username,
        host_rating:            profile!.rating ?? 700,
        game_sport:             sport,
        location_id:            location!.location_id,
        location_lat:           location!.lat,
        location_lng:           location!.lng,
        scheduled_time:         scheduledTime.toISOString(),
        max_players:            parseInt(maxPlayers),
        is_private:             isPrivate,
        is_rated:               isRated,
        rated_unrated:          isRated,
        rating_restricted:      ratingRestricted,
        minimum_rating:         ratingRestricted && minRating ? parseFloat(minRating) : null,
        maximum_rating:         ratingRestricted && maxRating ? parseFloat(maxRating) : null,
        join_requires_approval: requiresApproval,
        is_matchmade:           false,
      };

      const res = await fetch(`${BACKEND_URL}/api/games`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? `Server error ${res.status}`);
      }

      await AsyncStorage.removeItem('selected_venue');
      Alert.alert('Game created! 🎉', gameName.trim(), [
        { text: 'OK', onPress: () => router.replace('/home') }
      ]);
    } catch (err: any) {
      Alert.alert('Failed', err.message ?? 'Unknown error');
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
            <Text style={s.eyebrow}>ORGANIZE</Text>
            <Text style={s.title}>Create Game</Text>
            <View style={s.accent} />
          </View>

          {/* Host info (read-only) */}
          {profile && (
            <View style={s.hostCard}>
              <Text style={s.hostLabel}>HOSTING AS</Text>
              <Text style={s.hostName}>{profile.username}</Text>
              <Text style={s.hostRating}>Rating: {profile.rating ?? 700}</Text>
            </View>
          )}

          {/* Venue */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>VENUE</Text>
            {location ? (
              <View style={s.venueCard}>
                <View style={{ flex: 1 }}>
                  <Text style={s.venueName}>{location.place_name}</Text>
                  <Text style={s.venueCoords}>
                    {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                  </Text>
                </View>
                <Pressable onPress={() => router.push('/find_games')} style={s.changeBtn}>
                  <Text style={s.changeBtnText}>Change</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable style={s.pickVenueBtn} onPress={() => router.push('/find_games')}>
                <Text style={s.pickVenueBtnText}>📍  Pick a Venue from Search</Text>
              </Pressable>
            )}
          </View>

          {/* Game name */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>GAME NAME</Text>
            <TextInput
              style={s.input} placeholderTextColor="#444"
              placeholder="e.g. Sunday 3v3 Pickup"
              value={gameName} onChangeText={setGameName}
            />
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

          {/* Max players */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>MAX PLAYERS</Text>
            <TextInput
              style={s.input} placeholderTextColor="#444"
              placeholder="e.g. 10" keyboardType="number-pad"
              value={maxPlayers} onChangeText={setMaxPlayers}
            />
          </View>

          {/* Date & Time */}
          <View style={s.field}>
            <Text style={s.fieldLabel}>DATE & TIME</Text>
            <View style={s.dateRow}>
              <Pressable style={[s.dateBtn, { flex: 1.4 }]} onPress={() => setShowDatePicker(true)}>
                <Text style={s.dateBtnText}>
                  📅  {scheduledTime.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' })}
                </Text>
              </Pressable>
              <Pressable style={[s.dateBtn, { flex: 1 }]} onPress={() => setShowTimePicker(true)}>
                <Text style={s.dateBtnText}>
                  🕐  {scheduledTime.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })}
                </Text>
              </Pressable>
            </View>

            {/* Hours warning */}
            {location?.hours && !isTimeAllowed() && (
              <View style={s.warningBox}>
                <Text style={s.warningText}>⚠️  This time may be outside venue hours</Text>
              </View>
            )}
            {location?.hours && isTimeAllowed() && (
              <Text style={s.hoursOk}>✓ Within venue hours</Text>
            )}
          </View>

          {showDatePicker && (
            <DateTimePicker
              value={scheduledTime} mode="date" display="default"
              minimumDate={new Date()}
              onChange={(_, d) => { setShowDatePicker(false); if (d) setScheduledTime(d); }}
            />
          )}
          {showTimePicker && (
            <DateTimePicker
              value={scheduledTime} mode="time" display="default"
              onChange={(_, d) => { setShowTimePicker(false); if (d) setScheduledTime(d); }}
            />
          )}

          {/* Toggles */}
          <View style={s.toggleSection}>
            <Text style={s.fieldLabel}>GAME SETTINGS</Text>

            <ToggleRow label="Private game"       sub="Hidden from public search"    value={isPrivate}       onChange={setIsPrivate} />
            <ToggleRow label="Rated game"         sub="Affects player ratings"        value={isRated}         onChange={setIsRated} />
            <ToggleRow label="Requires approval"  sub="You approve each join request" value={requiresApproval} onChange={setRequiresApproval} />
            <ToggleRow label="Rating restricted"  sub="Limit by rating range"         value={ratingRestricted} onChange={setRatingRestricted} />
          </View>

          {/* Rating range */}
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
            {submitting
              ? <ActivityIndicator color="#000" />
              : <Text style={s.submitText}>Create Game →</Text>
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

function ToggleRow({ label, sub, value, onChange }: {
  label: string; sub: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <View style={s.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleLabel}>{label}</Text>
        <Text style={s.toggleSub}>{sub}</Text>
      </View>
      <Switch
        value={value} onValueChange={onChange}
        trackColor={{ false: '#2C2C2E', true: '#1A73E8' }}
        thumbColor="#FFF"
      />
    </View>
  );
}

const DARK = '#0D0D0D'; const CARD = '#1C1C1E'; const GREY = '#6B7280';
const BORDER = '#2C2C2E'; const BRAND = '#1A73E8'; const GREEN = '#34A853';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 20, paddingBottom: 48 },

  header:  { gap: 6, marginBottom: 4 },
  eyebrow: { fontSize: 11, color: GREY, letterSpacing: 3, fontWeight: '700' },
  title:   { fontSize: 44, fontWeight: '900', color: '#FFF', letterSpacing: -1 },
  accent:  { width: 40, height: 4, borderRadius: 2, backgroundColor: GREEN },

  hostCard: {
    backgroundColor: CARD, borderRadius: 12, borderWidth: 1,
    borderColor: BRAND + '44', padding: 14, gap: 2,
  },
  hostLabel:  { fontSize: 9, color: GREY, letterSpacing: 2, fontWeight: '700' },
  hostName:   { fontSize: 18, color: '#FFF', fontWeight: '800' },
  hostRating: { fontSize: 12, color: GREY },

  field:      { gap: 8 },
  fieldLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },

  input: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14,
    color: '#FFF', fontSize: 15,
  },

  venueCard: {
    backgroundColor: CARD, borderWidth: 1, borderColor: GREEN + '55',
    borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  venueName:   { color: '#FFF', fontSize: 15, fontWeight: '700' },
  venueCoords: { color: GREY, fontSize: 12, marginTop: 2 },
  changeBtn:   { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: BRAND + '22', borderRadius: 8 },
  changeBtnText: { color: BRAND, fontSize: 13, fontWeight: '600' },

  pickVenueBtn: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, paddingVertical: 16, alignItems: 'center', borderStyle: 'dashed',
  },
  pickVenueBtnText: { color: GREY, fontSize: 15 },

  dropdown: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  dropPlaceholder: { color: '#444', fontSize: 15 },
  dropVal:         { color: '#FFF', fontSize: 15, fontWeight: '600' },
  chevron:         { color: GREY, fontSize: 11 },
  dropList: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, overflow: 'hidden',
  },
  dropItem:         { paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: BORDER },
  dropItemActive:   { backgroundColor: BRAND + '22' },
  dropItemText:     { color: '#BBB', fontSize: 15 },
  dropItemTextActive: { color: BRAND, fontWeight: '700' },

  dateRow: { flexDirection: 'row', gap: 10 },
  dateBtn: {
    backgroundColor: CARD, borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center',
  },
  dateBtnText: { color: '#FFF', fontSize: 13, fontWeight: '600' },

  warningBox: {
    backgroundColor: '#FBBC0422', borderRadius: 8, borderWidth: 1,
    borderColor: '#FBBC04', padding: 10, marginTop: 4,
  },
  warningText: { color: '#FBBC04', fontSize: 13 },
  hoursOk:     { color: GREEN, fontSize: 12, marginTop: 4 },

  toggleSection: { gap: 4 },
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: CARD, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: BORDER, marginTop: 8,
  },
  toggleLabel: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  toggleSub:   { color: GREY, fontSize: 12, marginTop: 2 },

  ratingRow: { flexDirection: 'row', gap: 12 },

  submitBtn: {
    backgroundColor: GREEN, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginTop: 8,
  },
  submitText: { color: '#000', fontWeight: '900', fontSize: 16 },
  disabled:   { opacity: 0.6 },
  pressed:    { opacity: 0.8, transform: [{ scale: 0.98 }] },
  back:       { alignItems: 'center' },
  backText:   { color: GREY, fontSize: 13 },
});