import { parseRadioPublicKey } from '../mesh/pairing';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, PermissionsAndroid } from 'react-native';
import { digestFor, type Assignment as MeshAssignment } from '../mesh/codec';
import { MeshSession } from '../mesh/session';
import { activeRadioAssignment, applyAssignmentReceipt, assignmentFrameFor, canAcceptAssignmentFrame, type DeliveryStatus } from '../ui/meshAssignment';
import { connectRadio, scanRadios, type RadioConnection, type ScannedRadio } from '../ui/meshBle';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Screen } from '../ui/Screen';
import { Body, InfoRow, Muted } from '../ui/Section';
import { useBlock, useLatestVersion, useLog, useSettings, useStore, useVersions } from '../ui/store';
import { colors, font, radius, spacing, touch } from '../ui/theme';
import { radioReadersFor, readersFor } from '../core/tally/receipts';
import { assignmentFor } from '../core/plan/content';
import type { PlanVersion } from '../core/types';

type LinkState = 'idle' | 'scanning' | 'connecting' | 'ready' | 'pending' | 'delivered' | 'confirmed' | 'error';

function nodeNumber(value: string): number | null {
  const hex = value.trim().replace(/^!/, '').replace(/^0x/i, '');
  if (!/^[0-9a-f]{1,8}$/i.test(hex)) return null;
  const n = Number.parseInt(hex, 16);
  return n > 0 && n < 0xffffffff ? n : null;
}

function packetId() {
  return Math.floor(Math.random() * 0xfffffffe) + 1;
}

async function requestBlePermissions() {
  if (Platform.OS !== 'android') return true;
  const api = Number(Platform.Version);
  const permissions = api >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every((permission) => result[permission] === PermissionsAndroid.RESULTS.GRANTED);
}

function findBaseline(versions: PlanVersion[], latest: PlanVersion | null) {
  if (!latest || latest.parentVersion === null) return null;
  return versions.find((version) => version.version === latest.parentVersion) ?? null;
}

/** Foreground-only lab screen for assignment-only Meshtastic updates and authenticated acknowledgements. */
export default function MeshScreen() {
  const { blockId: routeBlockId } = useLocalSearchParams<{ blockId?: string }>();
  const { settings, update } = useSettings();
  const store = useStore();
  const blockId = routeBlockId || settings?.activeBlockId;
  const { data: block } = useBlock(blockId);
  const { data: latest } = useLatestVersion(blockId);
  const { data: versions = [] } = useVersions(blockId);
  const { data: log = [] } = useLog(blockId);

  const baseline = findBaseline(versions, latest ?? null);
  const isBoss = settings?.role === 'crew-boss';
  const planterId = settings?.planterId;
  const savedAssignment = activeRadioAssignment(settings?.confirmedRadioAssignment, latest, planterId);
  const [selectedPlanterId, setSelectedPlanterId] = useState('');
  const savedPair = settings?.planterRadioPair;
  const pairScope = JSON.stringify([settings?.role, blockId, planterId]);
  const pairMatches = !isBoss && !!savedPair && savedPair.blockId === blockId && savedPair.planterId === planterId;
  const [pairDraft, setPairDraft] = useState<{ scope: string; localId: string; peerId: string; peerKey: string }>();
  const pairFields = pairDraft?.scope === pairScope ? pairDraft : {
    localId: pairMatches ? savedPair?.localId ?? '' : '',
    peerId: pairMatches ? savedPair?.peerId ?? '' : '',
    peerKey: pairMatches ? savedPair?.peerPublicKey ?? '' : '',
  };
  const { localId, peerId, peerKey } = pairFields;
  const [devices, setDevices] = useState<ScannedRadio[]>([]);
  const [selected, setSelected] = useState<ScannedRadio | null>(null);
  const rememberedRadio = pairMatches && savedPair?.radioId
    ? { id: savedPair.radioId, name: savedPair.radioName || 'Saved crew radio' } : null;
  const chosenRadio = selected ?? rememberedRadio;
  const [radioConnected, setRadioConnected] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState<number>();
  const [state, setState] = useState<LinkState>('idle');
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [incoming, setIncoming] = useState<MeshAssignment | null>(null);
  const scanStop = useRef<(() => void) | undefined>(undefined);
  const connection = useRef<RadioConnection | undefined>(undefined);
  const session = useRef<MeshSession | undefined>(undefined);
  const sentFrameRef = useRef<MeshAssignment | null>(null);
  const sentPlanterId = useRef<string | null>(null);
  const confirmedIncoming = useRef<string | null>(null);
  const lastAnnouncedAssignment = useRef<string | null>(null);
  const outgoingStatus = useRef<DeliveryStatus>('pending');
  const assignmentContext = useRef<string | null>(null);
  const connectionAttempt = useRef(0);

  const targetPlanterId = selectedPlanterId || latest?.content.planters[0]?.id || '';

  const closeLink = async (error?: Error) => {
    connectionAttempt.current++;
    scanStop.current?.();
    scanStop.current = undefined;
    session.current?.stop();
    session.current = undefined;
    const old = connection.current;
    connection.current = undefined;
    setRadioConnected(false);
    setBatteryLevel(undefined);
    setState(error ? 'error' : 'idle');
    if (error) setMessage(error.message);
    await old?.close();
  };

  useEffect(() => () => {
    connectionAttempt.current++;
    scanStop.current?.();
    session.current?.stop();
    void connection.current?.close();
  }, []);

  const scan = async () => {
    setDevices([]);
    setSelected(null);
    setMessage('');
    try {
      if (!(await requestBlePermissions())) throw new Error('Bluetooth permission is required to find nearby radios');
      setState('scanning');
      scanStop.current = await scanRadios((radio) => setDevices((current) => current.some((item) => item.id === radio.id) ? current : [...current, radio]), (error) => {
        setMessage(error.message);
        setState('error');
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setState('error');
    }
  };

  const stopScan = () => {
    scanStop.current?.();
    scanStop.current = undefined;
    setState('idle');
  };

  const startLink = async () => {
    const local = nodeNumber(localId);
    const peer = nodeNumber(peerId);
    const key = parseRadioPublicKey(peerKey);
    if (!chosenRadio || local === null || peer === null || !key || local === peer) {
      setMessage('Choose a radio, enter two different node IDs in hex, and enter the peer’s verified public key in hex or base64.');
      setState('error');
      return;
    }
    const context = JSON.stringify([isBoss, local, peer, Array.from(key), blockId, planterId, latest?.version, latest?.publishedAt]);
    if (assignmentContext.current !== context) {
      assignmentContext.current = context;
      confirmedIncoming.current = null;
      lastAnnouncedAssignment.current = null;
      outgoingStatus.current = 'pending';
      sentFrameRef.current = null;
      setIncoming(null);
    }
    const attempt = ++connectionAttempt.current;
    const failLink = (error: Error) => {
      if (connectionAttempt.current === attempt) void closeLink(error);
    };
    try {
      scanStop.current?.();
      scanStop.current = undefined;
      setState('connecting');
      setMessage('');
      if (!(await requestBlePermissions())) throw new Error('Bluetooth permission is required to connect.');
      if (connectionAttempt.current !== attempt) return;
      const link = await connectRadio(chosenRadio.id, failLink);
      if (connectionAttempt.current !== attempt) {
        await link.close();
        return;
      }
      connection.current = link;
      const radioSession = new MeshSession(link.gatt, {
        local,
        peer,
        peerKey: key,
        configId: packetId(),
        onBattery: (level) => {
          if (connectionAttempt.current === attempt) setBatteryLevel(level);
        },
        onFrame: async (frame) => {
          if (frame.kind === 'plan') {
            if (isBoss) return;
            if (!blockId || !planterId || !latest || !canAcceptAssignmentFrame(frame, latest, planterId)) {
              setMessage('Incoming assignment references an unknown plan, piece, cache, or revision. It was ignored.');
              return;
            }
            const digest = digestFor(frame);
            const confirmedDigest = confirmedIncoming.current ?? savedAssignment?.digest;
            if (confirmedDigest && confirmedDigest !== digest) {
              setMessage('A different assignment was already confirmed for this revision. Import the full plan to resolve it.');
              return;
            }
            const alreadyConfirmed = confirmedDigest === digest;
            if (!alreadyConfirmed) {
              setIncoming(frame);
              if (lastAnnouncedAssignment.current !== digest) {
                lastAnnouncedAssignment.current = digest;
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
              }
            }
            await radioSession.send({ kind: alreadyConfirmed ? 'confirmed' : 'received', scope: frame.scope, revision: frame.revision, digest }, packetId());
            if (alreadyConfirmed) return;
            setMessage('Assignment received. Review the piece and cache, then confirm it on this phone.');
          } else if (isBoss && sentFrameRef.current) {
            const next = applyAssignmentReceipt(sentFrameRef.current, outgoingStatus.current, frame);
            if (next === outgoingStatus.current) return;
            if (next === 'confirmed' && blockId && sentPlanterId.current) {
              const receipt = {
                blockId, planterId: sentPlanterId.current, version: frame.revision,
                publishedAt: sentFrameRef.current.publishedAt,
              };
              try {
                const current = await store.getSettings();
                if (current?.role === 'crew-boss') {
                  const receipts = (current.radioAssignmentReceipts ?? []).filter(
                    item => item.blockId !== blockId || item.planterId !== receipt.planterId);
                  await update({ radioAssignmentReceipts: [...receipts, receipt] });
                }
              } catch {
                setMessage('The planter confirmed. Cachelog could not save it to the roster. Retry to recover the confirmation.');
                return;
              }
            }
            outgoingStatus.current = next;
            setState(next);
            setMessage(next === 'confirmed'
              ? 'The paired planter confirmed this exact assignment revision.'
              : 'Delivered to the paired phone. Waiting for the planter to confirm.');
          }
        },
        onError: failLink,
      });
      session.current = radioSession;
      await radioSession.start();
      if (connectionAttempt.current !== attempt) return;
      setRadioConnected(true);
      if (!isBoss && blockId && planterId &&
          (!pairMatches || savedPair?.localId !== localId || savedPair?.peerId !== peerId || savedPair?.peerPublicKey !== peerKey || savedPair?.radioId !== chosenRadio.id)) {
        try {
          await update({ planterRadioPair: { blockId, planterId, localId, peerId, peerPublicKey: peerKey, radioId: chosenRadio.id, radioName: chosenRadio.name } });
        } catch {
          if (connectionAttempt.current !== attempt) return;
          setMessage('Connected, but Cachelog could not remember the radio settings.');
          setState('ready');
          return;
        }
      }
      if (connectionAttempt.current !== attempt) return;
      if (sentFrameRef.current) {
        setState(outgoingStatus.current);
        setMessage(outgoingStatus.current === 'confirmed'
          ? 'The paired planter confirmed this exact assignment revision.'
          : 'Radio reconnected. Retry the same assignment to recover its acknowledgment.');
      } else {
        setState('ready');
        setMessage('Radio handshake complete.');
      }
    } catch (error) {
      failLink(error instanceof Error ? error : new Error(String(error)));
    }
  };

  const sendAssignment = async () => {
    const frame = sendPreview.frame;
    if (!frame || !session.current) return;
    try {
      if (sentFrameRef.current && digestFor(sentFrameRef.current) === digestFor(frame)) {
        setMessage(outgoingStatus.current === 'confirmed'
          ? 'The planter already confirmed this assignment.'
          : 'Use Retry to resend this assignment without resetting its delivery status.');
        return;
      }
      outgoingStatus.current = 'pending';
      sentFrameRef.current = frame;
      sentPlanterId.current = targetPlanterId;
      setIncoming(null);
      setState('pending');
      setMessage('Assignment sent. Waiting for the paired phone to receive and confirm it.');
      await session.current.send(frame, packetId());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setState('error');
    }
  };

  const retryAssignment = async () => {
    const frame = sentFrameRef.current;
    const radioSession = session.current;
    if (!blockId || !frame || !radioSession || outgoingStatus.current === 'confirmed') return;
    try {
      const current = await store.getLatestVersion(blockId);
      if (session.current !== radioSession || sentFrameRef.current !== frame) return;
      if (!current || current.version !== frame.revision || current.publishedAt !== frame.publishedAt) {
        sentFrameRef.current = null;
        sentPlanterId.current = null;
        outgoingStatus.current = 'pending';
        setState('ready');
        setMessage('The published plan changed. Review the current assignment before sending.');
        return;
      }
      await radioSession.send(frame, packetId());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const acceptIncoming = async () => {
    const frame = incoming;
    const radioSession = session.current;
    if (confirming || isBoss || !frame || !radioSession || !blockId || !planterId || !latest ||
        !canAcceptAssignmentFrame(frame, latest, planterId)) return;
    setConfirming(true);
    let savedOnPhone = false;
    try {
      const [current, currentSettings] = await Promise.all([store.getLatestVersion(blockId), store.getSettings()]);
      if (session.current !== radioSession || !current || currentSettings?.role !== 'planter' ||
          currentSettings.activeBlockId !== blockId || currentSettings.planterId !== planterId ||
          !canAcceptAssignmentFrame(frame, current, planterId)) {
        setIncoming(null);
        setMessage('Your plan or radio changed. Review the current assignment before confirming.');
        return;
      }
      const digest = digestFor(frame);
      await update({
        confirmedRadioAssignment: {
          blockId, planterId, baselinePublishedAt: current.publishedAt,
          version: frame.revision, pieceId: frame.pieceId, cacheId: frame.cacheId, digest,
        },
      });
      savedOnPhone = true;
      confirmedIncoming.current = digest;
      setIncoming(null);
      await radioSession.send({ kind: 'confirmed', scope: frame.scope, revision: frame.revision, digest }, packetId());
      setState('confirmed');
      setMessage('Assignment saved to Today and Map. Confirmation sent to the paired radio.');
    } catch {
      setMessage(savedOnPhone
        ? 'Assignment saved to Today and Map. The reply did not reach your radio. Reconnect so the crew boss can retry.'
        : 'Cachelog could not save the assignment. Try confirming again.');
      if (savedOnPhone) setState('error');
    } finally {
      setConfirming(false);
    }
  };

  const selectedPlanter = latest?.content.planters.find((planter) => planter.id === targetPlanterId);
  const radioReaders = latest ? radioReadersFor(latest, settings?.radioAssignmentReceipts ?? []) : new Set<string>();
  const sendPreview = ((): { frame?: MeshAssignment; reason?: string } => {
    if (!isBoss || !selectedPlanter || !latest) return {};
    if (radioReaders.has(selectedPlanter.id)) {
      return { reason: `${selectedPlanter.name} already confirmed this assignment by radio.` };
    }
    if (!baseline) return { reason: 'Publish a revision of the shared plan before sending an update.' };
    if (!readersFor(baseline, log).has(selectedPlanter.id)) {
      return { reason: `Import ${selectedPlanter.name}’s confirmation of plan v${baseline.version} first.` };
    }
    try {
      return { frame: assignmentFrameFor(latest, baseline, selectedPlanter.id) };
    } catch (error) {
      return { reason: error instanceof Error ? error.message : 'Share the full plan file for this revision.' };
    }
  })();
  const incomingPiece = incoming && latest?.content.pieces.find((piece) => piece.id === incoming.pieceId);
  const incomingCache = incoming && latest?.content.caches.find((cache) => cache.id === incoming.cacheId);

  const previousAssignment = latest && planterId ? assignmentFor(latest.content, planterId) : undefined;
  const previousPiece = latest?.content.pieces.find(piece => piece.id === previousAssignment?.pieceId);
  const previousCache = latest?.content.caches.find(cache => cache.id === previousAssignment?.cacheId);
  const canReviewIncoming = !isBoss && !!incoming && !!latest && !!planterId &&
    canAcceptAssignmentFrame(incoming, latest, planterId);

  return (
    <Screen footer={canReviewIncoming && radioConnected ? (
      <Button title="Confirm this assignment" size="big" busy={confirming} onPress={() => { void acceptIncoming(); }} />
    ) : undefined}>
      <Stack.Screen options={{ title: 'Crew radio' }} />
      <Card title={block?.name || 'Crew radio'}>
        <InfoRow label="Plan on this phone" value={latest ? `v${latest.version}` : 'No plan loaded'} />
        {radioConnected ? <InfoRow label="Connected radio" value={chosenRadio?.name ?? 'Crew radio'} /> : null}
        {radioConnected ? <InfoRow label="Radio battery" value={
          batteryLevel === undefined ? 'Waiting for reading' :
            batteryLevel > 100 ? 'On external power' : `${batteryLevel}%`
        } /> : null}
        {!radioConnected ? <Muted>Connect a radio to {isBoss ? 'send assignment changes' : 'receive assignment changes'} without cell service.</Muted> : null}
      </Card>

      {!radioConnected ? <Card title="Connect a radio">
        <Muted>Verify the node IDs and peer public key from the radios themselves before connecting. This app does not discover or trust keys automatically.</Muted>
        <Button title={state === 'scanning' ? 'Stop scanning' : 'Find nearby Meshtastic radios'} variant="secondary" onPress={() => { if (state === 'scanning') stopScan(); else void scan(); }} />
        {devices.map((radio) => (
          <Pressable key={radio.id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === radio.id }} onPress={() => setSelected(radio)} style={[styles.radio, selected?.id === radio.id && styles.radioSelected]}>
            <Text style={styles.radioName}>{radio.name}</Text><Text style={styles.radioId}>{radio.id}</Text>
          </Pressable>
        ))}
        {chosenRadio ? <InfoRow label="Selected radio" value={chosenRadio.name} /> : null}
        <Text style={styles.label}>This radio’s node ID (hex)</Text>
        <TextInput accessibilityLabel="This radio node ID" value={localId} onChangeText={(value) => setPairDraft({ ...pairFields, scope: pairScope, localId: value })} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. 1234abcd" placeholderTextColor={colors.textFaint} style={styles.input} />
        <Text style={styles.label}>Peer node ID (hex)</Text>
        <TextInput accessibilityLabel="Peer node ID" value={peerId} onChangeText={(value) => setPairDraft({ ...pairFields, scope: pairScope, peerId: value })} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. 5678abcd" placeholderTextColor={colors.textFaint} style={styles.input} />
        <Text style={styles.label}>Peer public key (hex or base64)</Text>
        <TextInput accessibilityLabel="Peer public key" value={peerKey} onChangeText={(value) => setPairDraft({ ...pairFields, scope: pairScope, peerKey: value })} autoCapitalize="characters" autoCorrect={false} placeholder="Paste the verified public key" placeholderTextColor={colors.textFaint} style={styles.input} />
        {pairMatches && state !== 'connecting' ? (
          <Button title="Forget saved radio settings" variant="ghost" onPress={async () => {
            try {
              await update({ planterRadioPair: undefined });
              setPairDraft(undefined);
              setSelected(null);
            } catch {
              setMessage('Cachelog could not clear the saved radio settings.');
            }
          }} />
        ) : null}
        <Button title={state === 'connecting' ? 'Connecting…' : !selected && rememberedRadio ? 'Reconnect saved radio' : 'Connect radio'} size="big" busy={state === 'connecting'} onPress={() => { void startLink(); }} />
      </Card> : null}

      {isBoss ? (
        <Card title="Send an assignment">
          {latest?.content.planters.map((planter) => {
            const assignment = latest.content.assignments.find((item) => item.planterId === planter.id);
            const piece = latest.content.pieces.find((item) => item.id === assignment?.pieceId);
            const cache = latest.content.caches.find((item) => item.id === assignment?.cacheId);
            return (
              <Pressable key={planter.id} accessibilityRole="button" accessibilityState={{ selected: targetPlanterId === planter.id }} onPress={() => setSelectedPlanterId(planter.id)} style={[styles.radio, targetPlanterId === planter.id && styles.radioSelected]}>
                <Text style={styles.radioName}>{planter.name}</Text>
                {radioReaders.has(planter.id) ? <Text style={styles.radioId}>Radio assignment confirmed</Text> : null}
                <Text style={styles.radioId}>{assignment ? `${piece?.name ?? 'Piece unavailable'} · ${cache?.name ?? 'No cache assigned'}` : 'Not assigned'}</Text>
              </Pressable>
            );
          })}
          {sendPreview.reason ? <Muted>{sendPreview.reason}</Muted> : null}
          <Button title={selectedPlanter ? `Send update to ${selectedPlanter.name}` : 'Send assignment update'} size="big" disabled={!sendPreview.frame || (state !== 'ready' && state !== 'delivered' && state !== 'confirmed')} onPress={() => { void sendAssignment(); }} />
          {state === 'pending' || state === 'delivered' ? (
            <Button title="Retry the same assignment" onPress={() => { void retryAssignment(); }} />
          ) : null}
          <Muted>If a boundary, cache location, or hazard changed, share the full plan file.</Muted>
        </Card>
      ) : (
        <Card title={canReviewIncoming ? 'New assignment' : radioConnected ? 'Listening for assignments' : 'Receive an assignment'}>
          {canReviewIncoming && incoming ? (
            <>
              <InfoRow label="Next piece" value={incomingPiece?.name ?? incoming.pieceId} />
              <InfoRow label="Next cache" value={incomingCache?.name ?? incoming.cacheId} />
              {previousPiece && previousPiece.id !== incoming.pieceId ? <InfoRow label="Previous piece" value={previousPiece.name} /> : null}
              {previousCache && previousCache.id !== incoming.cacheId ? <InfoRow label="Previous cache" value={previousCache.name} /> : null}
              <Muted>Revision {incoming.revision} · Changes apply when you confirm.</Muted>
              {!radioConnected ? <Muted>Reconnect your radio to confirm this assignment.</Muted> : null}
            </>
          ) : <Muted>{radioConnected
            ? 'Keep this screen open while your crew boss sends the change.'
            : 'Connect your crew radio to receive changes from your crew boss.'}</Muted>}
        </Card>
      )}
      {message ? <Card tone={state === 'error' ? 'warning' : undefined} title={state === 'pending' ? 'Pending' : state === 'delivered' ? 'Delivered · awaiting confirmation' : state === 'confirmed' ? isBoss ? 'Confirmed by paired phone' : 'Confirmation sent' : 'Radio status'}><Body>{message}</Body></Card> : null}
      {radioConnected ? (
        <Button title="Disconnect radio" variant="secondary" onPress={() => { void closeLink(); }} />
      ) : null}
      <Muted>Radio assignments use the map already on this phone. Import the full plan for new boundaries, cache locations, or hazards.</Muted>
    </Screen>
  );
}

const styles = StyleSheet.create({
  radio: { minHeight: touch.min, padding: spacing.md, borderRadius: radius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 3 },
  radioSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  radioName: { color: colors.text, fontSize: font.body, fontWeight: '700' },
  radioId: { color: colors.textMuted, fontSize: font.small },
  label: { color: colors.text, fontSize: font.body, fontWeight: '600' },
  input: { minHeight: touch.min, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: colors.surface, color: colors.text, fontSize: font.body },
});
