import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { makePlanFile, PLAN_FILE_EXTENSION, serializePlanFile } from '../../../core/plan';
import { confirm, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { shareTextFile } from '../../../ui/files';
import { readersFor } from '../../../core/tally/receipts';
import { pinEntriesForSharing } from '../../../core/tally';
import { attachImages } from '../../../ui/planFileImages';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { fmtDateTime, fmtDay, safeFileName } from '../../../ui/format';
import { Screen } from '../../../ui/Screen';
import { Body, EmptyState, InfoRow, Muted } from '../../../ui/Section';
import { useBlock, useDraft, useLatestVersion, useLog, useStore, useSettings } from '../../../ui/store';

/** Export the latest published version as a single file and open the share sheet (AirDrop). */
export default function ShareScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const { data: block } = useBlock(blockId);
  const { data: latest } = useLatestVersion(blockId);
  const { data: draft } = useDraft(blockId);
  const [busy, setBusy] = useState(false);
  const store = useStore();
  const { settings } = useSettings();
  const log = useLog(blockId);
  const importer = useImportFlow();

  if (!block || !latest) {
    return (
      <Screen>
        <EmptyState title="Nothing to share" message="Publish a plan first." />
      </Screen>
    );
  }

  const readers = readersFor(latest, log.data ?? []);
  const radioReaders = new Set((settings?.radioAssignmentReceipts ?? [])
    .filter(receipt => receipt.blockId === blockId && receipt.version === latest.version && receipt.publishedAt === latest.publishedAt)
    .map(receipt => receipt.planterId));
  const roster = latest.content.planters;
  const confirmed = roster.filter((p) => readers.has(p.id)).length;

  const share = async () => {
    setBusy(true);
    try {
      const crewPins = pinEntriesForSharing(await store.listLog(block.id), block.id);
      const { file, missing } = await attachImages({ ...makePlanFile(block, latest), ...(crewPins.length ? { pins: crewPins } : {}) });
      if (missing.length) {
        const proceed = await confirm('Share with missing maps?', `These maps will be absent from the offline file: ${missing.join(', ')}.`, 'Share anyway');
        if (!proceed) return;
      }
      const name = `${safeFileName(block.name)}-v${latest.version}${PLAN_FILE_EXTENSION}`;
      await shareTextFile(name, serializePlanFile(file), { mimeType: 'application/json', UTI: 'com.cachelog.file', dialogTitle: `Share ${block.name} v${latest.version}` });
    } catch (e) {
      showError('Could not share the plan', e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Share plan' }} />
      <Card title={`${block.name} · v${latest.version}`}>
        <InfoRow label="Plan day" value={fmtDay(latest.content.day)} />
        <InfoRow label="Published" value={`${fmtDateTime(latest.publishedAt)} by ${latest.author}`} />
        <InfoRow label="Planters" value={String(latest.content.planters.length)} />
        <InfoRow label="Caches / pieces" value={`${latest.content.caches.length} / ${latest.content.pieces.length}`} />
      </Card>
      {draft ? <Card tone="warning"><Body>You have an unpublished draft. Only published v{latest.version} is shared.</Body></Card> : null}
      <Button title="Share / AirDrop" size="big" busy={busy} onPress={share} />
      <Button title="Assignment by Meshtastic (lab)" variant="secondary" onPress={() => router.push(`/mesh?blockId=${block.id}`)} />
      <Body>AirDrop the file to each planter. On their phone: open Cachelog → Import plan → pick the file from Downloads or Files.</Body>
      {roster.length > 0 && log.data ? (
        <Card title={`Read confirmations · ${confirmed}/${roster.length}`}>
          <Muted>Import crew updates to count full-plan confirmations for v{latest.version}. Radio assignment confirmations appear on the roster.</Muted>
          <Button title="Import crew updates" variant="secondary" busy={importer.busy} onPress={importer.pick} />
          {roster.map((p) => <InfoRow key={p.id} label={p.name} value={readers.has(p.id) ? 'Confirmed' : radioReaders.has(p.id) ? 'Assignment confirmed by radio' : 'Awaiting confirmation'} />)}
        </Card>
      ) : null}
      <Muted>Phones that already have this version or a newer one will skip it.</Muted>
    </Screen>
  );
}
