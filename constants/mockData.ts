export type SportType = 'Basketball' | 'Soccer' | 'Tennis' | 'Volleyball';
export type SkillLevel = 'Casual' | 'Intermediate' | 'Competitive';
export type Timeframe = 'Today' | 'This Week';

export const SPORT_COLORS: Record<SportType, { main: string; light: string }> = {
  Basketball: { main: '#EA580C', light: '#FFF7ED' },
  Soccer: { main: '#059669', light: '#ECFDF5' },
  Tennis: { main: '#4F46E5', light: '#EEF2FF' },
  Volleyball: { main: '#0284C7', light: '#F0F9FF' },
};

const DEFAULT_SPORT_COLOR = { main: '#374151', light: '#F3F4F6' };

/** Safe colour lookup that also works for sports outside SPORT_COLORS. */
export function sportColors(sport: string): { main: string; light: string } {
  return SPORT_COLORS[sport as SportType] ?? DEFAULT_SPORT_COLOR;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  sports: SportType[];
  distance: string;
}

export interface Game {
  id: string;
  title: string;
  // Backend games can be any sport the server knows, not just the four mock ones.
  sport: SportType | string;
  // Set for games that came from the Flask backend (games.game_id).
  serverId?: number;
  locationName: string;
  courtNotes: string;
  time: string;
  timeframe: Timeframe;
  playersJoined: number;
  maxPlayers: number;
  skillLevel: SkillLevel;
  skillNotes: string;
  roster: string[];
  joined?: boolean;
  waitlisted?: boolean;
  waitlistCount: number;
  weatherNote?: string;
}

export interface UserSport {
  sport: SportType;
  skillLevel: 'Beginner' | 'Intermediate' | 'Advanced';
}

export interface UserProfile {
  name: string;
  username: string;
  gamesPlayed: number;
  sports: UserSport[];
}

export const MOCK_USER: UserProfile = {
  name: 'Alex Rivera',
  username: '@arivera',
  gamesPlayed: 18,
  sports: [
    { sport: 'Basketball', skillLevel: 'Intermediate' },
    { sport: 'Soccer', skillLevel: 'Beginner' },
    { sport: 'Tennis', skillLevel: 'Advanced' },
  ],
};

export const MOCK_GAMES: Game[] = [
  {
    id: '1',
    title: '5v5 Full Court Run',
    sport: 'Basketball',
    locationName: 'RIMAC Main Gym',
    courtNotes: 'Court 2 (far side near the bleachers). Bring a light and dark shirt.',
    time: 'Today • 6:00 PM',
    timeframe: 'Today',
    playersJoined: 7,
    maxPlayers: 10,
    skillLevel: 'Intermediate',
    skillNotes: 'Games to 15 by 1s and 2s, win by 2. Good pace, call your own fouls.',
    roster: ['Marcus T.', 'Devon K.', 'Samira P.', 'Jordan L.', 'Chris W.', 'Toby N.', 'Elena R.'],
    joined: false,
    waitlisted: false,
    waitlistCount: 0,
  },
  {
    id: '2',
    title: 'Evening 7v7 Pickup',
    sport: 'Soccer',
    locationName: 'North Field Turf',
    courtNotes: 'South half of the turf field. Pop-up goals are already set up.',
    time: 'Today • 7:30 PM',
    timeframe: 'Today',
    playersJoined: 13,
    maxPlayers: 14,
    skillLevel: 'Casual',
    skillNotes: 'Friendly pace, no slide tackling. Turf shoes or cleats recommended.',
    roster: [
      'Alex Rivera',
      'Mateo G.',
      'Priya S.',
      'Liam B.',
      'Chloe D.',
      'Noah H.',
      'Kian V.',
      'Maya C.',
      'Lucas F.',
      'Zoe M.',
      'Owen R.',
      'Nadia K.',
      'Ben J.',
    ],
    joined: true,
    waitlisted: false,
    waitlistCount: 0,
    weatherNote: 'Clear • 61°F • Light breeze (7 mph)',
  },
  {
    id: '3',
    title: 'Doubles Rally Session',
    sport: 'Tennis',
    locationName: 'East Courts #3',
    courtNotes: 'Court 3 by the water fountain. Fresh can of balls provided.',
    time: 'Tomorrow • 5:00 PM',
    timeframe: 'This Week',
    playersJoined: 4,
    maxPlayers: 4,
    skillLevel: 'Competitive',
    skillNotes: 'NTRP 3.5+ preferred. Playing two full sets with a 10-point tiebreak.',
    roster: ['Hannah Y.', 'Victor M.', 'Grace L.', 'Daniel P.'],
    joined: false,
    waitlisted: false,
    waitlistCount: 2,
    weatherNote: 'Breezy (14 mph) • Chance of light drizzle after 6:30 PM',
  },
  {
    id: '4',
    title: '6v6 Open Net Scrimmage',
    sport: 'Volleyball',
    locationName: 'RIMAC Aux Gym',
    courtNotes: 'Net B. Rotating setters, warmups start 10 minutes early.',
    time: 'Thu • 6:30 PM',
    timeframe: 'This Week',
    playersJoined: 9,
    maxPlayers: 12,
    skillLevel: 'Intermediate',
    skillNotes: 'Consistent serves and 3-touch rallies encouraged.',
    roster: ['Sienna K.', 'Andre M.', 'Tess W.', 'Leo Q.', 'Mina H.', 'Ryan D.', 'Gabe S.', 'Clara B.', 'Jules T.'],
    joined: false,
    waitlisted: false,
    waitlistCount: 0,
  },
];

export const MOCK_LOCATIONS: Location[] = [
  {
    id: 'loc-1',
    name: 'RIMAC Main Gym',
    address: '9730 Hopkins Dr',
    sports: ['Basketball', 'Volleyball'],
    distance: '0.4 mi',
  },
  {
    id: 'loc-2',
    name: 'North Field Turf',
    address: '9500 Gilman Dr',
    sports: ['Soccer'],
    distance: '0.7 mi',
  },
  {
    id: 'loc-3',
    name: 'East Courts',
    address: '9450 Regents Rd',
    sports: ['Tennis', 'Basketball'],
    distance: '1.1 mi',
  },
];