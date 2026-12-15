import { Redirect, router } from 'expo-router';
import React from 'react';
import { ActivityIndicator } from 'react-native';
import { useColors } from '../ui/appearance';
import { FirstRun } from '../ui/FirstRun';
import { Screen } from '../ui/Screen';
import { useSettings } from '../ui/store';

/** First run: name + role. Afterwards: straight to the right home screen. */
export default function Index() {
  const colors = useColors();
  const { settings, loading, save } = useSettings();

  if (loading) {
    return (
      <Screen>
        <ActivityIndicator size="large" color={colors.primaryInk} />
      </Screen>
    );
  }
  if (settings) {
    return <Redirect href={settings.role === 'crew-boss' ? '/boss' : '/planter'} />;
  }
  return <FirstRun save={save} onSaved={(s) => router.replace(s.role === 'crew-boss' ? '/boss' : '/planter')} />;
}
