import { useRouter } from 'expo-router';
import React from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>

        {/* ── Header ── */}
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Insert Title{'\n'}Here Later</Text>
          <View style={styles.divider} />
          <Text style={styles.subtitle}>Your sports community starts here</Text>
        </View>

        {/* ── Auth row ── */}
        <View style={styles.authRow}>

          <Pressable
            style={({ pressed }) => [styles.authBtn, pressed && styles.pressed]}
            onPress={() => Alert.alert('Login', 'Login is not available yet. Please sign up to continue.')}
          >
            <Text style={styles.authBtnText}>Login</Text>
          </Pressable>

          <View style={styles.separator} />

          <Pressable
            style={({ pressed }) => [styles.authBtn, pressed && styles.pressed]}
            onPress={() => router.push('/signup')}
          >
            <Text style={styles.authBtnText}>Sign Up</Text>
          </Pressable>

          <View style={styles.separator} />

          <Pressable
            style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
            onPress={() => router.push('/home')}
          >
            <Text style={styles.skipBtnText}>Skip for Now</Text>
          </Pressable>

        </View>

      </View>
    </SafeAreaView>
  );
}

const BRAND   = '#1A73E8';
const DARK    = '#0D0D0D';
const GREY    = '#6B7280';
const SURFACE = '#F5F7FA';

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: DARK,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 48,
  },

  /* header */
  headerBlock: {
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 42,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -1,
    lineHeight: 48,
    textTransform: 'uppercase',
  },
  divider: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: BRAND,
  },
  subtitle: {
    fontSize: 14,
    color: GREY,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },

  /* auth row */
  authRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#2C2C2E',
  },
  authBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: BRAND,
  },
  authBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  skipBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  skipBtnText: {
    color: GREY,
    fontWeight: '500',
    fontSize: 14,
  },
  separator: {
    width: 1,
    height: 20,
    backgroundColor: '#2C2C2E',
    marginHorizontal: 2,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
});