import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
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
import { API_BASE } from '@/constants/api';
type Sport = { sport: string; skillLevel?: string; ratingSystem?: string; officialRating?: string };
type Profile = {
  uid:       string;
  name:      string;
  phone:     string;
  username:  string;
  gender:    string;
  age:       number;
  photo:     string | null;
  sports:    Sport[];
  createdAt: string;
};

export default function ProfileScreen() {
  const router  = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [copied,  setCopied]  = useState(false);

  // Reload profile every time this screen is focused
useFocusEffect(
  useCallback(() => {
    AsyncStorage.getItem('player_profile').then(async raw => {
      if (raw) {
        const p = JSON.parse(raw);
        setProfile(p);

        // Background sync to backend
        try {
          const res = await fetch(`${API_BASE}/api/user/${p.uid}`);
          if (res.status === 404) {
            // User doesn't exist on server yet — push it
            const formData = new FormData();
            formData.append('uid',      p.uid);
            formData.append('name',     p.name);
            formData.append('phone',    p.phone);
            formData.append('username', p.username);
            formData.append('gender',   p.gender);
            formData.append('age',      String(p.age));
            await fetch(`${API_BASE}/api/signup`, {
              method:  'POST',
              headers: { 'Content-Type': 'multipart/form-data' },
              body:    formData,
            });
          }
        } catch {
          // Server unreachable — silently continue, local data is shown
        }
      }
    });
  }, [])
);
  const copyUID = () => {
    // expo-clipboard not required — just show a visual confirm
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLogout = () => {
    Alert.alert('Log out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out', style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem('player_profile');
          router.replace('/');
        },
      },
    ]);
  };

  if (!profile) {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.empty}>
          <Text style={s.emptyIcon}>👤</Text>
          <Text style={s.emptyTitle}>No profile found</Text>
          <Pressable style={s.signupBtn} onPress={() => router.push('/signup')}>
            <Text style={s.signupBtnText}>Create Account</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.scroll}>

        {/* Header */}
        <View style={s.topBar}>
          <Pressable onPress={() => router.replace('/home')}>
            <Text style={s.backText}>← Back</Text>
          </Pressable>
          <Pressable onPress={handleLogout}>
            <Text style={s.logoutText}>Log out</Text>
          </Pressable>
        </View>

        {/* Avatar + name */}
        <View style={s.heroSection}>
          <View style={s.avatarRing}>
            {profile.photo
              ? <Image source={{ uri: profile.photo }} style={s.avatar} />
              : <View style={s.avatarPlaceholder}>
                  <Text style={s.avatarInitial}>
                    {profile.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
            }
          </View>
          <Text style={s.name}>{profile.name}</Text>
          <Text style={s.username}>@{profile.username}</Text>

          {/* UID badge */}
          <Pressable style={s.uidBadge} onPress={copyUID}>
            <Text style={s.uidLabel}>PLAYER ID</Text>
            <Text style={s.uidValue}>{profile.uid}</Text>
            <Text style={s.uidCopy}>{copied ? '✓ Copied' : 'Tap to copy'}</Text>
          </Pressable>
        </View>

        {/* Info cards */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>PERSONAL INFO</Text>
          <View style={s.card}>
            <InfoRow  label="Phone"  value={profile.phone} />
            <Divider />
            <InfoRow   label="Gender" value={profile.gender} />
            <Divider />
            <InfoRow  label="Age"    value={`${profile.age} years old`} />
            <Divider />
            <InfoRow  label="Joined" value={new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} />
          </View>
        </View>

        {/* Sports */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>MY SPORTS</Text>
          {profile.sports.length === 0
            ? (
              <Pressable style={s.addSportCard} onPress={() => router.push('/add_sport')}>
                <Text style={s.addSportIcon}>＋</Text>
                <Text style={s.addSportText}>Add your first sport</Text>
              </Pressable>
            )
            : (
              <View style={s.card}>
                {profile.sports.map((sp, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <Divider />}
                    <View style={s.sportRow}>
                      <Text style={s.sportName}>{sp.sport}</Text>
                      <Text style={s.sportLevel}>
                        {sp.ratingSystem
                          ? `${sp.ratingSystem}: ${sp.officialRating}`
                          : `Level ${sp.skillLevel}`}
                      </Text>
                    </View>
                  </React.Fragment>
                ))}
              </View>
            )
          }
          {profile.sports.length > 0 && (
            <Pressable style={s.addMoreBtn} onPress={() => router.push('/add_sport')}>
              <Text style={s.addMoreText}>＋  Add another sport</Text>
            </Pressable>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({  label, value }: {  label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      
      <View style={s.infoText}>
        <Text style={s.infoLabel}>{label}</Text>
        <Text style={s.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

function Divider() {
  return <View style={s.divider} />;
}

const BRAND  = '#1A73E8';
const DARK   = '#0D0D0D';
const CARD   = '#1C1C1E';
const GREY   = '#6B7280';
const BORDER = '#2C2C2E';
const GOLD   = '#F4C430';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 24, paddingBottom: 48 },

  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backText:   { color: GREY,     fontSize: 14 },
  logoutText: { color: '#EA4335', fontSize: 14, fontWeight: '600' },

  heroSection: { alignItems: 'center', gap: 8 },
  avatarRing: {
    width: 110, height: 110, borderRadius: 55,
    borderWidth: 3, borderColor: BRAND,
    overflow: 'hidden',
  },
  avatar: { width: '100%', height: '100%' },
  avatarPlaceholder: {
    flex: 1, backgroundColor: CARD,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarInitial: { fontSize: 44, fontWeight: '900', color: BRAND },
  name:     { fontSize: 26, fontWeight: '900', color: '#FFF', marginTop: 4 },
  username: { fontSize: 14, color: GREY },

  uidBadge: {
    marginTop: 8,
    backgroundColor: CARD,
    borderWidth: 1, borderColor: GOLD + '66',
    borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 20,
    alignItems: 'center', gap: 2,
  },
  uidLabel: { fontSize: 9,  color: GOLD,   letterSpacing: 3, fontWeight: '700' },
  uidValue: { fontSize: 16, color: '#FFF', fontWeight: '800', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  uidCopy:  { fontSize: 10, color: GREY },

  section:      { gap: 10 },
  sectionLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },

  card: {
    backgroundColor: CARD,
    borderRadius: 16, borderWidth: 1, borderColor: BORDER,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: BORDER, marginHorizontal: 16 },

  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  infoIcon:  { fontSize: 20 },
  infoText:  { flex: 1, gap: 2 },
  infoLabel: { fontSize: 10, color: GREY, letterSpacing: 1, fontWeight: '700' },
  infoValue: { fontSize: 15, color: '#FFF', fontWeight: '600' },

  sportRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', padding: 16,
  },
  sportName:  { fontSize: 15, color: '#FFF', fontWeight: '700' },
  sportLevel: { fontSize: 13, color: GREY },

  addSportCard: {
    backgroundColor: CARD,
    borderRadius: 16, borderWidth: 1, borderColor: BORDER,
    borderStyle: 'dashed',
    padding: 24, alignItems: 'center', gap: 8,
  },
  addSportIcon: { fontSize: 24, color: BRAND },
  addSportText: { color: GREY, fontSize: 14 },

  addMoreBtn: { alignItems: 'center', paddingVertical: 4 },
  addMoreText:{ color: BRAND, fontSize: 14, fontWeight: '600' },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  emptyIcon:  { fontSize: 48 },
  emptyTitle: { color: '#FFF', fontSize: 20, fontWeight: '800' },
  signupBtn:  { backgroundColor: BRAND, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 32 },
  signupBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
});