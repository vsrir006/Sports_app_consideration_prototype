import { Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: { display: 'none' },
      }}>

      <Tabs.Screen name="index"    options={{ title: 'Welcome',     tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill"         color={color as string} /> }} />
      <Tabs.Screen name="signup"   options={{ title: 'Sign Up',     href: null, tabBarIcon: ({ color }) => <IconSymbol size={28} name="person.badge.plus"   color={color as string} /> }} />
      <Tabs.Screen name="home"     options={{ title: 'Home',        href: null, tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill"          color={color as string} /> }} />
      <Tabs.Screen name="profile"  options={{ title: 'Profile',     href: null, tabBarIcon: ({ color }) => <IconSymbol size={28} name="person.fill"         color={color as string} /> }} />
      <Tabs.Screen name="find_games"   options={{ title: 'Find Game',  href: null, tabBarIcon: ({ color }) => <IconSymbol size={28} name="magnifyingglass"  color={color as string} /> }} />
      <Tabs.Screen name="add_sport"    options={{ title: 'Add Sport',  href: null, tabBarIcon: ({ color }) => <IconSymbol size={28} name="plus.circle.fill" color={color as string} /> }} />
      <Tabs.Screen name="game_results" options={{ title: 'Results',    href: null, tabBarIcon: ({ color }) => <IconSymbol size={28} name="list.bullet"      color={color as string} /> }} />
      <Tabs.Screen name="create_game"      options={{ title: 'Create Game',      href: null }} />
      <Tabs.Screen name="join_game"        options={{ title: 'Join Game',        href: null }} />
      <Tabs.Screen name="request_match"     options={{ title: 'Let us find you games', href: null }} />
      <Tabs.Screen name="match_status"      options={{ title: 'Match Status',      href: null }} />
      <Tabs.Screen name="find_game_results" options={{ title: 'Games Near You',    href: null }} />
    </Tabs>
  );
}