import { API_BASE } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type Sport = { sport: string; skillLevel?: string; ratingSystem?: string; officialRating?: string };
type Profile = {
  uid: string;
  name: string;
  phone: string;
  username: string;
  gender: string;
  age: number;
  photo: string | null;
  sports: Sport[];
  createdAt: string;
  // Kept on this device only: the server has no field for these yet.
  location?: string;
  bio?: string;
};

// Elo isn't tracked by the backend yet, so these cards show sample numbers.
// Replace them with real data once an Elo endpoint exists.
const SAMPLE_ELO = { overall: 1420, nextTier: 1500, tier: 'Gold II', nextTierName: 'Gold I', month: '+28' };
const RECENT_MATCHES = [
  { id: '1', sport: 'Basketball', location: 'Rucker Park', result: 'W', delta: '+18', date: '2d ago' },
  { id: '2', sport: 'Soccer', location: 'Central Turf', result: 'W', delta: '+12', date: '5d ago' },
  { id: '3', sport: 'Pickleball', location: 'Westside Courts', result: 'L', delta: '-8', date: '1w ago' },
];

const TOOLS: { label: string; icon: keyof typeof Ionicons.glyphMap; route: Href }[] = [
  { label: 'Add a sport',          icon: 'add-circle-outline', route: '/add_sport' },
  { label: 'Book a real venue',    icon: 'map-outline',        route: '/find_games' },
  { label: 'Browse games near me', icon: 'search-outline',     route: '/join_game' },
  { label: 'Find me a game',       icon: 'flash-outline',      route: '/request_match' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');

  // Reload every time the tab is focused, and make sure the server knows this user.
  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem('player_profile').then(async (raw) => {
        if (!raw) {
          setProfile(null);
          return;
        }
        const p: Profile = JSON.parse(raw);
        setProfile(p);
        setName(p.name);
        setLocation(p.location ?? '');
        setBio(p.bio ?? '');
        try {
          const res = await fetch(`${API_BASE}/api/user/${p.uid}`);
          if (res.status === 404) {
            const formData = new FormData();
            formData.append('uid', p.uid);
            formData.append('name', p.name);
            formData.append('phone', p.phone);
            formData.append('username', p.username);
            formData.append('gender', p.gender);
            formData.append('age', String(p.age));
            await fetch(`${API_BASE}/api/signup`, {
              method: 'POST',
              headers: { 'Content-Type': 'multipart/form-data' },
              body: formData,
            });
          }
        } catch {
          // Server unreachable: local data is still shown.
        }
      });
    }, [])
  );

  const toggleEdit = async () => {
    if (editing && profile) {
      const updated: Profile = {
        ...profile,
        name: name.trim() || profile.name,
        location: location.trim(),
        bio: bio.trim(),
      };
      await AsyncStorage.setItem('player_profile', JSON.stringify(updated));
      setProfile(updated);
      setName(updated.name);
    }
    setEditing(!editing);
  };

  const handleLogout = () => {
    Alert.alert('Log out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem('player_profile');
          setProfile(null);
          setEditing(false);
        },
      },
    ]);
  };

  if (!profile) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={[styles.card, styles.centered]}>
          <View style={[styles.avatar, styles.avatarLarge]}>
            <Ionicons name="person" size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.name}>No account yet</Text>
          <Text style={styles.locationText}>Sign up to join and host real games</Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/signup')}>
            <Text style={styles.primaryBtnText}>Create Account</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const initials = profile.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  const joined = new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const progressPercent = Math.min(
    100,
    Math.round(((SAMPLE_ELO.overall - 1300) / (SAMPLE_ELO.nextTier - 1300)) * 100)
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* User Info Card */}
      <View style={styles.card}>
        <View style={styles.profileHeader}>
          {profile.photo ? (
            <Image source={{ uri: profile.photo }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials || 'PG'}</Text>
            </View>
          )}
          <View style={styles.userInfo}>
            {editing ? (
              <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Your Name" />
            ) : (
              <Text style={styles.name}>{profile.name}</Text>
            )}
            <Text style={styles.username}>@{profile.username}</Text>
            <View style={styles.locationRow}>
              <Ionicons name="location-outline" size={14} color="#6B7280" />
              {editing ? (
                <TextInput
                  style={[styles.input, styles.smallInput]}
                  value={location}
                  onChangeText={setLocation}
                  placeholder="City, State"
                />
              ) : (
                <Text style={styles.locationText}>{profile.location || 'Add your city'}</Text>
              )}
            </View>
          </View>
          <Pressable onPress={toggleEdit} style={styles.editBtn}>
            <Text style={styles.editBtnText}>{editing ? 'Save' : 'Edit'}</Text>
          </Pressable>
        </View>

        {editing ? (
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            multiline
            placeholder="Write a short bio..."
          />
        ) : profile.bio ? (
          <Text style={styles.bio}>{profile.bio}</Text>
        ) : null}

        {/* Quick Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>{profile.sports.length}</Text>
            <Text style={styles.statLabel}>Sports</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>{profile.age}</Text>
            <Text style={styles.statLabel}>Age</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>{joined}</Text>
            <Text style={styles.statLabel}>Joined</Text>
          </View>
        </View>
      </View>

      {/* Personal Elo Score Hero Card (sample data) */}
      <View style={styles.eloCard}>
        <View style={styles.eloTopRow}>
          <View>
            <Text style={styles.eloLabel}>PERSONAL ELO SCORE</Text>
            <View style={styles.eloScoreRow}>
              <Text style={styles.eloScore}>{SAMPLE_ELO.overall}</Text>
              <View style={styles.deltaBadge}>
                <Ionicons name="trending-up" size={14} color="#059669" />
                <Text style={styles.deltaBadgeText}>{SAMPLE_ELO.month} this month</Text>
              </View>
            </View>
          </View>
          <View style={styles.tierBadge}>
            <Ionicons name="trophy" size={16} color="#F59E0B" />
            <Text style={styles.tierText}>{SAMPLE_ELO.tier}</Text>
          </View>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
        </View>
        <Text style={styles.progressCaption}>
          {SAMPLE_ELO.nextTier - SAMPLE_ELO.overall} Elo needed for {SAMPLE_ELO.nextTierName} ({SAMPLE_ELO.nextTier})
        </Text>
        <Text style={styles.sampleNote}>Sample data: Elo tracking is coming soon</Text>
      </View>

      {/* My Sports (real data, in the Elo-by-sport layout) */}
      <Text style={styles.sectionTitle}>My Sports</Text>
      <View style={styles.card}>
        {profile.sports.length === 0 ? (
          <Pressable style={styles.listRow} onPress={() => router.push('/add_sport')}>
            <Text style={styles.rowTitle}>Add your first sport</Text>
            <Ionicons name="add" size={20} color="#059669" />
          </Pressable>
        ) : (
          profile.sports.map((item, idx) => (
            <View
              key={`${item.sport}-${idx}`}
              style={[styles.listRow, idx !== profile.sports.length - 1 && styles.rowBorder]}
            >
              <Text style={styles.rowTitle}>{item.sport}</Text>
              <Text style={styles.rowSub}>
                {item.ratingSystem ? `${item.ratingSystem}: ${item.officialRating}` : `Level ${item.skillLevel}`}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* Play tools */}
      <Text style={styles.sectionTitle}>Play</Text>
      <View style={styles.card}>
        {TOOLS.map((t, idx) => (
          <Pressable
            key={t.label}
            style={[styles.listRow, idx !== TOOLS.length - 1 && styles.rowBorder]}
            onPress={() => router.push(t.route)}
          >
            <View style={styles.matchLeft}>
              <Ionicons name={t.icon} size={18} color="#059669" />
              <Text style={styles.rowTitle}>{t.label}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </Pressable>
        ))}
      </View>

      {/* Recent Matches (sample data) */}
      <Text style={styles.sectionTitle}>Recent Matches</Text>
      <View style={styles.card}>
        {RECENT_MATCHES.map((match, idx) => {
          const isWin = match.result === 'W';
          return (
            <View
              key={match.id}
              style={[styles.listRow, idx !== RECENT_MATCHES.length - 1 && styles.rowBorder]}
            >
              <View style={styles.matchLeft}>
                <View style={[styles.resultPill, isWin ? styles.winPill : styles.lossPill]}>
                  <Text style={[styles.resultText, isWin ? styles.pos : styles.neg]}>{match.result}</Text>
                </View>
                <View>
                  <Text style={styles.rowTitle}>{match.sport}</Text>
                  <Text style={styles.rowSub}>
                    {match.location} • {match.date}
                  </Text>
                </View>
              </View>
              <Text style={[styles.matchDelta, isWin ? styles.pos : styles.neg]}>{match.delta}</Text>
            </View>
          );
        })}
      </View>

      {/* Account */}
      <Text style={styles.sectionTitle}>Account</Text>
      <View style={styles.card}>
        <View style={[styles.listRow, styles.rowBorder]}>
          <Text style={styles.rowSub}>Player ID</Text>
          <Text style={styles.idText} numberOfLines={1}>{profile.uid}</Text>
        </View>
        <Pressable style={styles.listRow} onPress={handleLogout}>
          <Text style={[styles.rowTitle, styles.neg]}>Log out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  centered: { alignItems: 'center', gap: 6 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarLarge: { width: 64, height: 64, borderRadius: 32, marginRight: 0, marginBottom: 4 },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  userInfo: { flex: 1 },
  name: { fontSize: 18, fontWeight: '700', color: '#111827' },
  username: { fontSize: 13, color: '#6B7280', marginTop: 1 },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 4 },
  locationText: { fontSize: 13, color: '#6B7280' },
  editBtn: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: { color: '#059669', fontWeight: '700', fontSize: 13 },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700' },
  bio: { fontSize: 14, color: '#4B5563', lineHeight: 20, marginBottom: 14 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#F9FAFB',
  },
  smallInput: { flex: 1, paddingVertical: 4, fontSize: 13 },
  bioInput: { marginBottom: 14, minHeight: 56, textAlignVertical: 'top' },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: 17, fontWeight: '800', color: '#111827' },
  statLabel: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  statDivider: { width: 1, backgroundColor: '#E5E7EB' },
  eloCard: {
    backgroundColor: '#064E3B',
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
  },
  eloTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  eloLabel: { color: '#A7F3D0', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  eloScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  eloScore: { color: '#FFFFFF', fontSize: 38, fontWeight: '900' },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 4,
  },
  deltaBadgeText: { color: '#059669', fontSize: 12, fontWeight: '700' },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
  },
  tierText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  progressTrack: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#34D399', borderRadius: 999 },
  progressCaption: { color: '#D1FAE5', fontSize: 12, marginTop: 8 },
  sampleNote: { color: '#6EE7B7', fontSize: 11, marginTop: 6, fontStyle: 'italic' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 10 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#111827' },
  rowSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  matchLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultPill: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  winPill: { backgroundColor: '#ECFDF5' },
  lossPill: { backgroundColor: '#FEF2F2' },
  resultText: { fontWeight: '800', fontSize: 13 },
  matchDelta: { fontSize: 15, fontWeight: '800' },
  idText: { flex: 1, marginLeft: 12, textAlign: 'right', fontSize: 12, color: '#374151' },
  pos: { color: '#059669' },
  neg: { color: '#DC2626' },
});
