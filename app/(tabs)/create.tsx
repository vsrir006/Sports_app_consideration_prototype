import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  SkillLevel,
  SPORT_COLORS,
  SportType,
  Timeframe,
} from '@/constants/mockData';
import { useGames } from '@/context/GamesContext';

const SPORTS: SportType[] = ['Basketball', 'Soccer', 'Tennis', 'Volleyball'];
const LEVELS: SkillLevel[] = ['Casual', 'Intermediate', 'Competitive'];
const TIMEFRAMES: Timeframe[] = ['Today', 'This Week'];

export default function CreateGameScreen() {
  const router = useRouter();
  const { addGame } = useGames();

  const [title, setTitle] = useState('');
  const [sport, setSport] = useState<SportType>('Basketball');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('Intermediate');
  const [timeframe, setTimeframe] = useState<Timeframe>('Today');
  const [location, setLocation] = useState('');
  const [courtNotes, setCourtNotes] = useState('');
  const [time, setTime] = useState('');
  const [maxPlayers, setMaxPlayers] = useState('10');
  const [weatherNote, setWeatherNote] = useState('');
  const [error, setError] = useState('');

  const handleCreate = () => {
    if (!title.trim() || !location.trim() || !time.trim()) {
      setError('Please fill out the game title, location, and date/time.');
      return;
    }
    const parsedMax = Math.max(2, parseInt(maxPlayers, 10) || 10);

    addGame({
      title: title.trim(),
      sport,
      skillLevel,
      timeframe,
      locationName: location.trim(),
      courtNotes: courtNotes.trim() || 'Check in with the host on arrival.',
      time: time.trim(),
      maxPlayers: parsedMax,
      skillNotes: `${skillLevel} run. Good vibes and fair calls.`,
      weatherNote: weatherNote.trim() || undefined,
    });

    setError('');
    setTitle('');
    setLocation('');
    setCourtNotes('');
    setTime('');
    setWeatherNote('');
    router.push('/');
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.form}>
        {/* Real games are created on the server from a searched venue. */}
        <Pressable style={styles.venueCard} onPress={() => router.push('/find_games')}>
          <View style={{ flex: 1 }}>
            <Text style={styles.venueTitle}>Book a real venue</Text>
            <Text style={styles.venueSub}>
              Search nearby courts and fields, then post the game to the server so others can join.
            </Text>
          </View>
          <Text style={styles.venueArrow}>›</Text>
        </Pressable>
        <Text style={styles.quickLabel}>Or post a quick game on this device</Text>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Text style={styles.label}>Game Title *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 5v5 Full Court Run"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Sport</Text>
        <View style={styles.pillRow}>
          {SPORTS.map((s) => {
            const active = sport === s;
            return (
              <Pressable
                key={s}
                onPress={() => setSport(s)}
                style={[
                  styles.pillBtn,
                  active && { backgroundColor: SPORT_COLORS[s].main },
                ]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {s}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Skill Level</Text>
        <View style={styles.pillRow}>
          {LEVELS.map((lvl) => (
            <Pressable
              key={lvl}
              onPress={() => setSkillLevel(lvl)}
              style={[
                styles.pillBtn,
                skillLevel === lvl && styles.darkPillActive,
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  skillLevel === lvl && styles.pillTextActive,
                ]}
              >
                {lvl}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Location *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. RIMAC Main Gym"
          value={location}
          onChangeText={setLocation}
        />

        <Text style={styles.label}>Court / Field Notes</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Court 2, bring dark & light shirts"
          value={courtNotes}
          onChangeText={setCourtNotes}
        />

        <Text style={styles.label}>When *</Text>
        <View style={styles.pillRow}>
          {TIMEFRAMES.map((tf) => (
            <Pressable
              key={tf}
              onPress={() => setTimeframe(tf)}
              style={[
                styles.pillBtn,
                timeframe === tf && styles.darkPillActive,
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  timeframe === tf && styles.pillTextActive,
                ]}
              >
                {tf}
              </Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          style={styles.input}
          placeholder="e.g. Today • 6:30 PM"
          value={time}
          onChangeText={setTime}
        />

        <Text style={styles.label}>Max Players</Text>
        <TextInput
          style={styles.input}
          keyboardType="number-pad"
          value={maxPlayers}
          onChangeText={setMaxPlayers}
        />

        <Text style={styles.label}>Outdoor Weather / Venue Note (Optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Clear skies, turf dry"
          value={weatherNote}
          onChangeText={setWeatherNote}
        />

        <Pressable
          style={[
            styles.submitBtn,
            { backgroundColor: SPORT_COLORS[sport].main },
          ]}
          onPress={handleCreate}
        >
          <Text style={styles.submitText}>Post Pickup Game</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  venueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  venueTitle: { fontSize: 16, fontWeight: '700', color: '#1D4ED8' },
  venueSub: { fontSize: 13, color: '#1E40AF', marginTop: 2 },
  venueArrow: { fontSize: 28, color: '#1D4ED8' },
  quickLabel: { fontSize: 13, color: '#6B7280', marginTop: 6 },
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  form: { padding: 16, gap: 10, paddingBottom: 32 },
  errorText: {
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    fontWeight: '600',
  },
  label: { fontSize: 14, fontWeight: '700', color: '#374151', marginTop: 4 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: '#111827',
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pillBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E5E7EB',
  },
  darkPillActive: { backgroundColor: '#111827' },
  pillText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  pillTextActive: { color: '#FFFFFF' },
  submitBtn: {
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});