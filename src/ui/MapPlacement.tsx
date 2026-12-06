import React, { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Block, LngLat, VectorLayer } from '../core/types';
import { mapBoundsCorners, parseMapBounds } from '../import/mapBounds';
import type { MapBounds } from '../import/types';
import type { MapPin } from '../map';
import { Button } from './Button';
import { registerMapPlacement, type MapPlacementSource } from './mapPlacementController';
import { makeStyles, useColors } from './appearance';
import { font, radii, spacing } from './theme';

type PlacementRequest = MapPlacementSource & { finish: (bounds?: MapBounds) => void };

const nativeMap: typeof import('../map') | null = Platform.OS === 'web' ? null : require('../map');
const mapAvailable = nativeMap?.mapAvailable ?? false;
const BlockMap = nativeMap?.BlockMap;

const EMPTY_BLOCK: Block = { id: 'placement', name: '', pricesCents: {}, emergency: {}, layers: [], createdAt: '' };

export function MapPlacementHost() {
  const pending = useRef<PlacementRequest | null>(null);
  const [request, setRequest] = useState<PlacementRequest | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web' || (!mapAvailable && Platform.OS !== 'ios')) return;
    const unregister = registerMapPlacement((source) => {
      if (pending.current) return Promise.reject(new Error('Finish placing the open map before importing another.'));
      return new Promise((resolve) => {
        const next: PlacementRequest = {
          ...source,
          finish: (bounds) => {
            pending.current = null;
            setRequest(null);
            resolve(bounds);
          },
        };
        pending.current = next;
        setRequest(next);
      });
    });
    return () => {
      unregister();
      pending.current?.finish();
    };
  }, []);

  if (!request) return null;
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => request.finish()}>
      <PlacementDialog request={request} />
    </Modal>
  );
}

function PlacementDialog({ request }: { request: PlacementRequest }) {
  const colors = useColors();
  const styles = useStyles();
  const [entry, setEntry] = useState(!mapAvailable);
  const [value, setValue] = useState('');
  const [northwest, setNorthwest] = useState<LngLat>();
  const [bounds, setBounds] = useState<MapBounds>();
  const [error, setError] = useState('');
  const [previewUri, setPreviewUri] = useState<string>();
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    let active = true;
    request.preview?.().then(
      (uri) => { if (active) setPreviewUri(uri); },
      () => { if (active) setPreviewFailed(true); },
    );
    return () => { active = false; };
  }, [request]);

  const place = (point: LngLat) => {
    if (bounds) return;
    setError('');
    if (!northwest) {
      setNorthwest(point);
      return;
    }
    const next = { west: northwest[0], north: northwest[1], east: point[0], south: point[1] };
    try {
      mapBoundsCorners(next);
      setBounds(next);
    } catch {
      setError('Tap a point east and south of the upper-left corner.');
    }
  };

  const reset = () => {
    setNorthwest(undefined);
    setBounds(undefined);
    setError('');
  };

  const confirm = () => {
    if (!entry) {
      if (bounds) request.finish(bounds);
      return;
    }
    try {
      request.finish(parseMapBounds(value));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const area: VectorLayer = {
    id: 'placement-outline',
    kind: 'vector',
    name: 'Proposed bounds',
    geojson: { type: 'FeatureCollection', features: [] },
  };
  if (bounds) {
    const corners = mapBoundsCorners(bounds);
    area.geojson.features = [{
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[...corners, corners[0]]] },
      properties: {},
    }];
  }
  const block = request.block ?? EMPTY_BLOCK;
  const pins: MapPin[] = [];
  if (northwest) pins.push({ id: 'placement-nw', position: northwest, label: 'Upper left', tone: 'info' });
  if (bounds) pins.push({ id: 'placement-se', position: [bounds.east, bounds.south], label: 'Lower right', tone: 'info' });
  const instruction = bounds
    ? 'Check that the map edges match the marked area.'
    : northwest
      ? 'Tap where the lower-right corner belongs.'
      : 'Pan and zoom to the site, then tap where the upper-left corner belongs.';
  const description = (
    <>
      <Text style={styles.name} numberOfLines={1}>{request.name}</Text>
      <Text style={styles.body}>Use a flat, north-up map. Match the outer edges of the entire page or image.</Text>
      {previewUri && !previewFailed ? (
        <Image accessibilityLabel="Map page preview" source={{ uri: previewUri }} resizeMode="contain" style={styles.preview} onError={() => setPreviewFailed(true)} />
      ) : null}
    </>
  );
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Place map</Text>
          <Button title="Cancel" size="small" variant="ghost" onPress={() => request.finish()} />
        </View>
        {entry ? (
          <ScrollView style={styles.flex} contentContainerStyle={styles.description} keyboardShouldPersistTaps="handled">
            {description}
            <Text style={styles.body}>Enter the west, south, east and north edges in WGS84 decimal degrees. Separate values with commas.</Text>
            <TextInput
              accessibilityLabel="West, south, east and north map edges"
              placeholder="-121.96, 53.06, -121.60, 53.50"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              value={value}
              onChangeText={setValue}
            />
          </ScrollView>
        ) : (
          BlockMap ? <>
            <View style={styles.description}>
              {description}
              <Text style={styles.instruction}>{instruction}</Text>
            </View>
            <BlockMap block={{ ...block, layers: [...block.layers, area] }} plan={null} pins={pins}
              mode={bounds ? { kind: 'view' } : { kind: 'place-point', onPlace: place }} style={styles.flex} />
          </> : null
        )}
        <View style={styles.footer}>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Button title="Use this placement" disabled={!entry && !bounds} onPress={confirm} />
          <View style={styles.actions}>
            {!entry && northwest ? <Button title="Reset corners" size="small" variant="ghost" onPress={reset} /> : null}
            {mapAvailable ? (
              <Button title={entry ? 'Choose on map' : 'Enter coordinates'} size="small" variant="ghost"
                onPress={() => { setEntry(!entry); setError(''); }} />
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  title: { fontSize: font.large, fontWeight: '700', color: colors.text },
  description: { gap: spacing.sm, padding: spacing.lg },
  name: { fontSize: font.body, fontWeight: '700', color: colors.text },
  body: { fontSize: font.small, color: colors.textMuted },
  instruction: { fontSize: font.body, color: colors.text },
  preview: { height: 112, width: '100%', backgroundColor: colors.surface, borderRadius: radii.control },
  input: { color: colors.text, fontSize: font.body, borderColor: colors.border, borderWidth: 1, borderRadius: radii.control, padding: spacing.md },
  footer: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  error: { fontSize: font.small, color: colors.warning },
}));
