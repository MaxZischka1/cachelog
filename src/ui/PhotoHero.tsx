import React from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';
import { useColors } from './appearance';

/**
 * A field scene across the top of a screen: a cutblock drawn flat in the website's colours, with
 * layered ridges, a ragged treeline, slash in the foreground and a stake with pink flagging tape.
 * It is drawn, not a photo, so it ships in the app at no size cost, works offline and holds no one's
 * picture. Pass `source` to lay a photo over it instead. The scene fades into the spruce band at the
 * bottom so the words laid over it (`children`, pinned bottom-left) stay readable.
 * Screen readers skip the scene and read only the words.
 */
export function PhotoHero({ height, source, children }: { height: number; source?: ImageSourcePropType; children?: React.ReactNode }) {
  const colors = useColors();
  const art = colors.illustration;
  return (
    <View style={[styles.wrap, { height, backgroundColor: colors.band }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 280" preserveAspectRatio="xMidYMax slice" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Defs>
          <LinearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={art.heroSkyTop} />
            <Stop offset="1" stopColor={art.heroSkyBottom} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="280" fill="url(#heroSky)" />
        {/* Far ridges */}
        <Path d="M0 120 L40 104 L78 112 L120 92 L168 108 L214 88 L262 104 L306 90 L352 106 L400 96 L400 280 L0 280 Z" fill={art.heroRidgeFar} />
        <Path d="M0 146 L52 132 L96 140 L150 124 L204 138 L250 126 L300 140 L354 128 L400 136 L400 280 L0 280 Z" fill={art.heroRidgeNear} />
        {/* Treeline left standing at the block edge */}
        <Path d={treeline(0, 400, 168, 14)} fill={art.heroTreeline} />
        {/* The cutblock: open ground with a few lines of slash */}
        <Path d="M0 182 L400 176 L400 280 L0 280 Z" fill={art.heroGround} />
        <G stroke={art.heroSlash} strokeWidth={2} strokeLinecap="round" opacity={0.8}>
          <Path d="M30 214 L92 206" />
          <Path d="M140 232 L196 238" />
          <Path d="M250 204 L318 212" />
          <Path d="M60 252 L104 246" />
          <Path d="M300 248 L372 240" />
        </G>
        {/* Stake with flagging tape */}
        <Path d="M318 238 L322 170" stroke={art.heroStake} strokeWidth={3} strokeLinecap="round" />
        <Polygon points="322,172 352,166 346,175 354,183 323,186" fill={colors.tape} />
      </Svg>
      {source ? <Image source={source} resizeMode="cover" style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors accessible={false} /> : null}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Defs>
          <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.band} stopOpacity={0} />
            <Stop offset="0.5" stopColor={colors.band} stopOpacity={0.25} />
            <Stop offset="1" stopColor={colors.band} stopOpacity={0.94} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroFade)" />
      </Svg>
      <View style={styles.words}>{children}</View>
    </View>
  );
}

/** A ragged spruce treeline: narrow peaks of uneven height along a base line. */
function treeline(x0: number, x1: number, base: number, step: number): string {
  let d = `M${x0} ${base + 20}`;
  let i = 0;
  for (let x = x0; x <= x1; x += step, i++) {
    const h = 18 + ((i * 7) % 5) * 5 + (i % 3) * 3;
    d += ` L${x} ${base} L${x + step / 2} ${base - h}`;
  }
  return `${d} L${x1} ${base} L${x1} ${base + 20} Z`;
}

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden', justifyContent: 'flex-end' },
  words: { paddingHorizontal: 24, paddingBottom: 18, gap: 8 },
});
