import { SyncStatus, useCloudSync } from '../../../ui/CloudSync';
import { deliveryNotice } from '../../../ui/hooks/usePlanDraft';
import { useAccount } from '../../../ui/accountContext';
import { reconcileCrew } from '../../../ui/plan/crewEdits';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { makePlanFile, PLAN_FILE_EXTENSION, serializePlanFile } from '../../../core/plan';
import { confirm, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { shareTextFile } from '../../../ui/files';
import { pinEntriesForSharing } from '../../../core/tally';
import { attachImages } from '../../../ui/planFileImages';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { useConfirmations } from '../../../ui/hooks/useConfirmations';
import { fmtDateTime, fmtDay, safeFileName } from '../../../ui/format';
import { Screen } from '../../../ui/Screen';
import { Body, EmptyState, InfoRow, Muted } from '../../../ui/Section';
import { useBlock, useBump, useDraft, useLatestVersion, useStore } from '../../../ui/store';
import { paint, stepStatus, withProgress } from '../../../ui/taskProgress';

/** Account delivery and explicit offline sharing for the latest published version. */
export default function ShareScreen() {
  const { members } = useAccount();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const { retry, pending, delivered } = useCloudSync();
  const bump = useBump();
  const [sending, setSending] = useState(false);
  const { data: block } = useBlock(blockId);
  const { data: latest } = useLatestVersion(blockId);
  const { data: draft } = useDraft(blockId);
  const [busy, setBusy] = useState(false);
  const store = useStore();
  const confirmations = useConfirmations(blockId, latest);
  const importer = useImportFlow();

  const staleCrew = latest && reconcileCrew(latest.content, members) !== latest.content;
  const share = async () => {
    if (!block || !latest || staleCrew) return;
    setBusy(true);
    try {
      await withProgress('Collecting the plan…', async (report) => {
        const crewPins = pinEntriesForSharing(await store.listLog(block.id), block.id);
        const { file, missing } = await attachImages({ ...makePlanFile(block, latest), ...(crewPins.length ? { pins: crewPins } : {}) }, (n, of) => report(stepStatus(`Adding map picture ${n} of ${of}…`, n, of)));
        if (missing.length) {
          report(null);
          const proceed = await confirm('Share with missing maps?', `These maps will be absent from the offline file: ${missing.join(', ')}.`, 'Share anyway');
          if (!proceed) return;
        }
        report({ label: 'Making the plan file…' });
        await paint();
        const name = `${safeFileName(block.name)}-v${latest.version}${PLAN_FILE_EXTENSION}`;
        const content = serializePlanFile(file);
        report(null); // the share sheet is the person's now
        await shareTextFile(name, content, { mimeType: 'application/json', UTI: 'com.cachelog.file', dialogTitle: `Share ${block.name} v${latest.version}` });
      });
    } catch (e) {
      showError('Could not share the plan', e);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!latest || staleCrew || sending || !latest.content.planters.length) return;
    setSending(true);
    try {
      await store.queuePlan(blockId, latest.version);
      bump();
      retry();
    } catch (e) {
      showError('Could not queue the plan', e);
    } finally {
      setSending(false);
    }
  };

  if (!block || !latest) {
    return (
      <Screen>
        <EmptyState title="Nothing to share" message="Publish a plan first." />
      </Screen>
    );
  }

  const { roster, awaiting, assignmentOnly, fullPlan } = confirmations;
  const queued = pending.some(p => p.blockId === blockId && p.version === latest.version);
  const uploaded = delivered[blockId] === latest.version;

  const n = latest.content.planters.length;
  const planters = `${n} planter${n === 1 ? '' : 's'}`;
  const opened = fullPlan.length + assignmentOnly.length;
  // One plain headline for where the plan is, instead of server and version jargon.
  const headline = staleCrew
    ? 'Check the crew before sending'
    : !n
      ? `${block.name} plan saved`
      : uploaded
        ? `Sent. ${opened} of ${roster.length || n} have opened it`
        : queued
          ? `Sending to ${planters} when there is signal`
          : `Ready to send to ${planters}`;

  return (
    <Screen footer={<Button title="Done" size="big" onPress={() => router.dismissTo(`/boss/${blockId}`)} />}>
      <Stack.Screen options={{ title: 'Plan sent' }} />
      <Card title={headline} tone={uploaded && !staleCrew ? 'ok' : 'normal'}>
        <Muted>{fmtDay(latest.content.day)} · version {latest.version} · {latest.content.pieces.length} pieces, {latest.content.caches.length} caches · published {fmtDateTime(latest.publishedAt)}</Muted>
        {!staleCrew && n > 0 && !uploaded && !queued ? <Button title={`Send to ${planters}`} busy={sending} onPress={send} /> : null}
        {!staleCrew && n > 0 ? <Muted>{deliveryNotice(latest.content)} Planters get it the next time they open Blockline with signal.</Muted> : null}
      </Card>
      {draft ? <Card tone="warning"><Body>You have changes that aren’t sent yet. Only version {latest.version} goes out.</Body></Card> : null}
      <SyncStatus blockId={blockId} />
      {staleCrew ? <Card title="Crew update required" tone="warning">
        <Body>Review this plan against your current crew and send a new version.</Body>
        <Button title="Review crew" onPress={() => router.push({ pathname: '/boss/[blockId]/plan', params: { blockId, tab: 'crew' } })} />
      </Card> : null}
      {roster.length > 0 && confirmations.loaded ? (
        <Card title="Who has it">
          {fullPlan.map((p) => <InfoRow key={p.id} label={p.name} value="Opened" />)}
          {assignmentOnly.map((p) => <InfoRow key={p.id} label={p.name} value="Got it by radio" />)}
          {awaiting.map((p) => <InfoRow key={p.id} label={p.name} value="Not opened yet" />)}
          <Button title="Open crew files" variant="secondary" size="small" busy={importer.busy} onPress={importer.pickMany} />
        </Card>
      ) : null}
      {!staleCrew ? (
        <Card title="Other ways to send">
          <Muted>No signal? Send the plan as a file, or by crew radio.</Muted>
          <Button title="Share as a file" variant="secondary" busy={busy} onPress={share} />
          <Button title="Crew radio" variant="secondary" onPress={() => router.push(`/mesh?blockId=${block.id}`)} />
        </Card>
      ) : null}
    </Screen>
  );
}
