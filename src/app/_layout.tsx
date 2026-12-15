import { AccountGate } from '../ui/Account';
import { Sidebar } from '../ui/Sidebar';
import { Stack } from 'expo-router';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PdfRendererHost } from '../pdf/PdfRenderer';
import { AppearanceSync } from '../ui/AppearanceSync';
import { MapPlacementHost } from '../ui/MapPlacement';
import { PlanterRadioProvider } from '../ui/crewRadio';
import { DialogHost } from '../ui/Dialog';
import { TaskBanner } from '../ui/Progress';
import { RadioStatus } from '../ui/RadioStatus';
import { StoreProvider } from '../ui/store';
import { useColors } from '../ui/appearance';
import { typo } from '../ui/theme';

export default function RootLayout() {
  const colors = useColors();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <AccountGate>{db => <StoreProvider dbName={db}><Sidebar>
          <PlanterRadioProvider>
            <PdfRendererHost />
            <MapPlacementHost />
            <AppearanceSync />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.bg },
                headerShadowVisible: false,
                headerTintColor: colors.primaryInk,
                headerTitleStyle: { ...typo.label, color: colors.text },
                headerBackButtonDisplayMode: 'minimal',
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen name="index" options={{ title: 'Cachelog', headerShown: false }} />
              <Stack.Screen name="planter/plan" options={{ headerShown: false }} />
              <Stack.Screen name="planter/(tabs)" options={{ headerShown: false, title: 'Today' }} />
              <Stack.Screen name="emergency" options={{ title: 'Emergency', presentation: 'modal', headerTintColor: colors.danger }} />
            </Stack>
            <RadioStatus />
            <TaskBanner />
            <DialogHost />
          </PlanterRadioProvider>
        </Sidebar></StoreProvider>}</AccountGate>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
