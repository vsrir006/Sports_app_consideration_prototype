import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

export default function TabLayout() {
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#059669',
        tabBarInactiveTintColor: '#6B7280',
        headerTitleAlign: 'center',
        headerLeft: () => (
          <Pressable
            onPress={() => router.replace('/(tabs)/home')}
            style={({ pressed }) => [
              styles.logoBtn,
              pressed && styles.logoBtnPressed,
            ]}
          >
            <Text style={styles.logoText}>Pick 'N' Go</Text>
          </Pressable>
        ),
      }}
    >
      {/* Visible Tabs */}
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="find_games"
        options={{
          title: 'Games',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="basketball-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="create_game"
        options={{
          title: 'Host',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="add-circle-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />

      {/* Hidden Screens (still navigable, won't clutter the tab bar) */}
      <Tabs.Screen name="index" options={{ href: null, title: 'Welcome' }} />
      <Tabs.Screen name="signup" options={{ href: null, title: 'Sign Up' }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
      <Tabs.Screen name="add_sport" options={{ href: null, title: 'Add Sport' }} />
      <Tabs.Screen name="join_game" options={{ href: null, title: 'Join Game' }} />
      <Tabs.Screen name="game_results" options={{ href: null, title: 'Game Results' }} />
      <Tabs.Screen name="find_game_results" options={{ href: null, title: 'Results' }} />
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
  logoBtnPressed: {
    opacity: 0.85,
  },
  logoText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 0.3,
  },
});