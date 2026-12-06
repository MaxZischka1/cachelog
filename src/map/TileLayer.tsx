/**
 * Basemap raster tiles drawn as plain RN images in the picture map's content space (they move and
 * scale with the camera). A tile the server does not have shows the next zoom out, cropped, or
 * nothing; it never shows an error. Needs no native map library.
 */
import React, { memo, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { tileUri } from './tileCache';
import { parentOf, tileRect, type MapFrame, type TileRef, type TileSource } from './tiles';

/** How many zoom levels out a missing tile may borrow from. */
const MAX_BORROW = 5;

const Tile = memo(function Tile({ src, tile, rect }: { src: TileSource; tile: TileRef; rect: { x: number; y: number; size: number } }) {
  const [state, setState] = useState<{ level: number; uri: string | null }>({ level: 0, uri: null });
  /** First level to try; moves out when an image fails to load (a web 404). */
  const [from, setFrom] = useState(0);
  useEffect(() => setFrom(0), [src, tile.z, tile.x, tile.y]);

  useEffect(() => {
    let live = true;
    (async () => {
      let t = tile;
      for (let i = 0; i < from; i++) t = parentOf(t).tile;
      for (let level = from; level <= MAX_BORROW && t.z >= src.minZoom; level++) {
        const uri = await tileUri(src, t);
        if (!live) return;
        if (uri) {
          setState({ level, uri });
          return;
        }
        t = parentOf(t).tile;
      }
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [src, tile.z, tile.x, tile.y, from]);

  if (!state.uri) return null;

  const k = Math.pow(2, state.level);
  // Overlap by a hair so seams do not show while the layer is scaled.
  const size = rect.size + 0.6;
  const subX = tile.x - Math.floor(tile.x / k) * k;
  const subY = tile.y - Math.floor(tile.y / k) * k;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: rect.x, top: rect.y, width: size, height: size, overflow: 'hidden' }}>
      <Image
        source={{ uri: state.uri }}
        resizeMode="stretch"
        onError={() => {
          setState({ level: state.level, uri: null });
          if (state.level < MAX_BORROW) setFrom(state.level + 1);
        }}
        style={{ position: 'absolute', width: size * k, height: size * k, left: -subX * size, top: -subY * size }}
      />
    </View>
  );
});

export interface TileLayerProps {
  src: TileSource;
  frame: Pick<MapFrame, 'ox' | 'oy' | 'mpu'>;
  tiles: TileRef[];
}

/** Draws the current tiles, and for a moment the previous zoom's tiles underneath so a zoom does not flash. */
export function TileLayer({ src, frame, tiles }: TileLayerProps) {
  const z = tiles[0]?.z ?? -1;
  const [under, setUnder] = useState<{ z: number; tiles: TileRef[] } | null>(null);
  const [last, setLast] = useState<{ z: number; tiles: TileRef[] }>({ z, tiles });

  useEffect(() => {
    if (z < 0) return;
    if (last.z !== z && last.z >= 0) setUnder(last);
    setLast({ z, tiles });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles]);

  useEffect(() => {
    if (!under) return;
    const id = setTimeout(() => setUnder(null), 1800);
    return () => clearTimeout(id);
  }, [under]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {under && under.z !== z ? under.tiles.map((t) => <Tile key={`u${t.z}/${t.x}/${t.y}`} src={src} tile={t} rect={tileRect(frame, t)} />) : null}
      {tiles.map((t) => <Tile key={`${t.z}/${t.x}/${t.y}`} src={src} tile={t} rect={tileRect(frame, t)} />)}
    </View>
  );
}
