import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { assignmentFor } from '../core/plan/content';
import { radioReadersFor, readersFor } from '../core/tally/receipts';
import type { PlanVersion } from '../core/types';
import { digestFor, type Assignment as MeshAssignment } from '../mesh/codec';
import { parseRadioNodeId, parseRadioPublicKey } from '../mesh/pairing';
import { MeshSession } from '../mesh/session';
import { activeRadioAssignment, applyAssignmentReceipt, assignmentFrameFor, canAcceptAssignmentFrame, type DeliveryStatus } from './meshAssignment';
import { bindCrewRadio, rosterRadios } from './crewRadioRoster';
import { connectRadio, scanRadios, type RadioConnection, type ScannedRadio } from './meshBle';
import { useBlock, useLatestVersion, useLog, useSettings, useStore, useVersions } from './store';

const RECONNECT_DELAYS_MS = [1000, 3000, 8000] as const;

function subscribeToAppState(change: () => void) {
  if (Platform.OS !== 'ios') return () => {};
  const subscription = AppState.addEventListener('change', change);
  return () => subscription.remove();
}

const appIsActive = () => Platform.OS === 'ios' && AppState.currentState === 'active';
const serverIsActive = () => false;

interface VerifiedRadio {
  radio: ScannedRadio;
  localId: string;
  peerId: string;
  peerKey: string;
}

type LinkState = 'idle' | 'scanning' | 'connecting' | 'ready' | 'confirmed' | 'error';

interface SentAssignment {
  planterId: string;
  node: number;
  frame: MeshAssignment;
  status: DeliveryStatus;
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

export function useCrewRadio(blockId: string | undefined, { settings, update }: ReturnType<typeof useSettings>) {
  const store = useStore();
  const { data: queriedBlock } = useBlock(blockId);
  const block = queriedBlock?.id === blockId ? queriedBlock : null;
  const { data: queriedLatest } = useLatestVersion(blockId);
  const latest = queriedLatest && queriedLatest.blockId === blockId ? queriedLatest : null;
  const isBoss = settings?.role === 'crew-boss';
  const { data: versions = [] } = useVersions(isBoss ? blockId : undefined);
  const { data: log = [] } = useLog(isBoss ? blockId : undefined);
  const baseline = findBaseline(versions, latest);
  const planterId = settings?.planterId;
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
  const [activeScope, setActiveScope] = useState(pairScope);
  const [devices, setDevices] = useState<ScannedRadio[]>([]);
  const [selected, setSelected] = useState<ScannedRadio | null>(null);
  const rememberedRadio = pairMatches && savedPair?.radioId
    ? { id: savedPair.radioId, name: savedPair.radioName || 'Saved crew radio' } : null;
  const chosenRadio = selected ?? rememberedRadio;
  const [radioConnected, setRadioConnected] = useState(false);
  const [connectedPeers, setConnectedPeers] = useState<ReadonlySet<number>>(() => new Set());
  const [batteryLevel, setBatteryLevel] = useState<number>();
  const [state, setState] = useState<LinkState>('idle');
  const [message, setMessage] = useState('');
  const foreground = useSyncExternalStore(subscribeToAppState, appIsActive, serverIsActive);
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [reconnectTarget, setReconnectTarget] = useState<VerifiedRadio | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentAssignments, setSentAssignments] = useState<ReadonlyMap<number, SentAssignment>>(() => new Map());
  const [bindingBusy, setBindingBusy] = useState(false);
  const [bindingDraft, setBindingDraft] = useState<{ planterId: string; node: string; key: string }>();
  const [incoming, setIncoming] = useState<MeshAssignment | null>(null);
  if (activeScope !== pairScope) {
    setActiveScope(pairScope);
    setPairDraft(undefined);
    setSelectedPlanterId('');
    setDevices([]);
    setSelected(null);
    setRadioConnected(false);
    setConnectedPeers(new Set());
    setBatteryLevel(undefined);
    setState('idle');
    setMessage('');
    setConfirming(false);
    setIncoming(null);
    setSending(false);
    setBindingDraft(undefined);
    setBindingBusy(false);
    setSentAssignments(new Map());
    setReconnectTarget(null);
    setReconnectAttempt(0);
  }
  const scanAttempt = useRef(0);
  const scanStop = useRef<(() => void) | undefined>(undefined);
  const connection = useRef<RadioConnection | undefined>(undefined);
  const session = useRef<MeshSession | undefined>(undefined);
  const sentRef = useRef(new Map<number, SentAssignment>());
  const sendInFlight = useRef(false);
  const lastAnnouncedAssignment = useRef<string | null>(null);
  const assignmentContext = useRef<string | null>(null);
  const connectionAttempt = useRef(0);
  const connectionOpening = useRef(false);

  const closingLink = useRef<Promise<void> | undefined>(undefined);

  const planters = latest?.content.planters ?? [];
  const targetPlanterId = planters.some(item => item.id === selectedPlanterId)
    ? selectedPlanterId : planters[0]?.id ?? '';
  const crewBindings = settings?.crewRadioPeers ?? [];
  const pinnedRoster = rosterRadios(crewBindings, blockId, new Set(planters.map(item => item.id)));
  const savedBinding = crewBindings.find(item => item.blockId === blockId && item.planterId === targetPlanterId);
  const binding = bindingDraft?.planterId === targetPlanterId ? bindingDraft : {
    planterId: targetPlanterId,
    node: savedBinding?.peerId ?? '',
    key: savedBinding?.peerPublicKey ?? '',
  };

  const recordSent = (item: SentAssignment) => {
    sentRef.current.set(item.node, item);
    setSentAssignments(new Map(sentRef.current));
  };

  const cancelDiscovery = useCallback(() => {
    scanAttempt.current++;
    scanStop.current?.();
    scanStop.current = undefined;
  }, []);

  const closeLink = async (error?: Error) => {
    connectionAttempt.current++;
    cancelDiscovery();
    session.current?.stop();
    session.current = undefined;
    const old = connection.current;
    connection.current = undefined;
    setRadioConnected(false);
    setConnectedPeers(new Set());
    setBatteryLevel(undefined);
    setState(error ? 'error' : 'idle');
    setMessage(error?.message ?? '');
    if (old) closingLink.current = old.close();
    await closingLink.current;
  };

  const disconnectRadio = async () => {
    setReconnectTarget(null);
    setReconnectAttempt(0);
    await closeLink();
  };

  useEffect(() => () => {
    connectionAttempt.current++;
    cancelDiscovery();
    session.current?.stop();
    session.current = undefined;
    const old = connection.current;
    connection.current = undefined;
    assignmentContext.current = null;
    sentRef.current.clear();
    lastAnnouncedAssignment.current = null;
    if (old) closingLink.current = old.close();
  }, [pairScope, cancelDiscovery]);

  const scan = async () => {
    if (connectionOpening.current) return;
    setReconnectTarget(null);
    setReconnectAttempt(0);
    cancelDiscovery();
    const attempt = scanAttempt.current;
    setDevices([]);
    setSelected(null);
    setMessage('');
    try {
      if (!(await requestBlePermissions())) throw new Error('Bluetooth permission is required to find nearby radios');
      if (attempt !== scanAttempt.current) return;
      setState('scanning');
      const stop = await scanRadios((radio) => {
        if (attempt === scanAttempt.current) {
          setDevices((current) => current.some((item) => item.id === radio.id) ? current : [...current, radio]);
        }
      }, (error) => {
        if (attempt !== scanAttempt.current) return;
        cancelDiscovery();
        setMessage(error.message);
        setState('error');
      });
      if (attempt === scanAttempt.current) scanStop.current = stop;
      else stop();
    } catch (error) {
      if (attempt !== scanAttempt.current) return;
      setMessage(error instanceof Error ? error.message : String(error));
      setState('error');
    }
  };

  const stopScan = useCallback(() => {
    cancelDiscovery();
    setState(current => current === 'scanning' ? 'idle' : current);
  }, [cancelDiscovery]);

  const startLink = async (retryTarget?: VerifiedRadio) => {
    if (bindingBusy || connectionOpening.current || session.current) return;
    const radio = retryTarget?.radio ?? chosenRadio;
    const radioFields = retryTarget ?? { localId, peerId, peerKey };
    if (!retryTarget) {
      setReconnectTarget(null);
      setReconnectAttempt(0);
    }
    const local = parseRadioNodeId(radioFields.localId);
    const peer = parseRadioNodeId(radioFields.peerId);
    const key = parseRadioPublicKey(radioFields.peerKey);
    const peers = isBoss ? pinnedRoster : peer !== null && key ? [{ node: peer, key }] : [];
    if (!radio || local === null || !peers.length || peers.some(item => item.node === local)) {
      setMessage(isBoss
        ? 'Choose the boss radio, enter its node ID, and save at least one different planter radio below.'
        : 'Choose a radio, enter two different node IDs in hex, and enter the peer’s verified public key.');
      setState('error');
      return;
    }
    const context = JSON.stringify([isBoss, local, peers, blockId, planterId]);
    if (assignmentContext.current !== context) {
      assignmentContext.current = context;
      lastAnnouncedAssignment.current = null;
      sentRef.current.clear();
      setSentAssignments(new Map());
      setIncoming(null);
    }
    const attempt = ++connectionAttempt.current;
    connectionOpening.current = true;
    setConnectionBusy(true);
    const failLink = (error: Error) => {
      if (connectionAttempt.current === attempt) void closeLink(error);
    };
    try {
      cancelDiscovery();
      setState('connecting');
      setMessage('');
      await closingLink.current;
      if (!(await requestBlePermissions())) throw new Error('Bluetooth permission is required to connect.');
      if (connectionAttempt.current !== attempt) return;
      const link = await connectRadio(radio.id, failLink);
      if (connectionAttempt.current !== attempt) {
        await link.close();
        return;
      }
      connection.current = link;
      const radioSession = new MeshSession(link.gatt, {
        local,
        peers,
        configId: packetId(),
        onBattery: (level) => {
          if (connectionAttempt.current === attempt) setBatteryLevel(level);
        },
        onFrame: async (frame, from) => {
          if (frame.kind === 'plan') {
            if (isBoss || !blockId || !planterId) return;
            const [current, device] = await Promise.all([store.getLatestVersion(blockId), store.getSettings()]);
            if (connectionAttempt.current !== attempt || device?.role !== 'planter' ||
                device.activeBlockId !== blockId || device.planterId !== planterId) return;
            if (!current || !canAcceptAssignmentFrame(frame, current, planterId)) {
              setMessage('Incoming assignment references an unknown plan, piece, cache, or revision. It was ignored.');
              return;
            }
            const digest = digestFor(frame);
            const confirmedDigest = activeRadioAssignment(device.confirmedRadioAssignment, current, planterId)?.digest;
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
            await radioSession.send({ kind: alreadyConfirmed ? 'confirmed' : 'received', scope: frame.scope, revision: frame.revision, digest }, packetId(), from);
            if (alreadyConfirmed || connectionAttempt.current !== attempt) return;
            setMessage('Assignment received. Review the piece and cache, then confirm it on this phone.');
          } else if (isBoss && blockId) {
            const sent = sentRef.current.get(from);
            if (!sent) return;
            const status = applyAssignmentReceipt(sent.frame, sent.status, frame);
            if (status === sent.status) return;
            if (status === 'confirmed') {
              try {
                const [device, current] = await Promise.all([store.getSettings(), store.getLatestVersion(blockId)]);
                if (session.current !== radioSession || sentRef.current.get(from) !== sent ||
                    device?.role !== 'crew-boss' || current?.version !== sent.frame.revision ||
                    current.publishedAt !== sent.frame.publishedAt) return;
                const receipt = { blockId, planterId: sent.planterId, version: frame.revision, publishedAt: sent.frame.publishedAt };
                const receipts = (device.radioAssignmentReceipts ?? []).filter(
                  item => item.blockId !== blockId || item.planterId !== sent.planterId);
                await update({ radioAssignmentReceipts: [...receipts, receipt] });
              } catch {
                setMessage('A planter confirmed. Cachelog could not save it to the roster. Retry to recover the confirmation.');
                return;
              }
            }
            if (session.current === radioSession && sentRef.current.get(from) === sent) recordSent({ ...sent, status });
          }
        },
        onError: failLink,
      });
      session.current = radioSession;
      await radioSession.start();
      if (connectionAttempt.current !== attempt) return;
      setRadioConnected(true);
      setConnectedPeers(new Set(peers.map(item => item.node)));
      if (!isBoss && blockId && planterId && Platform.OS === 'ios') {
        setReconnectTarget({ localId: radioFields.localId, peerId: radioFields.peerId, peerKey: radioFields.peerKey, radio });
        setReconnectAttempt(0);
      }
      if (!retryTarget && !isBoss && blockId && planterId &&
          (!pairMatches || savedPair?.localId !== localId || savedPair?.peerId !== peerId || savedPair?.peerPublicKey !== peerKey || savedPair?.radioId !== radio.id)) {
        try {
          await update({ planterRadioPair: { blockId, planterId, localId, peerId, peerPublicKey: peerKey, radioId: radio.id, radioName: radio.name } });
        } catch {
          if (connectionAttempt.current !== attempt) return;
          setMessage('Connected, but Cachelog could not remember the radio settings.');
          setState('ready');
          return;
        }
      }
      if (connectionAttempt.current !== attempt) return;
      setState('ready');
      setMessage(isBoss ? 'Boss radio connected.' : 'Radio handshake complete.');
    } catch (error) {
      failLink(error instanceof Error ? error : new Error(String(error)));
    } finally {
      connectionOpening.current = false;
      setConnectionBusy(false);
    }
  };

  const retryLink = useEffectEvent((target: VerifiedRadio) => {
    if (target !== reconnectTarget || state !== 'error' || !appIsActive() || connectionOpening.current || session.current) return;
    setReconnectAttempt(current => current + 1);
    void startLink(target);
  });

  const reconnecting = !!reconnectTarget && !radioConnected &&
    (state === 'connecting' || (state === 'error' && reconnectAttempt < RECONNECT_DELAYS_MS.length));

  useEffect(() => {
    const delay = RECONNECT_DELAYS_MS[reconnectAttempt];
    if (!reconnectTarget || !foreground || state !== 'error' || connectionBusy || delay === undefined) return;
    const timer = setTimeout(() => retryLink(reconnectTarget), delay);
    return () => clearTimeout(timer);
  }, [reconnectTarget, reconnectAttempt, foreground, state, connectionBusy]);

  const sendAssignments = async (queue: readonly SentAssignment[]) => {
    const radioSession = session.current;
    if (!radioSession || !blockId || !queue.length || sendInFlight.current) return;
    sendInFlight.current = true;
    setSending(true);
    try {
      for (const item of queue) {
        const current = await store.getLatestVersion(blockId);
        if (session.current !== radioSession) break;
        if (current?.version !== item.frame.revision || current.publishedAt !== item.frame.publishedAt) {
          setMessage('The published plan changed. Review the current assignments before sending.');
          return;
        }
        const previous = sentRef.current.get(item.node);
        if (previous?.status === 'confirmed' && digestFor(previous.frame) === digestFor(item.frame)) continue;
        const sameAssignment = previous?.planterId === item.planterId &&
          digestFor(previous.frame) === digestFor(item.frame);
        recordSent(sameAssignment && previous ? previous : item);
        await radioSession.send(item.frame, packetId(), item.node);
      }
      if (session.current === radioSession) setMessage('Updates sent. Check the roster for each planter’s reply.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      sendInFlight.current = false;
      setSending(false);
    }
  };

  const acceptIncoming = async () => {
    const frame = incoming;
    const radioSession = session.current;
    const peer = parseRadioNodeId(reconnectTarget?.peerId ?? peerId);
    if (peer === null || confirming || isBoss || !frame || !radioSession || !blockId || !planterId || !latest ||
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
      setIncoming(null);
      await radioSession.send({ kind: 'confirmed', scope: frame.scope, revision: frame.revision, digest }, packetId(), peer);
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

  const radioReaders = latest ? radioReadersFor(latest, settings?.radioAssignmentReceipts ?? []) : new Set<string>();
  const baselineReaders = baseline ? readersFor(baseline, log) : new Set<string>();
  const roster = planters.map(planter => {
    const pin = pinnedRoster.find(item => item.planterId === planter.id);
    const sent = pin ? sentAssignments.get(pin.node) : undefined;
    const current = sent?.planterId === planter.id && sent.frame.revision === latest?.version && sent.frame.publishedAt === latest?.publishedAt
      ? sent : undefined;
    let reason: string | undefined;
    let ready: SentAssignment | undefined;
    const confirmed = radioReaders.has(planter.id) || current?.status === 'confirmed';
    const assignment = latest?.content.assignments.find(item => item.planterId === planter.id);
    const original = baseline?.content.assignments.find(item => item.planterId === planter.id);
    const unchanged = !!baseline && assignment?.pieceId === original?.pieceId && assignment?.cacheId === original?.cacheId;
    if (!confirmed && !current && isBoss && latest) {
      if (unchanged) reason = 'No assignment change';
      else if (!pin) reason = 'Save the verified radio for this planter.';
      else if (radioConnected && !connectedPeers.has(pin.node)) reason = 'Reconnect the boss radio to load this pairing.';
      else if (!baseline) reason = 'Publish a revision of the shared plan first.';
      else if (!baselineReaders.has(planter.id)) reason = `Import their confirmation of plan v${baseline.version} first.`;
      else {
        try {
          ready = { planterId: planter.id, node: pin.node, frame: assignmentFrameFor(latest, baseline, planter.id), status: 'pending' };
        } catch (error) {
          reason = error instanceof Error ? error.message : 'Share the full plan file for this revision.';
        }
      }
    }
    return { planter, pin, current, confirmed, ready, reason, assignment };
  });
  const readyAssignments = roster.flatMap(row => row.ready ? [row.ready] : []);

  const changeBinding = async (remove = false) => {
    if (!isBoss || !blockId || !targetPlanterId || bindingBusy || radioConnected || connectionBusy) return;
    setBindingBusy(true);
    try {
      const device = await store.getSettings();
      if (device?.role !== 'crew-boss') return;
      const bindings = device.crewRadioPeers ?? [];
      const crewRadioPeers = remove
        ? bindings.filter(item => item.blockId !== blockId || item.planterId !== targetPlanterId)
        : bindCrewRadio(bindings, {
            blockId, planterId: targetPlanterId, peerId: binding.node, peerPublicKey: binding.key,
          }, localId);
      await update({ crewRadioPeers });
      setBindingDraft(undefined);
      setMessage(remove ? 'Planter radio removed.' : 'Planter radio saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBindingBusy(false);
    }
  };

  const incomingPiece = incoming && latest?.content.pieces.find((piece) => piece.id === incoming.pieceId);
  const incomingCache = incoming && latest?.content.caches.find((cache) => cache.id === incoming.cacheId);

  const previousAssignment = latest && planterId
    ? activeRadioAssignment(settings?.confirmedRadioAssignment, latest, planterId) ?? assignmentFor(latest.content, planterId)
    : undefined;
  const previousPiece = latest?.content.pieces.find(piece => piece.id === previousAssignment?.pieceId);
  const previousCache = latest?.content.caches.find(cache => cache.id === previousAssignment?.cacheId);
  const canReviewIncoming = !isBoss && !!incoming && !!latest && !!planterId &&
    canAcceptAssignmentFrame(incoming, latest, planterId);

  const forgetRadio = async () => {
    try {
      await update({ planterRadioPair: undefined });
      setPairDraft(undefined);
      setSelected(null);
    } catch {
      setMessage('Cachelog could not clear the saved radio settings.');
    }
  };

  return {
    block, latest, isBoss, pairMatches, localId, peerId, peerKey, devices, selected,
    setSelected, rememberedRadio, chosenRadio, radioConnected, batteryLevel, state,
    message, confirming, incoming, targetPlanterId, setSelectedPlanterId,
    disconnectRadio, scan, stopScan, startLink, sendAssignments, acceptIncoming,
    reconnecting, connectionBusy,
    roster, readyAssignments, sending, binding, setBindingDraft, changeBinding, bindingBusy,
    incomingPiece, incomingCache,
    previousPiece, previousCache, canReviewIncoming, forgetRadio,
    setPairFields: (fields: typeof pairFields) => setPairDraft({ ...fields, scope: pairScope }),
  };
}

type CrewRadio = ReturnType<typeof useCrewRadio>;
const PlanterRadioContext = createContext<CrewRadio | null>(null);

export function PlanterRadioProvider({ children }: { children: ReactNode }) {
  const settings = useSettings();
  const isPlanter = settings.settings?.role === 'planter';
  const radio = useCrewRadio(isPlanter ? settings.settings?.activeBlockId : undefined, settings);
  return <PlanterRadioContext.Provider value={isPlanter ? radio : null}>{children}</PlanterRadioContext.Provider>;
}

export const usePlanterRadio = () => useContext(PlanterRadioContext);


