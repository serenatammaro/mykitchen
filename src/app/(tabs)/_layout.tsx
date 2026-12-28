import { Tabs } from 'expo-router';
import React from 'react';

import { useApp } from '@/state/AppContext';
import { Icon } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function TabsLayout() {
  const theme = useTheme();
  const { t } = useApp();
  const icon = (name: string) => function TabIcon({ color, size }: { color: unknown; size: number }) {
    return <Icon name={name} color={String(color)} size={size} />;
  };
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border },
        headerStyle: { backgroundColor: theme.card },
        headerTintColor: theme.text,
        sceneStyle: { backgroundColor: theme.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.home, headerShown: false, tabBarIcon: icon('home-variant-outline') }} />
      <Tabs.Screen name="inventory" options={{ title: t.tabs.inventory, tabBarIcon: icon('fridge-outline') }} />
      <Tabs.Screen name="scan" options={{ title: t.tabs.scan, tabBarIcon: icon('barcode-scan') }} />
      <Tabs.Screen name="recipes" options={{ title: t.tabs.recipes, tabBarIcon: icon('chef-hat') }} />
      <Tabs.Screen name="household" options={{ title: t.tabs.household, tabBarIcon: icon('account-group-outline') }} />
    </Tabs>
  );
}
