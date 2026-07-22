import { useRouter } from 'expo-router';
import React from 'react';
import {
    Pressable,
    SafeAreaView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

type Tile = { label: string; icon: string; route: string; accent: string };

const TILES: Tile[] = [
  { label: 'Add Sport',    icon: '🏅', route: '/add_sport',    accent: '#1A73E8' },
  { label: 'Create Game',  icon: '🎮', route: '/create-game',  accent: '#34A853' },
  { label: 'Find Game',    icon: '🔍', route: '/find_games',    accent: '#FBBC04' },
  { label: 'Create Team',  icon: '🤝', route: '/create-team',  accent: '#EA4335' },
];

export default function HomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>

        {/* header */}
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Insert Title{'\n'}Here Later</Text>
          <View style={styles.divider} />
          <Text style={styles.subtitle}>What do you want to do?</Text>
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

        {/* back link */}
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>← Back to sign in</Text>
        </Pressable>

      </View>
    </SafeAreaView>
  );
}

const DARK = '#0D0D0D';
const GREY = '#6B7280';

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DARK },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 36,
  },
  headerBlock: { alignItems: 'center', gap: 12 },
  title: {
    fontSize: 38,
    fontWeight: '900',
    color: '#FFF',
    textAlign: 'center',
    letterSpacing: -1,
    lineHeight: 44,
    textTransform: 'uppercase',
  },
  divider: { width: 48, height: 4, borderRadius: 2, backgroundColor: '#1A73E8' },
  subtitle: { fontSize: 13, color: GREY, letterSpacing: 0.5, textTransform: 'uppercase' },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    justifyContent: 'center',
    width: '100%',
  },
  tile: {
    width: '45%',
    aspectRatio: 1,
    backgroundColor: '#1C1C1E',
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  tileIcon: { fontSize: 36 },
  tileLabel: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },

  back: { marginTop: 4 },
  backText: { color: GREY, fontSize: 13 },
});