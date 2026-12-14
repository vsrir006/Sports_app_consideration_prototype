import { API_BASE } from '@/constants/api';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';


const BACKEND_URL = 'http://IP:5000';

const POLL_INTERVAL_MS = 4000;

type MatchStatus =
  | { status: 'MATCHED'; game_id: number; location_id: number; via?: string; scheduled_time?: string }
  | { status: 'SEARCHING' | 'PROVISIONAL'; request_id?: number; players_found: number; players_needed: number;
      max_players?: number; candidate_locations: number; notice_deadline: string | null;
      time_window?: { start: string; end: string }; window_start?: string; window_end?: string }
  | { status: 'EXPIRED'; reason?: string }
  | { status: 'CANCELLED' }
  | { error: string };

export default function MatchStatusScreen() {
  const router = useRouter();
  const { request_id, initial } = useLocalSearchParams<{ request_id?: string; initial?: string }>();

  const [state, setState] = useState<MatchStatus | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickRef      = useRef<ReturnType<typeof setInterval> | null>(null);

  const status = state && 'status' in state ? state.status : undefined;
  const isTerminal = status === 'MATCHED' || status === 'EXPIRED' || status === 'CANCELLED';

  // ── Reset local state whenever the route params change ─────────────────
  // Without this, navigating to /match_status a SECOND time (e.g. after
  // starting a new search) can reuse the same screen instance and keep
  // showing the PREVIOUS search's terminal status (e.g. CANCELLED),
  // which then blocks the polling effect below from ever starting for
  // the new request_id.
  useEffect(() => {
    if (initial) {
      try { setState(JSON.parse(initial)); } catch { setState(null); }
    } else {
      setState(null);
    }
  }, [request_id, initial]);

  // ── Poll the backend while waiting ──────────────────────────────────────
  useEffect(() => {
    if (!request_id || isTerminal) return;

    const poll = async () => {
      try {
        const res  = await fetch(`${API_BASE}/api/matchmake/${request_id}`);
        const data = await res.json();
        setState(data);
      } catch {
        // transient network hiccup — keep polling, don't surface an error
      }
    };

    poll();
    intervalRef.current = setInterval(poll, POLL_INTERVAL_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [request_id, isTerminal]);

  // ── Live countdown clock ────────────────────────────────────────────────
  useEffect(() => {
    tickRef.current = setInterval(() => setNow(Date.now()), 1000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, []);

  useEffect(() => {
    if (isTerminal) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (tickRef.current) clearInterval(tickRef.current);
    }
  }, [isTerminal]);

  const handleCancel = () => {
    if (!request_id) { router.replace('/home'); return; }
    Alert.alert('Cancel search?', 'You\'ll stop waiting for a match.', [
      { text: 'Keep searching', style: 'cancel' },
      {
        text: 'Cancel', style: 'destructive',
        onPress: async () => {
          try {
            const res  = await fetch(`${API_BASE}/api/matchmake/${request_id}`, { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              // Don't navigate away on a failed cancel — the pool is
              // still active server-side, staying here keeps the UI
              // truthful about that instead of pretending it worked.
              Alert.alert('Could not cancel', data.error ?? `Server error ${res.status}`);
              return;
            }
            setState({ status: 'CANCELLED' });
            router.replace('/home');
          } catch {
            Alert.alert('Network error', 'Could not reach the server to cancel. Please try again.');
          }
        },
      },
    ]);
  };

  if (!state) {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.centerFill}><ActivityIndicator color="#F4C430" size="large" /></View>
      </SafeAreaView>
    );
  }

  if ('error' in state) {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.centerFill}>
          <Text style={s.emptyIcon}>⚠️</Text>
          <Text style={s.emptyTitle}>Something went wrong</Text>
          <Text style={s.emptySub}>{state.error}</Text>
          <Pressable style={s.primaryBtn} onPress={() => router.replace('/request_match')}>
            <Text style={s.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ── MATCHED ───────────────────────────────────────────────────────────────
  if (state.status === 'MATCHED') {
    return (
      <SafeAreaView style={s.safe}>
        <ScrollView contentContainerStyle={s.scroll}>
          <View style={s.matchedHero}>
            <Text style={s.matchedIcon}>🎉</Text>
            <Text style={s.matchedTitle}>You’re In!</Text>
            <Text style={s.matchedSub}>
              {state.via === 'existing_manual_game'
                ? 'We found you an open game.'
                : state.via === 'existing_generated_game'
                ? 'We slotted you into a forming game.'
                : 'Your matchmaking pool has locked in a venue.'}
            </Text>
          </View>

          <View style={s.card}>
            <InfoRow label="Game ID" value={`#${state.game_id}`} />
            <Divider />
            <InfoRow label="Venue ID" value={`#${state.location_id}`} />
            {state.scheduled_time && (
              <>
                <Divider />
                <InfoRow label="Scheduled" value={new Date(state.scheduled_time).toLocaleString('en-US', {
                  weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
                })} />
              </>
            )}
          </View>

          <Pressable style={s.primaryBtn} onPress={() => router.replace('/home')}>
            <Text style={s.primaryBtnText}>Done</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── EXPIRED ───────────────────────────────────────────────────────────────
  if (state.status === 'EXPIRED') {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.centerFill}>
          <Text style={s.emptyIcon}>⏱️</Text>
          <Text style={s.emptyTitle}>No Match Found</Text>
          <Text style={s.emptySub}>
            {state.reason ?? 'We couldn\'t find enough compatible players before your notice deadline.'}
          </Text>
          <Pressable style={s.primaryBtn} onPress={() => router.replace('/request_match')}>
            <Text style={s.primaryBtnText}>Try Again</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ── CANCELLED ─────────────────────────────────────────────────────────────
  if (state.status === 'CANCELLED') {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.centerFill}>
          <Text style={s.emptyIcon}>✕</Text>
          <Text style={s.emptyTitle}>Search Cancelled</Text>
          <Pressable style={s.primaryBtn} onPress={() => router.replace('/home')}>
            <Text style={s.primaryBtnText}>Back to Home</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ── SEARCHING / PROVISIONAL ──────────────────────────────────────────────
  const found  = state.players_found ?? 0;
  const needed = state.players_needed ?? 0;
  const max    = state.max_players ?? needed;
  const progress = max > 0 ? Math.min(found / max, 1) : 0;

  const deadline = state.notice_deadline ? new Date(state.notice_deadline).getTime() : null;
  const msLeft    = deadline ? deadline - now : null;
  const countdown = msLeft !== null && msLeft > 0 ? formatCountdown(msLeft) : null;

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.scroll}>

        <View style={s.header}>
          <View style={s.pulseWrap}>
            <ActivityIndicator color="#F4C430" size="small" />
            <Text style={s.pulseLabel}>
              {state.status === 'PROVISIONAL' ? 'GAME FORMING' : 'SEARCHING'}
            </Text>
          </View>
          <Text style={s.title}>
            {state.status === 'PROVISIONAL' ? 'Almost There' : 'Finding Your Match'}
          </Text>
        </View>

        {/* Players progress */}
        <View style={s.card}>
          <Text style={s.cardLabel}>PLAYERS</Text>
          <View style={s.progressRow}>
            <Text style={s.progressBig}>{found}</Text>
            <Text style={s.progressSlash}> / {max}</Text>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={s.progressHint}>
            {found >= needed
              ? `Minimum reached (${needed}) — could lock in any time`
              : `Need ${needed - found} more to reach minimum (${needed})`}
          </Text>
        </View>

        {/* Candidate venues */}
        <View style={s.card}>
          <Text style={s.cardLabel}>CANDIDATE VENUES</Text>
          <Text style={s.venueCount}>{state.candidate_locations}</Text>
          <Text style={s.progressHint}>reachable within your travel range</Text>
        </View>

        {/* Countdown to notice deadline */}
        {countdown && (
          <View style={[s.card, s.countdownCard]}>
            <Text style={s.cardLabel}>VENUE LOCKS IN</Text>
            <Text style={s.countdownText}>{countdown}</Text>
            <Text style={s.progressHint}>We’re still improving your match until then.</Text>
          </View>
        )}

        <Pressable style={s.cancelBtn} onPress={handleCancel}>
          <Text style={s.cancelBtnText}>Cancel Search</Text>
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  );
}
function Divider() { return <View style={s.divider} />; }

const DARK = '#0D0D0D'; const CARD = '#1C1C1E'; const GREY = '#6B7280';
const BORDER = '#2C2C2E'; const GOLD = '#F4C430'; const GREEN = '#34A853'; const RED = '#EA4335';

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 16, paddingBottom: 48 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },

  header: { gap: 10, marginBottom: 4 },
  pulseWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pulseLabel: { color: GOLD, fontSize: 11, letterSpacing: 2, fontWeight: '800' },
  title: { fontSize: 32, fontWeight: '900', color: '#FFF', letterSpacing: -0.5 },

  card: {
    backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER,
    padding: 18, gap: 6,
  },
  cardLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },

  progressRow: { flexDirection: 'row', alignItems: 'baseline' },
  progressBig:   { fontSize: 40, fontWeight: '900', color: '#FFF' },
  progressSlash: { fontSize: 20, fontWeight: '700', color: GREY },
  progressTrack: { height: 8, backgroundColor: '#2C2C2E', borderRadius: 4, overflow: 'hidden', marginTop: 4 },
  progressFill:  { height: '100%', backgroundColor: GREEN, borderRadius: 4 },
  progressHint:  { color: GREY, fontSize: 12, marginTop: 4 },

  venueCount: { fontSize: 32, fontWeight: '900', color: '#FFF' },

  countdownCard: { borderColor: GOLD + '55' },
  countdownText: { fontSize: 28, fontWeight: '900', color: GOLD, letterSpacing: -0.5 },

  cancelBtn: {
    backgroundColor: 'transparent', borderRadius: 12, borderWidth: 1, borderColor: RED + '55',
    paddingVertical: 14, alignItems: 'center', marginTop: 8,
  },
  cancelBtnText: { color: RED, fontWeight: '700', fontSize: 14 },

  matchedHero: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  matchedIcon: { fontSize: 48 },
  matchedTitle: { fontSize: 32, fontWeight: '900', color: '#FFF' },
  matchedSub:  { fontSize: 14, color: GREY, textAlign: 'center' },

  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  infoLabel: { color: GREY, fontSize: 13 },
  infoValue: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  divider:   { height: 1, backgroundColor: BORDER, marginVertical: 8 },

  primaryBtn: { backgroundColor: GOLD, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  primaryBtnText: { color: '#000', fontWeight: '900', fontSize: 16 },

  emptyIcon:  { fontSize: 48 },
  emptyTitle: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  emptySub:   { color: GREY, fontSize: 14, textAlign: 'center', lineHeight: 20 },
});