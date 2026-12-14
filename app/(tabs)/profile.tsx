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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
};

const TOOLS: { label: string; icon: keyof typeof Ionicons.glyphMap; route: Href }[] = [
  { label: 'Add a sport',          icon: 'add-circle-outline', route: '/add_sport' },
  { label: 'Book a real venue',    icon: 'map-outline',        route: '/find_games' },
  { label: 'Browse games near me', icon: 'search-outline',     route: '/join_game' },
  { label: 'Find me a game',       icon: 'flash-outline',      route: '/request_match' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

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
        try {
          const res = await fetch(`${API_BASE}/api/user/${p.uid}`);
          if (res.status === 404) {
            const formData = new FormData();
            formData.append('uid', p.uid);
            formData.append('name', p.name);
            formData.append('phone', p.phone);
            formData.append('username', p.username);
            formData.append('gender',   p.gender);
            formData.append('age',      String(p.age));
            await fetch(`${API_BASE}/api/signup`, {
              method:  'POST',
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

  const handleLogout = () => {
    Alert.alert('Log out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem('player_profile');
          setProfile(null);
        },
      },
    ]);
  };

  if (!profile) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.name}>No account yet</Text>
          <Text style={styles.username}>Sign up to join and host real games</Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/signup')}>
            <Text style={styles.primaryBtnText}>Create Account</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const initials = profile.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.headerCard}>
          {profile.photo ? (
            <Image source={{ uri: profile.photo }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
          )}
          <Text style={styles.name}>{profile.name}</Text>
          <Text style={styles.username}>@{profile.username}</Text>
          <Text style={styles.stat}>
            Joined {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>My Sports</Text>
        <View style={styles.list}>
          {profile.sports.length === 0 ? (
            <Pressable style={styles.sportCard} onPress={() => router.push('/add_sport')}>
              <Text style={styles.sportName}>Add your first sport</Text>
              <Ionicons name="add" size={20} color="#2563EB" />
            </Pressable>
          ) : (
            profile.sports.map((item, i) => (
              <View key={`${item.sport}-${i}`} style={styles.sportCard}>
                <Text style={styles.sportName}>{item.sport}</Text>
                <Text style={styles.skillBadge}>
                  {item.ratingSystem ? `${item.ratingSystem}: ${item.officialRating}` : `Level ${item.skillLevel}`}
                </Text>
              </View>
            ))
          )}
        </View>

        <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Play</Text>
        <View style={styles.list}>
          {TOOLS.map((t) => (
            <Pressable key={t.label} style={styles.sportCard} onPress={() => router.push(t.route)}>
              <View style={styles.toolRow}>
                <Ionicons name={t.icon} size={18} color="#2563EB" />
                <Text style={styles.sportName}>{t.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </Pressable>
          ))}
        </View>

        <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Account</Text>
        <View style={styles.list}>
          <View style={styles.sportCard}>
            <Text style={styles.skillBadge}>Player ID</Text>
            <Text style={styles.idText} numberOfLines={1}>{profile.uid}</Text>
          </View>
          <Pressable style={styles.sportCard} onPress={handleLogout}>
            <Text style={[styles.sportName, { color: '#DC2626' }]}>Log out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6', padding: 16 },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  name: { fontSize: 20, fontWeight: '700', color: '#111827' },
  username: { fontSize: 14, color: '#6B7280', marginBottom: 8 },
  stat: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563EB',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: '#2563EB',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700' },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  list: { gap: 10 },
  sportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sportName: { fontSize: 16, fontWeight: '600', color: '#111827' },
  skillBadge: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  idText: { flex: 1, marginLeft: 12, textAlign: 'right', fontSize: 12, color: '#374151' },
});
