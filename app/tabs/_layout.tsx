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
        tabBarStyle: { display: 'none' }, // hide tab bar on auth screens
      }}>

      {/* ── Auth / landing screen ── */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Welcome',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="house.fill" color={color as string} />
          ),
        }}
      />

      {/* ── Login tab ── */}
      <Tabs.Screen
        name="login"
        options={{
          title: 'Login',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="lock.fill" color={color as string} />
          ),
        }}
      />

      {/* ── Sign-up tab ── */}
      <Tabs.Screen
        name="signup"
        options={{
          title: 'Sign Up',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="person.badge.plus" color={color as string} />
          ),
        }}
      />

      {/* ── Guest / main-app tab ── */}
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarStyle: { display: 'flex' },
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="house.fill" color={color as string} />
          ),
        }}
      />

      {/* ── Find Game ── */}
      <Tabs.Screen
        name="find_games"
        options={{
          title: 'Find Game',
          href: null, // hides from tab bar, navigated to programmatically
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="magnifyingglass" color={color as string} />
          ),
        }}
      />

      {/* ── Add Sport ── */}
      <Tabs.Screen
        name="add-sport"
        options={{
          title: 'Add Sport',
          href: null,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="plus.circle.fill" color={color as string} />
          ),
        }}
      />

      {/* ── Game Results ── */}
      <Tabs.Screen
        name="game-results"
        options={{
          title: 'Results',
          href: null,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="list.bullet" color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}