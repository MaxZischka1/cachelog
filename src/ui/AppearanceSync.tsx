import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { setAppearance, useScheme } from './appearance';
import { useSettings } from './store';

/** Applies the saved appearance and keeps the status bar readable against it. */
export function AppearanceSync() {
  const { settings } = useSettings();
  const choice = settings?.appearance ?? 'system';
  useEffect(() => setAppearance(choice), [choice]);
  return <StatusBar style={useScheme() === 'light' ? 'dark' : 'light'} />;
}
