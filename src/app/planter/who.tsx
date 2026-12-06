import { router, Stack } from 'expo-router';
import React from 'react';
import { showError } from '../../ui/alerts';
import { usePlanterData } from '../../ui/hooks/usePlanter';
import { NameList } from '../../ui/planter/NameList';
import { Screen } from '../../ui/Screen';
import { Body, EmptyState } from '../../ui/Section';

/** Pick yourself from the plan's crew list. */
export default function WhoAmI() {
  const d = usePlanterData();
  if (!d.plan) {
    return (
      <Screen>
        <EmptyState title="Open a plan file first" />
      </Screen>
    );
  }
  const pick = async (id: string) => {
    try {
      await d.update({ planterId: id });
      if (router.canGoBack()) router.back();
      else router.replace('/planter');
    } catch (e) {
      showError('Could not save', e);
    }
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: 'I am…' }} />
      <Body>Tap your name. This phone will show your piece, your cache and your totals.</Body>
      <NameList planters={d.plan.planters} selectedId={d.settings?.planterId} onPick={pick} />
    </Screen>
  );
}
