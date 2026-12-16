import { useAccount } from '../../../ui/accountContext';
import { reconcileCrew } from '../../../ui/plan/crewEdits';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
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
import { useBlock, useDraft, useLatestVersion, useStore } from '../../../ui/store';
import { paint, stepStatus, withProgress } from '../../../ui/taskProgress';

/** Export the latest published version as a single file and open the share sheet (AirDrop). */
export default function ShareScreen() {
  const { members } = useAccount();
  const { blockId, send } = useLocalSearchParams<{ blockId: string; send?: string }>();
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

  // Arriving from "Publish and send": open the share sheet once, for that version only.
  const autoSent = useRef(false);
  const shareRef = useRef<() => Promise<void>>(undefined);
  useEffect(() => {
    shareRef.current = block && latest ? share : undefined;
  });
  const ready = !!block && !!latest && send === String(latest.version);
  useEffect(() => {
    if (!ready || autoSent.current) return;
    // Let the screen finish arriving; iOS drops a share sheet presented mid-transition.
    const timer = setTimeout(() => {
      autoSent.current = true;
      void shareRef.current?.();
    }, 600);
    return () => clearTimeout(timer);
  }, [ready]);

  if (!block || !latest) {
    return (
      <Screen>
        <EmptyState title="Nothing to share" message="Publish a plan first." />
      </Screen>
    );
  }

  const { roster, awaiting, assignmentOnly, fullPlan } = confirmations;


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
      {staleCrew ? <Card title="Crew update required" tone="warning">
        <Body>Review this plan against your current crew and publish a new version before sharing.</Body>
        <Button title="Review crew" onPress={() => router.push({ pathname: '/boss/[blockId]/plan', params: { blockId, tab: 'crew' } })} />
      </Card> : <Button title="Share / AirDrop" size="big" busy={busy} onPress={share} />}
      <Button title="Crew radio" variant="secondary" onPress={() => router.push(`/mesh?blockId=${block.id}`)} />
      <Body>Send the file to each planter. On their phone they tap the file they receive and it opens in Cachelog.</Body>
      <Muted>If tapping does nothing, they can use Open plan file inside Cachelog. Sharing does not tell you it arrived: a planter shows as confirmed below only once their reply has reached this phone: a Send my day file opened here with Open crew files, or a radio reply.</Muted>
      {roster.length > 0 && confirmations.loaded ? (
        <Card title={`Read confirmations · ${fullPlan.length}/${roster.length}`}>
          {awaiting.length > 0 ? (
            <Body>{awaiting.length} {awaiting.length === 1 ? 'planter has' : 'planters have'} yet to confirm.</Body>
          ) : <Body>Everyone confirmed the plan or their radio assignment.</Body>}
          <Muted>The count above is for full-plan reads. Radio replies confirm a planter’s assignment.</Muted>
          <Button title="Open crew files" variant="secondary" busy={importer.busy} onPress={importer.pickMany} />
          {awaiting.map((p) => <InfoRow key={p.id} label={p.name} value="Awaiting confirmation" />)}
          {assignmentOnly.map((p) => <InfoRow key={p.id} label={p.name} value="Assignment confirmed by radio" />)}
          {fullPlan.map((p) => <InfoRow key={p.id} label={p.name} value="Confirmed" />)}
        </Card>
      ) : null}
      <Muted>Phones that already have this version or a newer one will skip it.</Muted>
    </Screen>
  );
}
