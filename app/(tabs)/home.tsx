import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Image,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type Tile = { label: string; icon: string; route: string; accent: string };

const TILES: Tile[] = [
  
  { label: 'Find Open Games', icon: '🎮', route: '/show_currgames', accent: '#1A73E8' },
  { label: 'Courts Near Me',   icon: '🔍', route: '/find_games',  accent: '#1A73E8' },
  { label: 'Create Game',   icon: '🏅', route: '/game_results',   accent: '#1A73E8' },
  { label: 'Create Team', icon: '🤝', route: '/create_team', accent: '#1A73E8' },
  { label: 'Add Sport',   icon: '🏅', route: '/add_sport',   accent: '#1A73E8' },
];

export default function HomeScreen() {
  const router = useRouter();
  const [photo, setPhoto]   = useState<string | null>(null);
  const [initial, setInitial] = useState('?');

  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem('player_profile').then(raw => {
        if (raw) {
          const p = JSON.parse(raw);
          setPhoto(p.photo ?? null);
          setInitial(p.name?.charAt(0).toUpperCase() ?? '?');
        }
      });
    }, [])
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>

        {/* Profile icon top-right */}
        <Pressable style={styles.profileBtn} onPress={() => router.push('/profile')}>
          {photo
            ? <Image source={{ uri: photo }} style={styles.profileImg} />
            : <View style={styles.profilePlaceholder}>
                <Text style={styles.profileInitial}>{initial}</Text>
              </View>
          }
        </Pressable>

        {/* Header */}
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Insert Title{'\n'}Here Later</Text>
          <View style={styles.divider} />
          <Text style={styles.subtitle}>What do you want to play?</Text>
        </View>

        {/* 2×2 grid */}
        <View style={styles.grid}>
          {TILES.map((tile) => (
            <Pressable
              key={tile.label}
              style={({ pressed }) => [
                styles.tile,
                { borderColor: tile.accent },
                pressed && styles.pressed,
              ]}
              onPress={() => router.push(tile.route as any)}
            >
              <Text style={styles.tileIcon}>{tile.icon}</Text>
              <Text style={[styles.tileLabel, { color: tile.accent }]}>
                {tile.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={() => router.replace('/home')} style={styles.back}>
          <Text style={styles.backText}>← Back to sign in</Text>
        </Pressable>

      </View>
    </SafeAreaView>
  );
}

const DARK  = '#0D0D0D';
const GREY  = '#6B7280';
const BRAND = '#1A73E8';
const CARD  = '#1C1C1E';

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DARK },
  container: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 24, gap: 36,
  },

  profileBtn: {
    position: 'absolute', top: 16, right: 24,
    width: 44, height: 44, borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2, borderColor: BRAND,
  },
  profileImg:         { width: '100%', height: '100%' },
  profilePlaceholder: { flex: 1, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  profileInitial:     { fontSize: 20, fontWeight: '900', color: BRAND },

  headerBlock: { alignItems: 'center', gap: 12 },
  title: {
    fontSize: 38, fontWeight: '900', color: '#FFF',
    textAlign: 'center', letterSpacing: -1, lineHeight: 44, textTransform: 'uppercase',
  },
  divider:  { width: 48, height: 4, borderRadius: 2, backgroundColor: '#1A73E8' },
  subtitle: { fontSize: 13, color: GREY, letterSpacing: 0.5, textTransform: 'uppercase' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'center', width: '100%' },
  tile: {
    width: '45%', aspectRatio: 1,
    backgroundColor: '#1C1C1E', borderRadius: 20, borderWidth: 1.5,
    alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  tileIcon:  { fontSize: 36 },
  tileLabel: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  pressed:   { opacity: 0.7, transform: [{ scale: 0.96 }] },

  back:     { marginTop: 4 },
  backText: { color: GREY, fontSize: 13 },
});