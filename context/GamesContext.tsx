import React, { createContext, useContext, useState } from 'react';
import { Game, MOCK_GAMES, MOCK_USER } from '@/constants/mockData';

type NewGameInput = Omit<
  Game,
  'id' | 'playersJoined' | 'roster' | 'joined' | 'waitlisted' | 'waitlistCount'
>;

interface GamesContextValue {
  games: Game[];
  toggleJoin: (id: string) => void;
  toggleWaitlist: (id: string) => void;
  addGame: (input: NewGameInput) => void;
}

const GamesContext = createContext<GamesContextValue | null>(null);

export function GamesProvider({ children }: { children: React.ReactNode }) {
  const [games, setGames] = useState<Game[]>(MOCK_GAMES);

  const toggleJoin = (id: string) => {
    setGames((prev) =>
      prev.map((game) => {
        if (game.id !== id) return game;
        const isJoining = !game.joined;
        if (isJoining && game.playersJoined >= game.maxPlayers) return game;

        const updatedRoster = isJoining
          ? [MOCK_USER.name, ...game.roster.filter((p) => p !== MOCK_USER.name)]
          : game.roster.filter((p) => p !== MOCK_USER.name);

        return {
          ...game,
          joined: isJoining,
          playersJoined: isJoining ? game.playersJoined + 1 : game.playersJoined - 1,
          roster: updatedRoster,
        };
      })
    );
  };

  const toggleWaitlist = (id: string) => {
    setGames((prev) =>
      prev.map((game) => {
        if (game.id !== id) return game;
        const joiningWaitlist = !game.waitlisted;
        return {
          ...game,
          waitlisted: joiningWaitlist,
          waitlistCount: joiningWaitlist
            ? game.waitlistCount + 1
            : Math.max(0, game.waitlistCount - 1),
        };
      })
    );
  };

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
    <GamesContext.Provider value={{ games, toggleJoin, toggleWaitlist, addGame }}>
      {children}
    </GamesContext.Provider>
  );
}

export function useGames() {
  const ctx = useContext(GamesContext);
  if (!ctx) throw new Error('useGames must be used within a GamesProvider');
  return ctx;
}