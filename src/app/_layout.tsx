import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';

import { BRAND } from '@/config/branding';
import { DATABASE_NAME, expoDb } from '@/db/expoAdapter';
import { migrate } from '@/db/migrations';
import { AppProvider, useApp } from '@/state/AppContext';
import { useTheme } from '@/ui/theme';

function Loading() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
      <ActivityIndicator color={t.primary} />
    </View>
  );
}

function Navigator() {
  const theme = useTheme();
  const { t } = useApp();
  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.card },
          headerTintColor: theme.text,
          contentStyle: { backgroundColor: theme.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: BRAND.appName }} />
        <Stack.Screen name="item/new" options={{ title: t.item.newTitle }} />
        <Stack.Screen name="item/quick" options={{ title: t.quickAdd.title }} />
        <Stack.Screen name="item/[id]" options={{ title: t.item.title }} />
        <Stack.Screen name="recipe/[id]" options={{ title: t.recipes.title }} />
        <Stack.Screen name="recipe/edit" options={{ title: t.recipes.new }} />
        <Stack.Screen name="recipe/import" options={{ title: t.import.title }} />
        <Stack.Screen name="cook" options={{ title: t.cook.title }} />
        <Stack.Screen name="settings" options={{ title: t.settings.title }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={async (db) => void (await migrate(expoDb(db)))} useSuspense={false}>
      <AppProvider fallback={<Loading />}>
        <Navigator />
      </AppProvider>
    </SQLiteProvider>
  );
}
