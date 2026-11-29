import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { usePlanterRadio, useCrewRadio } from '../ui/crewRadio';
import { Screen } from '../ui/Screen';
import { Body, InfoRow, Muted } from '../ui/Section';
import { useSettings } from '../ui/store';
import { colors, font, radius, spacing, touch } from '../ui/theme';

export default function MeshScreen() {
  const radio = usePlanterRadio();
  return radio ? <RadioPanel radio={radio} /> : <BlockRadioPanel />;
}

function BlockRadioPanel() {
  const { blockId } = useLocalSearchParams<{ blockId?: string }>();
  const settings = useSettings();
  const radio = useCrewRadio(blockId || settings.settings?.activeBlockId, settings);
  return <RadioPanel radio={radio} />;
}

function RadioPanel({ radio }: { radio: ReturnType<typeof useCrewRadio> }) {
  const {
    block, latest, isBoss, pairMatches, localId, peerId, peerKey, devices, selected,
    setSelected, rememberedRadio, chosenRadio, radioConnected, batteryLevel, state,
    message, confirming, incoming, targetPlanterId, setSelectedPlanterId,
    disconnectRadio, scan, stopScan, startLink, sendAssignment, retryAssignment, acceptIncoming,
    reconnecting, connectionBusy,
    selectedPlanter, radioReaders, sendPreview, incomingPiece, incomingCache,
    previousPiece, previousCache, canReviewIncoming, forgetRadio, setPairFields,
  } = radio;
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
        <Text style={styles.label}>Peer node ID (hex)</Text>
        <TextInput accessibilityLabel="Peer node ID" value={peerId} onChangeText={(value) => setPairFields({ localId, peerId: value, peerKey })} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. 5678abcd" placeholderTextColor={colors.textFaint} style={styles.input} />
        <Text style={styles.label}>Peer public key (hex or base64)</Text>
        <TextInput accessibilityLabel="Peer public key" value={peerKey} onChangeText={(value) => setPairFields({ localId, peerId, peerKey: value })} autoCapitalize="characters" autoCorrect={false} placeholder="Paste the verified public key" placeholderTextColor={colors.textFaint} style={styles.input} />
        {pairMatches && state !== 'connecting' ? (
          <Button title="Forget saved radio settings" variant="ghost" onPress={() => { void forgetRadio(); }} />
        ) : null}
        <Button title={state === 'connecting' ? 'Connecting…' : !selected && rememberedRadio ? 'Reconnect saved radio' : 'Connect radio'} size="big" busy={connectionBusy} onPress={() => { void startLink(); }} />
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
            ? 'You can use Today, Map, and Plan while Cachelog is open.'
            : 'Connect your crew radio to receive changes from your crew boss.'}</Muted>}
        </Card>
      )}
      {message ? <Card tone={state === 'error' ? 'warning' : undefined} title={state === 'pending' ? 'Pending' : state === 'delivered' ? 'Delivered · awaiting confirmation' : state === 'confirmed' ? isBoss ? 'Confirmed by paired phone' : 'Confirmation sent' : 'Radio status'}><Body>{message}</Body></Card> : null}
      {radioConnected ? (
        <Button title="Disconnect radio" variant="secondary" onPress={() => { void disconnectRadio(); }} />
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
