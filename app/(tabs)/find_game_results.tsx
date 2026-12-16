import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { API_BASE } from '@/constants/api';


type Game = {
  game_id:         number;
  game_name:       string;
  game_sport:      string;
  host_username:   string;
  scheduled_time:  string;
  max_players:     number;
  player_uids:     string[];
  player_usernames:string[];
  average_rating:  number | null;
  status:          string;
  is_rated:        boolean;
  is_private:      boolean;
  rating_restricted:    boolean;
  minimum_rating:  number | null;
  maximum_rating:  number | null;
  join_requires_approval: boolean;
  location_id:     number;
  location_lat_lng:string[];
  // Joined from Location
  place_name?:     string;
  distance_m?:     number;
  is_matchmade?: boolean;
};

type Profile = { uid: string; username: string; rating?: number };

export default function FindGameResultsScreen() {
  const router = useRouter();
  const { games, radius, sport, lat, lng } = useLocalSearchParams<{
    games: string; radius: string; sport: string; lat: string; lng: string;
  }>();

  const incomingGames: Game[] = useMemo(() => {
    try { return JSON.parse(games ?? '[]'); }
    catch { return []; }
  }, [games]);

  const [gameList, setGameList]     = useState<Game[]>([]);
  const [profile, setProfile]       = useState<Profile | null>(null);
  const [joiningId, setJoiningId]   = useState<number | null>(null);
  const [cachedMeta, setCachedMeta] = useState({ radius, sport, lat, lng });

  useEffect(() => {
    AsyncStorage.getItem('player_profile').then(raw => {
      if (raw) setProfile(JSON.parse(raw));
    });

    if (incomingGames.length > 0) {
      setGameList(incomingGames);
      setCachedMeta({ radius, sport, lat, lng });
      AsyncStorage.setItem('last_game_results', JSON.stringify({
        games: incomingGames, radius, sport, lat, lng,
      }));
    }
    else {
      AsyncStorage.removeItem('last_game_results');
    }
  }, [games]);

  useFocusEffect(
    useCallback(() => {
      const cameFromSearch =
        games !== undefined &&
        radius !== undefined &&
        sport !== undefined;

      if (!cameFromSearch) {
        AsyncStorage.getItem('last_game_results').then(raw => {
          if (raw) {
            const cached = JSON.parse(raw);
            setGameList(cached.games ?? []);
            setCachedMeta({
              radius: cached.radius, sport: cached.sport,
              lat: cached.lat, lng: cached.lng,
            });
          }
        });
      }
    }, [])
  );

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit',
      });
    } catch { return iso; }
  };

  const spotsLeft = (g: Game) =>
    (g.max_players ?? 0) - (g.player_uids?.length ?? 0);

  const spotsColor = (g: Game) => {
    const left = spotsLeft(g);
    if (left <= 1) return '#EA4335';
    if (left <= 3) return '#FBBC04';
    return '#34A853';
  };

  const handleJoin = async (game: Game) => {
    if (!profile) {
      Alert.alert('Not signed in', 'Please create an account to join games.');
      return;
    }

    // Already in game
    if (game.player_uids?.includes(profile.uid)) {
      Alert.alert('Already joined', 'You are already in this game.');
      return;
    }

    // Rating check
    if (game.rating_restricted) {
      const r = profile.rating ?? 700;
      if (game.minimum_rating && r < game.minimum_rating) {
        Alert.alert('Rating too low', `Minimum rating: ${game.minimum_rating}`);
        return;
      }
      if (game.maximum_rating && r > game.maximum_rating) {
        Alert.alert('Rating too high', `Maximum rating: ${game.maximum_rating}`);
        return;
      }
    }

    const confirmMsg = game.join_requires_approval
      ? 'Send a join request to the host?'
      : `Join "${game.game_name}"?`;

    Alert.alert('Join Game', confirmMsg, [
      { text: 'Cancel', style: 'cancel' },
      { text: game.join_requires_approval ? 'Request' : 'Join', onPress: () => doJoin(game) },
    ]);
  };

  const doJoin = async (game: Game) => {
    if (!profile) return;
    setJoiningId(game.game_id);
    try {
      const res = await fetch(`${API_BASE}/api/games/${game.game_id}/join`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player_uid:      profile.uid,
          player_username: profile.username,
          player_rating:   profile.rating ?? 700,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);

      Alert.alert(
        game.join_requires_approval ? 'Request sent!' : 'Joined! 🎉',
        game.game_name,
      );

      // Update list locally
      setGameList(prev => prev.map(g =>
        g.game_id === game.game_id
          ? { ...g, player_uids: [...(g.player_uids ?? []), profile.uid],
                    player_usernames: [...(g.player_usernames ?? []), profile.username] }
          : g
      ));
    } catch (err: any) {
      Alert.alert('Failed', err.message ?? 'Unknown error');
    } finally {
      setJoiningId(null);
    }
  };

  const handleNewSearch = async () => {
    await AsyncStorage.removeItem('last_game_results');
    router.replace('/join_game');
  };

  return (
    <SafeAreaView style={s.safe}>

      {/* Header */}
      <View style={s.headerBar}>
        <Pressable onPress={handleNewSearch} style={s.backBtn}>
          <Text style={s.backBtnText}>←</Text>
        </Pressable>
        <View style={s.headerMid}>
          <Text style={s.headerTitle}>
            {cachedMeta.sport || 'All Sports'}
          </Text>
          <Text style={s.headerSub}>within {cachedMeta.radius} mi</Text>
        </View>
        <View style={s.countBadge}>
          <Text style={s.countBadgeText}>{gameList.length}</Text>
        </View>
      </View>

      {gameList.length === 0 ? (
        <View style={s.empty}>
          <Text style={s.emptyIcon}>🏟️</Text>
          <Text style={s.emptyTitle}>No games nearby</Text>
          <Text style={s.emptySub}>Try a wider radius or a different sport.</Text>
          <Pressable style={s.retryBtn} onPress={handleNewSearch}>
            <Text style={s.retryBtnText}>New Search</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.list}>
          {gameList.map((game) => {
            const left     = spotsLeft(game);
            const sc       = spotsColor(game);
            const inGame   = profile && game.player_uids?.includes(profile.uid);
            const isFull   = game.status === 'full' || left <= 0;
            const joining  = joiningId === game.game_id;

            return (
              <View key={game.game_id} style={s.card}>

                {/* Top row */}
                <View style={s.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.gameName} numberOfLines={1}>{game.game_name}</Text>
                    <Text style={s.gameHost}>hosted by @{game.host_username}</Text>
                  </View>
                  <View style={[s.sportBadge]}>
                    <Text style={s.sportBadgeText}>{game.game_sport}</Text>
                  </View>
                </View>

                {/* Venue & time */}
                {game.place_name && (
                  <Text style={s.metaRow}>📍  {game.place_name}</Text>
                )}
                <Text style={s.metaRow}>🕐  {formatTime(game.scheduled_time)}</Text>

                {/* Spots + rating */}
                <View style={s.statsRow}>
                  <View style={s.statPill}>
                    <Text style={[s.statNum, { color: sc }]}>{left}</Text>
                    <Text style={s.statLabel}> spots left</Text>
                  </View>
                  {game.average_rating != null && (
                    <View style={s.statPill}>
                      <Text style={s.statNum}>{Number(game.average_rating).toFixed(0)}</Text>
                      <Text style={s.statLabel}> avg rating</Text>
                    </View>
                  )}
                  {game.rating_restricted && (
                    <View style={s.statPill}>
                      <Text style={s.statLabel}>
                        {game.minimum_rating}–{game.maximum_rating}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Tags */}
                <View style={s.tagRow}>
                  {game.is_rated   && <Tag label="RATED"    color="#1A73E8" />}
                  {game.is_private && <Tag label="PRIVATE"  color="#6B7280" />}
                  {game.join_requires_approval && <Tag label="APPROVAL" color="#FBBC04" />}
                  {game.is_matchmade && <Tag label="MATCHMADE" color="#EA4335" />}
                </View>

                {/* Join button */}
                <Pressable
                  style={({ pressed }) => [
                    s.joinBtn,
                    inGame  && s.joinBtnAlready,
                    isFull  && s.joinBtnFull,
                    pressed && s.pressed,
                  ]}
                  onPress={() => handleJoin(game)}
                  disabled={!!inGame || isFull || joining}
                >
                  {joining
                    ? <ActivityIndicator color="#FFF" size="small" />
                    : <Text style={s.joinBtnText}>
                        {inGame ? '✓ Joined' : isFull ? 'Full' :
                         game.join_requires_approval ? 'Request to Join' : 'Join Game'}
                      </Text>
                  }
                </Pressable>

              </View>
            );
          })}

          <Pressable style={s.newSearchBtn} onPress={handleNewSearch}>
            <Text style={s.newSearchBtnText}>← New Search</Text>
          </Pressable>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Tag({ label, color }: { label: string; color: string }) {
  return (
    <View style={[s.tag, { borderColor: color + '66', backgroundColor: color + '18' }]}>
      <Text style={[s.tagText, { color }]}>{label}</Text>
    </View>
  );
}

const DARK = '#0D0D0D'; const CARD = '#1C1C1E'; const GREY = '#6B7280';
const BORDER = '#2C2C2E'; const BRAND = '#1A73E8'; const GREEN = '#34A853';

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DARK },

  headerBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: BORDER, gap: 12,
  },
  backBtn:      { padding: 4 },
  backBtnText:  { color: '#FFF', fontSize: 22 },
  headerMid:    { flex: 1 },
  headerTitle:  { color: '#FFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  headerSub:    { color: GREY, fontSize: 12 },
  countBadge: {
    backgroundColor: BRAND, borderRadius: 20, minWidth: 32, height: 32,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  countBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 14 },

  list: { padding: 16, gap: 12, paddingBottom: 48 },

  card: {
    backgroundColor: CARD, borderRadius: 16, borderWidth: 1,
    borderColor: BORDER, padding: 16, gap: 8,
  },
  cardTop:       { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  gameName:      { color: '#FFF', fontSize: 17, fontWeight: '800' },
  gameHost:      { color: GREY, fontSize: 12, marginTop: 2 },
  sportBadge: {
    backgroundColor: BRAND + '22', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: BRAND + '44',
  },
  sportBadgeText: { color: BRAND, fontSize: 11, fontWeight: '700' },

  metaRow:   { color: GREY, fontSize: 13 },
  statsRow:  { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  statPill: {
    flexDirection: 'row', alignItems: 'baseline',
    backgroundColor: '#0D0D0D', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: BORDER,
  },
  statNum:   { color: '#FFF', fontSize: 16, fontWeight: '800' },
  statLabel: { color: GREY, fontSize: 12 },

  tagRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: { borderRadius: 6, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 3 },
  tagText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },

  joinBtn: {
    backgroundColor: GREEN, borderRadius: 12,
    paddingVertical: 13, alignItems: 'center', marginTop: 4,
  },
  joinBtnAlready: { backgroundColor: '#2C2C2E' },
  joinBtnFull:    { backgroundColor: '#333', opacity: 0.6 },
  joinBtnText:    { color: '#000', fontWeight: '800', fontSize: 15 },
  pressed:        { opacity: 0.8, transform: [{ scale: 0.98 }] },

  newSearchBtn: {
    backgroundColor: CARD, borderRadius: 12, borderWidth: 1, borderColor: BRAND,
    paddingVertical: 14, alignItems: 'center', marginTop: 4,
  },
  newSearchBtnText: { color: BRAND, fontWeight: '700', fontSize: 15 },

  empty: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 40, gap: 12,
  },
  emptyIcon:  { fontSize: 48 },
  emptyTitle: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  emptySub:   { color: GREY, fontSize: 14, textAlign: 'center' },
  retryBtn: {
    marginTop: 8, backgroundColor: BRAND, borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 24,
  },
  retryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
});