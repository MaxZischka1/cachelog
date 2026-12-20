import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useColors } from './appearance';

// Each stand is a single path, so the forest costs three draws regardless of tree count.
function stand(count: number, base: number, height: number, slope: number) {
  let path = '';
  for (let i = 0; i <= count; i++) {
    const x = i * 400 / count;
    const y = base + Math.sin(i * 0.23) * 4 + slope * Math.sin(x / 86);
    const h = height * (0.42 + ((i * 47) % 31) / 50);
    path += `M${x} ${y - h}`;
    for (const side of [1, -1]) {
      for (let j = 1; j <= 4; j++) {
        const w = side * h * (j + 2) * 0.034;
        const b = y - h + h * (j + 1) / 5;
        path += `L${x + w} ${b} L${x + w * 0.46} ${b - h * 0.06}`;
      }
      path += `L${x + side * h * 0.03} ${y} V185 H${x} V${y - h}Z`;
    }
  }
  return path;
}
const distant = stand(120, 131, 17, 19);
const middle = stand(76, 152, 35, 21);
const near = stand(40, 178, 70, 24);

/** Decorative artwork only. No remote tiles or network needed on first launch. */
export const Ridgeline = memo(function Ridgeline({ height = 164 }: { height?: number }) {
  const art = useColors().illustration;
  return (
    <View pointerEvents="none" accessible={false} style={{ height, overflow: 'hidden' }}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice">
        <Rect width="400" height="180" fill={art.sky} />
        <Circle cx="274" cy="65" r="37" fill={art.sun} />
        <Path d="M0 103L38 78 63 86 114 60 137 74 153 70 210 101 255 74 269 80 319 52 335 62 368 37 400 55V180H0Z" fill={art.ridgeFar} />
        <Path d="M0 97L35 66 49 73 74 52 104 75 126 80 149 98 178 88 229 112 271 91 285 93 321 75 335 78 400 54V180H0Z" fill={art.ridgeMid} />
        <Path d="M0 112L38 95 55 98 84 83 126 106 148 103 201 125 259 106 279 112 332 82 351 90 400 70V180H0Z" fill={art.ridgeNear} />
        <Path d={distant} fill={art.standFar} />
        <Path d={middle} fill={art.standMid} />
        <Path d={near} fill={art.standNear} />
        <Path d="M168 54q5 -1 9 3q2 -5 8 -6 M198 39q4 0 7 3q2 -4 7 -5 M196 61q3 0 5 2q2 -3 5 -4" stroke={art.birds} strokeWidth="1.7" fill="none" />
      </Svg>
    </View>
  );
});
