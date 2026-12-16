import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { API_BASE } from '@/constants/api';
import { Game, MOCK_GAMES, MOCK_USER, SkillLevel } from '@/constants/mockData';

type NewGameInput = Omit<
  Game,
  'id' | 'playersJoined' | 'roster' | 'joined' | 'waitlisted' | 'waitlistCount'
>;

/** 'server' = games loaded from Flask; 'mock' = backend unreachable, showing demo data. */
export type GamesSource = 'loading' | 'server' | 'mock';

interface GamesContextValue {
  games: Game[];
  source: GamesSource;
  refresh: () => Promise<void>;
  toggleJoin: (id: string) => void;
  toggleWaitlist: (id: string) => void;
  addGame: (input: NewGameInput) => void;
}

type StoredProfile = { uid: string; username: string; name?: string; rating?: number };

// Shape returned by game_db._game_to_dict on the backend.
type ServerGame = {
  game_id: number;
  game_name: string;
  game_sport: string;
  scheduled_time: string | null;
  game_time?: string;
  max_players: number;
  player_uids: string[];
  player_usernames: string[];
  is_rated: boolean;
  rating_restricted: boolean;
  is_matchmade?: boolean;
  join_requires_approval?: boolean;
  place_name: string | null;
  host_username: string;
};

const SEARCH_RADIUS_MILES = 25;

async function loadProfile(): Promise<StoredProfile | null> {
  const raw = await AsyncStorage.getItem('player_profile');
  return raw ? (JSON.parse(raw) as StoredProfile) : null;
}

function formatWhen(iso: string | null): { time: string; timeframe: Game['timeframe'] } {
  if (!iso) return { time: 'Time TBD', timeframe: 'This Week' };
  const d = new Date(iso);
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = isToday ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return { time: `${day} • ${clock}`, timeframe: isToday ? 'Today' : 'This Week' };
}

function toUiGame(g: ServerGame, myUid?: string): Game {
  const { time, timeframe } = formatWhen(g.scheduled_time);
  const skillLevel: SkillLevel = g.rating_restricted ? 'Competitive' : g.is_rated ? 'Intermediate' : 'Casual';
  return {
    id: `server-${g.game_id}`,
    serverId: g.game_id,
    title: g.game_name,
    sport: g.game_sport,
    locationName: g.place_name ?? 'Location TBD',
    courtNotes: `Hosted by @${g.host_username}${g.join_requires_approval ? ' • host approval required' : ''}`,
    time,
    timeframe,
    playersJoined: g.player_uids?.length ?? 0,
    maxPlayers: g.max_players,
    skillLevel,
    skillNotes: `${g.is_rated ? 'Rated' : 'Unrated'} game${g.is_matchmade ? ' • created by matchmaking' : ''}.`,
    roster: g.player_usernames ?? [],
    joined: !!myUid && (g.player_uids ?? []).includes(myUid),
    waitlisted: false,
    waitlistCount: 0,
  };
}

const GamesContext = createContext<GamesContextValue | null>(null);

export function GamesProvider({ children }: { children: React.ReactNode }) {
  const [games, setGames] = useState<Game[]>([]);
  const [source, setSource] = useState<GamesSource>('loading');

  const refresh = useCallback(async () => {
    try {
      const profile = await loadProfile();
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Location permission denied');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const params = new URLSearchParams({
        latitude: String(pos.coords.latitude),
        longitude: String(pos.coords.longitude),
        radius: String(SEARCH_RADIUS_MILES),
      });
      const res = await fetch(`${API_BASE}/api/games/nearby?${params}`);
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      const data = (await res.json()) as { games: ServerGame[] };
      setGames(data.games.map((g) => toUiGame(g, profile?.uid)));
      setSource('server');
    } catch {
      // Backend not running / unreachable / no location: keep the new UI usable with demo data.
      setGames(MOCK_GAMES);
      setSource('mock');
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const applyLocalJoin = (id: string, name: string) => {
    setGames((prev) =>
      prev.map((game) => {
        if (game.id !== id) return game;
        const isJoining = !game.joined;
        if (isJoining && game.playersJoined >= game.maxPlayers) return game;
        const roster = isJoining
          ? [name, ...game.roster.filter((p) => p !== name)]
          : game.roster.filter((p) => p !== name);
        return {
          ...game,
          joined: isJoining,
          playersJoined: isJoining ? game.playersJoined + 1 : game.playersJoined - 1,
          roster,
        };
      })
    );
  };

  const toggleJoin = (id: string) => {
    const game = games.find((g) => g.id === id);
    if (!game) return;

    // Demo games: local-only, as in the original mock UI.
    if (game.serverId == null) {
      applyLocalJoin(id, MOCK_USER.name);
      return;
    }

    if (game.joined) {
      Alert.alert('Already joined', 'Leaving a game is not supported by the server yet.');
      return;
    }

    (async () => {
      const profile = await loadProfile();
      if (!profile) {
        Alert.alert('Sign up first', 'Create an account from the Profile tab to join games.');
        return;
      }
      try {
        const res = await fetch(`${API_BASE}/api/games/${game.serverId}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            player_uid: profile.uid,
            player_username: profile.username,
            player_rating: profile.rating ?? 700,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
        applyLocalJoin(id, profile.username);
      } catch (e: any) {
        Alert.alert('Could not join', e?.message ?? 'Server unreachable');
      }
    })();
  };

  // The backend has no waitlist yet, so this stays local.
  const toggleWaitlist = (id: string) => {
    setGames((prev) =>
      prev.map((game) => {
        if (game.id !== id) return game;
        const joiningWaitlist = !game.waitlisted;
        return {
          ...game,
          waitlisted: joiningWaitlist,
          waitlistCount: joiningWaitlist ? game.waitlistCount + 1 : Math.max(0, game.waitlistCount - 1),
        };
      })
    );
  };

  // Quick local post from the Host form. Real server games are created via the
  // "Book a real venue" flow (find_games -> game_results -> create_game).
  const addGame = (input: NewGameInput) => {
    const newGame: Game = {
      ...input,
      id: Date.now().toString(),
      playersJoined: 1,
      roster: [MOCK_USER.name],
      joined: true,
      waitlisted: false,
      waitlistCount: 0,
    };
    setGames((prev) => [newGame, ...prev]);
  };

  return (
    <GamesContext.Provider value={{ games, source, refresh, toggleJoin, toggleWaitlist, addGame }}>
      {children}
    </GamesContext.Provider>
  );
}

export function useGames() {
  const ctx = useContext(GamesContext);
  if (!ctx) throw new Error('useGames must be used within a GamesProvider');
  return ctx;
}
