import { BackupUnlockHost } from '../ui/BackupUnlock';
import { CloudSync } from '../ui/CloudSync';
import { useAccount } from '../ui/accountContext';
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
import { ErrorScreen } from '../ui/ErrorScreen';
import { ToastHost } from '../ui/Toast';
import { useAppFonts } from '../ui/appFonts';

/** A drawing error shows a recovery screen instead of closing the app. */
export { ErrorScreen as ErrorBoundary };

export default function RootLayout() {
  const colors = useColors();
  // Nothing waits on the fonts: text redraws in Barlow and Big Shoulders once they load.
  useAppFonts();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <AccountGate>{db => <StoreProvider dbName={db}><BackupUnlockHost><Sidebar>
          <CloudSync><FieldNavigator /></CloudSync>
        </Sidebar></BackupUnlockHost></StoreProvider>}</AccountGate>
        <DialogHost />
        <ToastHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function FieldNavigator() {
  const colors = useColors();
  const role = useAccount().directory?.membership?.role;
  return (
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
        <Stack.Screen name="index" options={{ title: 'Blockline', headerShown: false }} />
        <Stack.Protected guard={role === 'planter'}>
          <Stack.Screen name="planter/plan" options={{ headerShown: false }} />
          <Stack.Screen name="planter/(tabs)" options={{ headerShown: false, title: 'Today' }} />
          <Stack.Screen name="planter/totals" />
        </Stack.Protected>
        <Stack.Protected guard={role === 'crew-boss'}>
          <Stack.Screen name="boss/[blockId]/drops" />
          <Stack.Screen name="boss/[blockId]/history" />
          <Stack.Screen name="boss/[blockId]/index" />
          <Stack.Screen name="boss/[blockId]/layers" />
          <Stack.Screen name="boss/[blockId]/plan" />
          <Stack.Screen name="boss/[blockId]/quick" />
          <Stack.Screen name="boss/[blockId]/review" />
          <Stack.Screen name="boss/[blockId]/share" />
          <Stack.Screen name="boss/[blockId]/tallies" />
          <Stack.Screen name="boss/[blockId]/tally/[planterId]" />
          <Stack.Screen name="boss/block-form" />
          <Stack.Screen name="boss/index" />
        </Stack.Protected>
        <Stack.Screen name="emergency" options={{ title: 'Emergency', presentation: 'modal', headerTintColor: colors.danger }} />
      </Stack>
      <RadioStatus />
      <TaskBanner />
    </PlanterRadioProvider>
  );
}
