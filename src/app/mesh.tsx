import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { usePlanterRadio, useBossRadio, type useCrewRadio } from '../ui/crewRadio';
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
  return radio ? <RadioPanel radio={radio} /> : <Screen><Muted>Choose your crew role to set up a radio.</Muted></Screen>;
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
  } = radio;
  const updates = useSendUpdates(block?.id);
  useEffect(() => stopScan, [stopScan]);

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

      {!isBoss && block ? (
        <Card title="Crew updates">
          <InfoRow label="Awaiting boss receipt" value={String(radio.bagSync.pending)} />
          <InfoRow label="Saved by boss phone" value={String(radio.bagSync.delivered)} />
          {radio.bagSync.fileOnly ? <Muted>{radio.bagSync.fileOnly} to send using the crew update file.</Muted> : null}
          {radio.bagSync.fileOnly || radio.bagSync.pending ? (
            <Button title="Share crew update file" variant="secondary" busy={updates.sending} onPress={updates.send} />
          ) : null}
        </Card>
      ) : null}
      {reconnecting ? (
        <Card title="Reconnecting to your radio">
          <Muted>Keep the radio on and close to your iPhone.</Muted>
          <Button title="Cancel reconnect" variant="secondary" onPress={() => { void disconnectRadio(); }} />
        </Card>
      ) : null}

      {!radioConnected && !reconnecting ? <Card title="Connect a radio">
        <Muted>Verify the node IDs and peer public key from the radios themselves before connecting. This app does not discover or trust keys automatically.</Muted>
        <Button title={state === 'scanning' ? 'Stop scanning' : 'Find nearby Meshtastic radios'} variant="secondary" disabled={connectionBusy} onPress={() => { if (state === 'scanning') stopScan(); else void scan(); }} />
        {devices.map((radio) => (
          <Pressable key={radio.id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === radio.id }} onPress={() => setSelected(radio)} style={[styles.radio, selected?.id === radio.id && styles.radioSelected]}>
            <Text style={styles.radioName}>{radio.name}</Text><Text style={styles.radioId}>{radio.id}</Text>
          </Pressable>
        ))}
        {chosenRadio ? <InfoRow label="Selected radio" value={chosenRadio.name} /> : null}
        <Text style={styles.label}>This radio’s node ID (hex)</Text>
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
          ) : <Muted>Select a planter and save the node ID and public key from their radio.</Muted>}
          {roster.map(({ planter, pin, current, confirmed, ready, reason, assignment }) => {
            const piece = latest?.content.pieces.find((item) => item.id === assignment?.pieceId);
            const cache = latest?.content.caches.find((item) => item.id === assignment?.cacheId);
            const selected = targetPlanterId === planter.id;
            const status = confirmed ? 'Confirmed by planter'
              : current?.dispatch.status === 'delivered' ? 'Delivered · awaiting confirmation'
              : current ? 'Awaiting delivery'
              : ready ? 'Ready to send'
              : reason ?? 'Radio saved';
            return (
              <React.Fragment key={planter.id}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={bindingBusy || connectionBusy}
                  onPress={() => setSelectedPlanterId(planter.id)}
                  style={[styles.radio, selected && styles.radioSelected]}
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
                {selected && !radioConnected ? (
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
            ? 'You can use Today, Map, and Plan while Cachelog is open.'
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
  label: { color: colors.text, fontSize: font.body, fontWeight: '600' },
  input: { minHeight: touch.min, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: colors.surface, color: colors.text, fontSize: font.body },
}));
