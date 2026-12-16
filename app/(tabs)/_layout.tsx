import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { HapticTab } from '@/components/haptic-tab';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type IconName = keyof typeof Ionicons.glyphMap;

const tabIcon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };

// Screens from the backend-connected flows. They draw their own headers and
// are reached from buttons in the main tabs, so they stay out of the tab bar.
const HIDDEN = { href: null, headerShown: false, tabBarStyle: { display: 'none' as const } };

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
        tabBarButton: HapticTab,
      }}>
      {/* Main tabs (new front-end) */}
      <Tabs.Screen name="index"     options={{ title: 'Games',   tabBarIcon: tabIcon('basketball-outline') }} />
      <Tabs.Screen name="create"    options={{ title: 'Host',    tabBarIcon: tabIcon('add-circle-outline') }} />
      <Tabs.Screen name="locations" options={{ title: 'Venues',  tabBarIcon: tabIcon('location-outline') }} />
      <Tabs.Screen name="profile"   options={{ title: 'Profile', tabBarIcon: tabIcon('person-outline') }} />

      {/* Backend flows */}
      <Tabs.Screen name="signup"            options={{ ...HIDDEN, title: 'Sign Up' }} />
      <Tabs.Screen name="add_sport"         options={{ ...HIDDEN, title: 'Add Sport' }} />
      <Tabs.Screen name="find_games"        options={{ ...HIDDEN, title: 'Find Venues' }} />
      <Tabs.Screen name="game_results"      options={{ ...HIDDEN, title: 'Venues' }} />
      <Tabs.Screen name="create_game"       options={{ ...HIDDEN, title: 'Create Game' }} />
      <Tabs.Screen name="join_game"         options={{ ...HIDDEN, title: 'Join Game' }} />
      <Tabs.Screen name="find_game_results" options={{ ...HIDDEN, title: 'Games Near You' }} />
      <Tabs.Screen name="request_match"     options={{ ...HIDDEN, title: 'Find Me a Game' }} />
      <Tabs.Screen name="match_status"      options={{ ...HIDDEN, title: 'Match Status' }} />
      <Tabs.Screen name="venue_map"         options={{ ...HIDDEN, title: 'Venue Map' }} />
    </Tabs>
  );
}