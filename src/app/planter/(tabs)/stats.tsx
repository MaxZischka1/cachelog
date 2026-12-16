import React from 'react';
import { HistoryHeader } from '../../../ui/planter/HistoryHeader';
import { TabContent } from '../../../ui/planter/TabContent';
import { useSettings } from '../../../ui/store';
import { StatsBody } from '../totals';

export default function Stats() {
  const { settings } = useSettings();
  return (
    <TabContent>
      <HistoryHeader title="Stats" blockId={settings?.activeBlockId} />
      <StatsBody />
    </TabContent>
  );
}
