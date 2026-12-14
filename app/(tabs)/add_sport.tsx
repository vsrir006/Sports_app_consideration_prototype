import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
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

// ─── replace with your actual backend URL ──────────


// Sports that use their own official rating systems
type RatingSystem = {
  name: string;           // display name
  label: string;          // input label
  placeholder: string;    // input hint
  hint: string;           // helper text shown below input
  keyboardType: 'default' | 'decimal-pad' | 'numeric';
};

const OFFICIAL_RATINGS: Record<string, RatingSystem> = {
  Badminton: {
    name: 'BWF',
    label: 'BWF WORLD RANKING / POINTS',
    placeholder: 'e.g. 75000',
    hint: 'Enter your current BWF ranking points.',
    keyboardType: 'numeric',
  },
  Tennis: {
    name: 'UTR / USTA NTRP',
    label: 'UTR RATING or USTA NTRP',
    placeholder: 'e.g. 10.5 (UTR) or 4.0 (NTRP)',
    hint: 'UTR ranges 1–16. NTRP ranges 1.0–7.0.',
    keyboardType: 'decimal-pad',
  },
  'Table Tennis': {
    name: 'USATT',
    label: 'USATT RATING',
    placeholder: 'e.g. 1650',
    hint: 'USATT ratings typically range 100–2800+.',
    keyboardType: 'numeric',
  },
  Pickleball: {
    name: 'DUPR',
    label: 'DUPR RATING',
    placeholder: 'e.g. 4.25',
    hint: 'DUPR ranges 2.00–8.00.',
    keyboardType: 'decimal-pad',
  },
};

const SPORTS = [
  'Basketball', 'Soccer', 'Baseball', 'Volleyball',
  'Tennis', 'Badminton', 'Football', 'Flag Football',
  'Pickleball', 'Table Tennis',
];

const SKILL_LEVELS = [
  { key: '1', label: 'Beginner',      desc: 'Just learning the basics' },
  { key: '2', label: 'Novice',        desc: 'Know the rules, still developing' },
  { key: '3', label: 'Intermediate',  desc: 'Comfortable playing regularly' },
  { key: '4', label: 'Advanced',      desc: 'Competitive, strong fundamentals' },
  { key: '5', label: 'Elite',         desc: 'Tournament / pro-level play' },
];

export default function AddSportScreen() {
  const router = useRouter();

  const [sport, setSport]           = useState('');
  const [sportOpen, setSportOpen]   = useState(false);
  const [skillLevel, setSkillLevel] = useState('');
  const [officialRating, setOfficialRating] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ratingSystem = sport ? OFFICIAL_RATINGS[sport] ?? null : null;
  const usesOfficial = ratingSystem !== null;

  const handleSubmit = useCallback(async () => {
    if (!sport) { Alert.alert('Missing info', 'Please select a sport.'); return; }
    
    if (usesOfficial && !officialRating.trim()) {
      Alert.alert('Missing info', `Please enter your ${ratingSystem!.name} rating.`);
      return;
    }
    if (!usesOfficial && !skillLevel) {
      Alert.alert('Missing info', 'Please select your skill level.');
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, string> = { sport };
      if (usesOfficial) {
        body.ratingSystem = ratingSystem!.name;
        body.officialRating = officialRating.trim();
      } else {
        body.skillLevel = skillLevel;
      }
      const userString = await AsyncStorage.getItem('player_profile');

      if (!userString) {
        Alert.alert("Error", "Please log in again.");
        return;
      }

      const user = JSON.parse(userString);
      const uid = user.uid;


      await fetch(`${API_BASE}/api/add_sport`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uid,
          sport,
          ratingSystem: usesOfficial
              ? ratingSystem?.name
              : "native",
          officialRating: usesOfficial
              ? Number(officialRating)
              : null,
        }),
      });

      

      Alert.alert('Sport added! 🎉', `${sport} has been added to your profile.`, [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (err: any) {
      Alert.alert('Submission failed', err.message ?? 'Unknown error');
    } finally {
      setSubmitting(false);
    }

  }, [sport, skillLevel, officialRating, usesOfficial, ratingSystem, router]);

  // Reset skill/rating when sport changes
  const selectSport = (s: string) => {
    setSport(s);
    setSportOpen(false);
    setSkillLevel('');
    setOfficialRating('');
  };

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
            <Text style={s.eyebrow}>YOUR PROFILE</Text>
            <Text style={s.title}>Add Sport</Text>
            <View style={s.accent} />
          </View>

          {/* Sport Dropdown */}
          <View style={s.section}>
            <Text style={s.fieldLabel}>SPORT</Text>
            <Pressable style={s.dropdown} onPress={() => setSportOpen(o => !o)}>
              <Text style={sport ? s.dropVal : s.dropPlaceholder}>
                {sport || 'Select a sport…'}
              </Text>
              <Text style={s.chevron}>{sportOpen ? '▲' : '▼'}</Text>
            </Pressable>

            {sportOpen && (
              <View style={s.dropList}>
                {SPORTS.map(sp => (
                  <Pressable
                    key={sp}
                    style={[s.dropItem, sport === sp && s.dropItemActive]}
                    onPress={() => selectSport(sp)}
                  >
                    <View style={s.dropItemRow}>
                      <Text style={[s.dropItemText, sport === sp && s.dropItemTextActive]}>
                        {sp}
                      </Text>
                      {OFFICIAL_RATINGS[sp] && (
                        <View style={s.badge}>
                          <Text style={s.badgeText}>{OFFICIAL_RATINGS[sp].name}</Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Skill / Rating section — only shown once a sport is selected */}
          {sport !== '' && (
            <>
              {usesOfficial ? (
                /* ── Official rating input ── */
                <View style={s.section}>
                  <View style={s.ratingHeader}>
                    <View style={s.ratingBadgeLarge}>
                      <Text style={s.ratingBadgeLargeText}>{ratingSystem!.name}</Text>
                    </View>
                    <Text style={s.fieldLabel}>{ratingSystem!.label}</Text>
                  </View>
                  <TextInput
                    style={s.input}
                    placeholder={ratingSystem!.placeholder}
                    placeholderTextColor="#555"
                    keyboardType={ratingSystem!.keyboardType}
                    value={officialRating}
                    onChangeText={setOfficialRating}
                  />
                  <Text style={s.hint}>{ratingSystem!.hint}</Text>
                </View>
              ) : (
                /* ── Generic 5-level skill picker ── */
                <View style={s.section}>
                  <Text style={s.fieldLabel}>SKILL LEVEL</Text>
                  <View style={s.skillGrid}>
                    {SKILL_LEVELS.map(lvl => {
                      const active = skillLevel === lvl.key;
                      return (
                        <Pressable
                          key={lvl.key}
                          style={[s.skillCard, active && s.skillCardActive]}
                          onPress={() => setSkillLevel(lvl.key)}
                        >
                          <Text style={[s.skillNum, active && s.skillNumActive]}>
                            {lvl.key}
                          </Text>
                          <Text style={[s.skillName, active && s.skillNameActive]}>
                            {lvl.label}
                          </Text>
                          <Text style={s.skillDesc}>{lvl.desc}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </>
          )}

          {/* Submit */}
          <Pressable
            style={({ pressed }) => [
              s.submitBtn,
              pressed && s.pressed,
              submitting && s.btnDisabled,
            ]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting
              ? <ActivityIndicator color="#000" />
              : <Text style={s.submitText}>Add to Profile →</Text>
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

const BRAND  = '#1A73E8';
const GREEN  = '#34A853';
const DARK   = '#0D0D0D';
const CARD   = '#1C1C1E';
const GREY   = '#6B7280';
const BORDER = '#2C2C2E';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 28, paddingBottom: 40 },

  header:  { gap: 6, marginBottom: 4 },
  eyebrow: { fontSize: 11, color: GREY, letterSpacing: 3, fontWeight: '700' },
  title:   { fontSize: 44, fontWeight: '900', color: '#FFF', letterSpacing: -1 },
  accent:  { width: 40, height: 4, borderRadius: 2, backgroundColor: GREEN },

  section:    { gap: 10 },
  fieldLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },

  dropdown: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  dropPlaceholder: { color: '#555', fontSize: 15 },
  dropVal:         { color: '#FFF', fontSize: 15, fontWeight: '600' },
  chevron:         { color: GREY, fontSize: 12 },

  dropList: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12, overflow: 'hidden', marginTop: 4,
  },
  dropItem: {
    paddingHorizontal: 16, paddingVertical: 13,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  dropItemActive:     { backgroundColor: BRAND + '22' },
  dropItemRow:        { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dropItemText:       { color: '#BBB', fontSize: 15, flex: 1 },
  dropItemTextActive: { color: BRAND, fontWeight: '700' },

  badge: {
    backgroundColor: GREEN + '33',
    borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
  },
  badgeText: { color: GREEN, fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },

  ratingHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ratingBadgeLarge: {
    backgroundColor: GREEN,
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4,
  },
  ratingBadgeLargeText: { color: '#000', fontWeight: '900', fontSize: 12, letterSpacing: 0.5 },

  input: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    color: '#FFF', fontSize: 15,
  },
  hint: { color: GREY, fontSize: 12, lineHeight: 18 },

  skillGrid: { gap: 8 },
  skillCard: {
    backgroundColor: CARD,
    borderWidth: 1, borderColor: BORDER,
    borderRadius: 12,
    padding: 14,
  },
  skillCardActive: { borderColor: GREEN, backgroundColor: GREEN + '11' },
  skillNum: { fontSize: 22, fontWeight: '900', color: '#333', marginBottom: 2 },
  skillNumActive: { color: GREEN },
  skillName: { fontSize: 15, fontWeight: '700', color: '#AAA' },
  skillNameActive: { color: '#FFF' },
  skillDesc: { fontSize: 12, color: '#555', marginTop: 2 },

  submitBtn: {
    backgroundColor: GREEN,
    borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginTop: 8,
  },
  submitText: { color: '#000', fontWeight: '900', fontSize: 16, letterSpacing: 0.5 },
  btnDisabled: { opacity: 0.6 },
  pressed:     { opacity: 0.8, transform: [{ scale: 0.98 }] },

  back:     { alignItems: 'center', marginTop: 4 },
  backText: { color: GREY, fontSize: 13 },
});