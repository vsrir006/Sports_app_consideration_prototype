import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, type ColorValue } from 'react-native';

import { HapticTab } from '@/components/haptic-tab';

type IconName = keyof typeof Ionicons.glyphMap;

const tabIcon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };

// Screens from the backend-connected flows. They draw their own headers and
// are reached from buttons in the main tabs, so they stay out of the tab bar.
const HIDDEN = { href: null, headerShown: false, tabBarStyle: { display: 'none' as const } };

export default function TabLayout() {
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#059669',
        tabBarInactiveTintColor: '#6B7280',
        tabBarButton: HapticTab,
        headerTitleAlign: 'center',
        headerLeft: () => (
          <Pressable
            onPress={() => router.replace('/')}
            style={({ pressed }) => [styles.logoBtn, pressed && styles.logoBtnPressed]}
          >
            <Text style={styles.logoText}>Pick &apos;N&apos; Go</Text>
          </Pressable>
        ),
      }}
    >
      {/* Main tabs (front-end-new design and order) */}
      <Tabs.Screen name="index"     options={{ title: 'Games',     tabBarIcon: tabIcon('basketball-outline') }} />
      <Tabs.Screen name="locations" options={{ title: 'Locations', tabBarIcon: tabIcon('map-outline') }} />
      <Tabs.Screen name="create"    options={{ title: 'Host',      tabBarIcon: tabIcon('add-circle-outline') }} />
      <Tabs.Screen name="profile"   options={{ title: 'Profile',   tabBarIcon: tabIcon('person-outline') }} />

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

const styles = StyleSheet.create({
  logoBtn: {
    marginLeft: 14,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  logoBtnPressed: { opacity: 0.85 },
  logoText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14, letterSpacing: 0.3 },
});
