import { includesPlanter, PLAN_FOR_OTHER_ACCOUNT } from '../core/planterAccess';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { parsePlanFile } from '../core/plan';
import { confirm, showError } from '../ui/alerts';
import { pickFile, readTextFile } from '../ui/files';
import { useBump, useStore } from '../ui/store';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { bossRadioOf, radioLabel } from '../ui/crewJoin';
import { usePlanterRadio, useBossRadio, type ContactStatus, type JoinOffer, type useCrewRadio } from '../ui/crewRadio';
import type { ScannedRadio } from '../ui/meshBle';
import { formatJoinCode } from '../mesh/join';
import { useSendUpdates } from '../ui/hooks/useSendUpdates';
import { Screen } from '../ui/Screen';
import { Body, InfoRow, Muted } from '../ui/Section';
import { makeStyles, useColors } from '../ui/appearance';
import { font, radius, spacing, touch } from '../ui/theme';

export default function MeshScreen() {
  const planter = usePlanterRadio();
  const boss = useBossRadio();
  const { blockId } = useLocalSearchParams<{ blockId?: string }>();
  const selectBlock = boss?.selectBlock;
  const [switchError, setSwitchError] = React.useState('');
  useEffect(() => {
    let current = true;
    if (blockId && selectBlock) {
      selectBlock(blockId).then(() => { if (current) setSwitchError(''); })
        .catch(() => { if (current) setSwitchError('Could not open this block’s radio settings. Reopen Crew radio to try again.'); });
    }
    return () => { current = false; };
  }, [blockId, selectBlock]);
  if (boss && blockId && boss.block?.id !== blockId) {
    return <Screen><Muted>{switchError || 'Opening block radio…'}</Muted></Screen>;
  }
  const radio = planter ?? boss;
  return radio ? <RadioPanel radio={radio} /> : <Screen><Muted>Radio unavailable for this account.</Muted></Screen>;
}

function RadioPanel({ radio }: { radio: ReturnType<typeof useCrewRadio> }) {
  const colors = useColors();
  const styles = useStyles();
  const {
    block, latest, isBoss, pairMatches, localId, peerId, peerKey, devices, selected,
    setSelected, rememberedRadio, chosenRadio, radioConnected, batteryLevel, state,
    message, confirming, incoming, targetPlanterId, setSelectedPlanterId,
    disconnectRadio, scan, stopScan, startLink, sendAssignments, acceptIncoming,
    reconnecting, connectionBusy,
    roster, readyAssignments, sending, binding, setBindingDraft, changeBinding, bindingBusy,
    incomingPiece, incomingCache,
    previousPiece, previousCache, canReviewIncoming, forgetRadio, setPairFields,
    ownRadio, contactStatus, joinOffers, joinNote, joinBusy, allowJoin, declineJoin, joinWithRadio, connectBossRadio,
    bossFromFile, awaitingBoss, planterJoinView, bossChanged,
  } = radio;
  const updates = useSendUpdates(block?.id);
  const [advanced, setAdvanced] = React.useState(false);
  const [pickedPlanter, setPickedPlanter] = React.useState<string | undefined>();
  const store = useStore();
  const bump = useBump();

  /** A plan file this phone already has is skipped by the importer, so offer a way to read just the radio from it. */
  const readBossRadioFromFile = async () => {
    try {
      const picked = await pickFile();
      if (!picked || !block) return;
      const file = parsePlanFile(await readTextFile(picked.uri));
      if (!includesPlanter(file.version, await store.getSettings())) throw new Error(PLAN_FOR_OTHER_ACCOUNT);
      if (file.block.id !== block.id) throw new Error('That plan file is for a different block.');
      if (!bossRadioOf(file.block)) throw new Error('That plan file does not name your crew boss’s radio. Ask them to connect their radio, then share the plan again.');
      await store.saveBlock({ ...block, bossRadio: file.block.bossRadio });
      bump();
    } catch (error) {
      showError('Could not read the crew boss radio', error);
    }
  };
  useEffect(() => stopScan, [stopScan]);

  const tapRadio = async (device: ScannedRadio) => {
    if (isBoss) { await connectBossRadio(device); return; }
    if (bossChanged) {
      const ok = await confirm(
        'Crew boss radio changed',
        `This plan names a different crew boss radio (${bossFromFile ? radioLabel(bossFromFile.node) : ''}) than the one saved on this phone. Only continue if your crew boss told you they changed radios.`,
        'Use the new radio', true,
      );
      if (!ok) return;
      await joinWithRadio(device, true);
      return;
    }
    await joinWithRadio(device);
  };

  const allow = async (offer: JoinOffer) => {
    const result = await allowJoin(offer.session);
    if (result !== 'needs-confirm') return;
    const ok = await confirm(
      `Replace ${offer.planterName}’s radio?`,
      `${offer.planterName} already has radio ${offer.replaces} saved. Allowing radio ${offer.radio} replaces it, and the old radio stops being trusted.`,
      'Replace radio', true,
    );
    if (ok) await allowJoin(offer.session, true);
  };

  const holdsText = (status?: ContactStatus) => status === 'verified' ? 'Saved on your radio and checked'
    : status === 'key-only' ? 'Saved on your radio, not marked verified'
    : status === 'checking' ? 'Checking…' : status === 'missing' ? 'Your radio did not confirm saving it' : 'Not checked yet';

  const findRadios = (onPick: (device: ScannedRadio) => void, hint: string) => (
    <>
      <Button title={state === 'scanning' ? 'Stop searching' : 'Find my radio'} variant="secondary" disabled={connectionBusy} onPress={() => { if (state === 'scanning') stopScan(); else void scan(); }} />
      {devices.map((device) => (
        <Pressable key={device.id} accessibilityRole="button" accessibilityLabel={`Use ${device.name}`} disabled={connectionBusy}
          accessibilityState={{ selected: selected?.id === device.id }}
          onPress={() => onPick(device)} style={[styles.radio, selected?.id === device.id && styles.radioSelected]}>
          <Text style={styles.radioName}>{device.name}</Text><Text style={styles.radioId}>{hint}</Text>
        </Pressable>
      ))}
      {state === 'scanning' && !devices.length ? <Muted>Looking for radios. Turn yours on and keep it close.</Muted> : null}
    </>
  );

  return (
    <Screen footer={canReviewIncoming && radioConnected ? (
      <Button title="Confirm this assignment" size="big" busy={confirming} onPress={() => { void acceptIncoming(); }} />
    ) : undefined}>
      <Stack.Screen options={{ title: 'Crew radio' }} />
      <Card title={block?.name || 'Crew radio'}>
        <InfoRow label="Plan on this phone" value={latest ? `v${latest.version}` : 'No plan loaded'} />
        {radioConnected ? <InfoRow label="Connected radio" value={chosenRadio?.name ?? 'Crew radio'} /> : null}
        {radioConnected && ownRadio ? <InfoRow label="This radio" value={`Radio ${radioLabel(ownRadio.node)}`} /> : null}
        {radioConnected ? <InfoRow label="Radio battery" value={
          batteryLevel === undefined ? 'Waiting for reading' :
            batteryLevel > 100 ? 'On external power' : `${batteryLevel}%`
        } /> : null}
        {radioConnected && !isBoss && bossFromFile ? (
          <InfoRow label={`Crew boss radio ${radioLabel(bossFromFile.node)}`} value={holdsText(contactStatus.get(bossFromFile.node))} />
        ) : null}
        {!radioConnected ? <Muted>Connect a radio to {isBoss ? 'send assignment changes' : 'receive assignment changes'} without cell service.</Muted> : null}
      </Card>

      {!isBoss && block ? (
        <Card title="Crew updates">
          <InfoRow label="Awaiting boss receipt" value={String(radio.bagSync.pending)} />
          <InfoRow label="Saved by boss phone" value={String(radio.bagSync.delivered)} />
          {radio.bagSync.fileOnly ? <Muted>{radio.bagSync.fileOnly} to share as a file.</Muted> : null}
          {radio.bagSync.fileOnly || radio.bagSync.pending ? (
            <Button title="Share my day as a file" variant="secondary" busy={updates.sending} onPress={updates.send} />
          ) : null}
        </Card>
      ) : null}
      {planterJoinView ? (
        <Card tone="warning" title="Waiting for your crew boss">
          {planterJoinView.state === 'allowed' ? <Body>Your crew boss allowed this radio.</Body>
            : planterJoinView.state === 'expired' ? (
              <Body>The request timed out. Your crew boss has not allowed this radio. Tap your radio again to ask again.</Body>
            ) : planterJoinView.state === 'offline' ? (
              <Body>Your radio is not connected. Reconnect it to finish asking your crew boss.</Body>
            ) : planterJoinView.code ? (
              <>
                <Body>Show this code to your crew boss. They must see the same six digits before they allow your radio.</Body>
                <Text style={styles.code} accessibilityLabel={`Code ${planterJoinView.code.split('').join(' ')}`}>{formatJoinCode(planterJoinView.code)}</Text>
                <Muted>Your crew boss has not allowed this radio yet.</Muted>
              </>
            ) : <Body>Asking your crew boss. They need Blockline open with their radio connected and in range.</Body>}
        </Card>
      ) : null}
      {isBoss && radioConnected ? (
        <Card title={joinOffers.length ? 'Radios asking to join' : 'Radios asking to join'}>
          {joinOffers.length ? null : <Muted>No planter radio is asking right now. Ask a planter to tap their radio on their phone.</Muted>}
          {joinOffers.map(offer => (
            <Card key={offer.session} tone="warning">
              <Text style={styles.radioName}>{offer.planterName}, radio {offer.radio}. Allow?</Text>
              <Text style={styles.code} accessibilityLabel={`Code ${offer.code.split('').join(' ')}`}>{formatJoinCode(offer.code)}</Text>
              <Muted>Allow only if {offer.planterName}’s phone shows this same code. If it does not, tap Not them.</Muted>
              {offer.competing ? <Body>{offer.competing === 1 ? 'Another radio is' : 'Other radios are'} also asking to be {offer.planterName}. Check the code carefully.</Body> : null}
              {offer.replaces ? <Body>{offer.planterName} already has radio {offer.replaces} saved. Allowing replaces it.</Body> : null}
              {offer.conflict ? <Body>{offer.conflict}</Body> : null}
              <Button title={offer.replaces ? `Replace ${offer.planterName}’s radio` : 'Code matches. Allow'} size="big" busy={joinBusy}
                disabled={!!offer.conflict} onPress={() => { void allow(offer); }} />
              <Button title="Not them" variant="secondary" disabled={joinBusy} onPress={() => declineJoin(offer.session)} />
            </Card>
          ))}
          {joinNote ? <Muted>{joinNote}</Muted> : null}
        </Card>
      ) : null}
      {reconnecting ? (
        <Card title="Reconnecting to your radio">
          <Muted>Keep the radio on and close to your iPhone.</Muted>
          <Button title="Cancel reconnect" variant="secondary" onPress={() => { void disconnectRadio(); }} />
        </Card>
      ) : null}

      {!radioConnected && !reconnecting ? <Card title={isBoss ? 'Connect your radio' : 'Pair with your crew boss'}>
        {isBoss ? (
          <Muted>Turn your radio on and tap it below once. Blockline reads its ID and key from the radio. Planters will tap their own radios and ask to join.</Muted>
        ) : bossFromFile ? (
          <Muted>Turn your radio on and tap it below once. Your crew boss will see your name and a six-digit code, and must allow it.</Muted>
        ) : (
          <Muted>This plan does not name your crew boss’s radio. Ask for the plan file again after the boss has connected their radio, or enter the boss radio under Advanced.</Muted>
        )}
        {isBoss || bossFromFile || pairMatches ? findRadios(device => { void tapRadio(device); }, 'Tap to use this radio') : null}
        {!isBoss && !bossFromFile && block ? (
          <Button title="Read boss radio from a plan file" variant="secondary" onPress={() => { void readBossRadioFromFile(); }} />
        ) : null}
        {bossChanged ? <Body>The plan names a different crew boss radio than the one saved on this phone. You will be asked to approve the change.</Body> : null}
        {pairMatches && state !== 'connecting' ? (
          <Button title="Forget saved radio settings" variant="ghost" onPress={() => { void forgetRadio(); }} />
        ) : null}
        <Button title={advanced ? 'Hide advanced' : 'Advanced: enter IDs by hand'} variant="ghost" onPress={() => setAdvanced(value => !value)} />
      </Card> : null}

      {!radioConnected && !reconnecting && advanced ? <Card title="Advanced: connect by hand">
        <Muted>Only if tapping your radio does not work. Verify the node IDs and public key from the radios themselves. A typed node ID is checked against what the radio reports.</Muted>
        {findRadios(device => setSelected(device), 'Tap to select')}
        {chosenRadio ? <InfoRow label="Selected radio" value={chosenRadio.name} /> : null}
        <Text style={styles.label}>This radio’s node ID (hex, optional)</Text>
        <TextInput accessibilityLabel="This radio node ID" value={localId} onChangeText={(value) => setPairFields({ localId: value, peerId, peerKey })} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. 1234abcd" placeholderTextColor={colors.textFaint} style={styles.input} />
        {!isBoss ? (
          <>
            <Text style={styles.label}>Peer node ID (hex)</Text>
            <TextInput accessibilityLabel="Peer node ID" value={peerId} onChangeText={(value) => setPairFields({ localId, peerId: value, peerKey })} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. 5678abcd" placeholderTextColor={colors.textFaint} style={styles.input} />
            <Text style={styles.label}>Peer public key (hex or base64)</Text>
            <TextInput accessibilityLabel="Peer public key" value={peerKey} onChangeText={(value) => setPairFields({ localId, peerId, peerKey: value })} autoCapitalize="none" autoCorrect={false} placeholder="Paste the verified public key" placeholderTextColor={colors.textFaint} style={styles.input} />
          </>
        ) : null}
        {pairMatches && state !== 'connecting' ? (
          <Button title="Forget saved radio settings" variant="ghost" onPress={() => { void forgetRadio(); }} />
        ) : null}
        <Button title={state === 'connecting' ? 'Connecting…' : !selected && rememberedRadio ? 'Reconnect saved radio' : 'Connect radio'} size="big" disabled={bindingBusy} busy={connectionBusy} onPress={() => { void startLink(); }} />
      </Card> : null}

      {isBoss ? (
        <Card title={radioConnected ? 'Crew assignments' : 'Pair planter radios'}>
          {radioConnected ? (
            <Button
              title={readyAssignments.length === 1 ? 'Send 1 update' : `Send ${readyAssignments.length} updates`}
              size="big"
              busy={sending}
              disabled={!readyAssignments.length}
              onPress={() => { void sendAssignments(readyAssignments); }}
            />
          ) : <Muted>Connect your radio to allow planter radios and send changes. Each planter taps their own radio and you allow it here.</Muted>}
          {roster.map(({ planter, pin, current, confirmed, ready, reason, assignment }) => {
            const piece = latest?.content.pieces.find((item) => item.id === assignment?.pieceId);
            const cache = latest?.content.caches.find((item) => item.id === assignment?.cacheId);
            const selected = targetPlanterId === planter.id;
            // The first planter is the default target; only a radio the boss picked is drawn as selected.
            const picked = selected && pickedPlanter === planter.id;
            const status = confirmed ? 'Confirmed by planter'
              : current?.dispatch.status === 'delivered' ? 'Delivered · awaiting confirmation'
              : current ? 'Awaiting delivery'
              : ready ? 'Ready to send'
              : reason ?? 'Radio saved';
            return (
              <React.Fragment key={planter.id}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: picked }}
                  disabled={bindingBusy || connectionBusy}
                  onPress={() => { setPickedPlanter(planter.id); setSelectedPlanterId(planter.id); }}
                  style={[styles.radio, picked && styles.radioSelected]}
                >
                  <Text style={styles.radioName}>{planter.name}</Text>
                  <Text style={styles.radioId}>{assignment ? `${piece?.name ?? 'Piece unavailable'} · ${cache?.name ?? 'No cache assigned'}` : 'Unassigned'}</Text>
                  <Text style={styles.radioId}>{radioConnected || confirmed || current ? status : pin ? 'Radio saved' : 'Radio needed'}</Text>
                </Pressable>
                {selected && radioConnected && !confirmed && (current || ready) ? (
                  <Button
                    title={current ? `Retry update to ${planter.name}` : `Send update to ${planter.name}`}
                    variant="secondary"
                    disabled={sending}
                    onPress={() => { const item = current ?? ready; if (item) void sendAssignments([item]); }}
                  />
                ) : null}
                {selected && !radioConnected && advanced ? (
                  <>
                    <Text style={styles.label}>{planter.name}’s node ID (hex)</Text>
                    <TextInput
                      accessibilityLabel={`${planter.name}’s node ID`}
                      editable={!bindingBusy && !connectionBusy}
                      value={binding.node}
                      onChangeText={node => setBindingDraft({ ...binding, node })}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      style={styles.input}
                    />
                    <Text style={styles.label}>{planter.name}’s public key</Text>
                    <TextInput
                      accessibilityLabel={`${planter.name}’s public key`}
                      editable={!bindingBusy && !connectionBusy}
                      value={binding.key}
                      onChangeText={key => setBindingDraft({ ...binding, key })}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                    />
                    <Button title={`Save ${planter.name}’s radio`} variant="secondary" busy={bindingBusy} disabled={connectionBusy} onPress={() => { void changeBinding(); }} />
                    {pin ? (
                      <Button title={`Remove ${planter.name}’s radio`} variant="ghost" disabled={bindingBusy || connectionBusy}
                        onPress={() => { void changeBinding(true); }} />
                    ) : null}
                  </>
                ) : null}
              </React.Fragment>
            );
          })}
          {radioConnected ? <Muted>Share the full plan file for changes to boundaries, cache locations, or hazards.</Muted> : null}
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
            ? 'You can use Today, Map, and Plan while Blockline is open.'
            : 'Connect your crew radio to receive changes from your crew boss.'}</Muted>}
        </Card>
      )}
      {message ? <Card tone={state === 'error' ? 'warning' : undefined} title={state === 'confirmed' ? 'Confirmation sent' : 'Radio status'}><Body>{message}</Body></Card> : null}
      {radioConnected ? (
        <Button title="Disconnect radio" variant="secondary" onPress={() => { void disconnectRadio(); }} />
      ) : null}
      <Muted>Radio assignments use the map already on this phone. Import the full plan for new boundaries, cache locations, or hazards.</Muted>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  radio: { minHeight: touch.min, padding: spacing.md, borderRadius: radius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 3 },
  radioSelected: { borderColor: colors.primaryInk, backgroundColor: colors.primaryMuted },
  radioName: { color: colors.text, fontSize: font.body, fontWeight: '700' },
  radioId: { color: colors.textMuted, fontSize: font.small },
  code: { color: colors.text, fontSize: font.huge, fontWeight: '800', letterSpacing: 4, textAlign: 'center', fontVariant: ['tabular-nums'] },
  label: { color: colors.text, fontSize: font.body, fontWeight: '600' },
  input: { minHeight: touch.min, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: colors.surface, color: colors.text, fontSize: font.body },
}));
