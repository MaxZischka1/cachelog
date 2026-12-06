import { useSyncExternalStore } from 'react';
import { Appearance, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { palettes, type Colors } from './theme';

export type AppearanceChoice = 'day' | 'night' | 'system';

/** Which appearance this phone asked for. Kept outside React so non-screen code can read it. */
let choice: AppearanceChoice = 'system';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const chosen = () => choice;

export function setAppearance(next: AppearanceChoice) {
  if (next === choice) return;
  choice = next;
  // Native alerts, sheets and keyboards follow along. Not present in the browser build.
  Appearance.setColorScheme?.(next === 'day' ? 'light' : next === 'night' ? 'dark' : 'auto');
  listeners.forEach((listener) => listener());
}

export type Scheme = 'light' | 'dark';

const resolve = (want: AppearanceChoice, system: unknown): Scheme =>
  want === 'day' ? 'light' : want === 'night' ? 'dark' : system === 'light' ? 'light' : 'dark';

/** For code outside React, such as the native action sheet. */
export const currentScheme = (): Scheme => resolve(choice, Appearance.getColorScheme());

export function useScheme(): Scheme {
  const want = useSyncExternalStore(subscribe, chosen, chosen);
  return resolve(want, useColorScheme());
}

export function useColors(): Colors {
  return useScheme() === 'light' ? palettes.day : palettes.night;
}

type Sheet<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

/** A StyleSheet per palette, built once. Call the returned hook before any early return. */
export function makeStyles<T extends Sheet<T>>(factory: (colors: Colors) => T & Sheet<Record<string, unknown>>): () => T {
  const built = new Map<Colors, T>();
  return function useStyles(): T {
    const colors = useColors();
    const cached = built.get(colors);
    if (cached) return cached;
    const styles: T = StyleSheet.create(factory(colors));
    built.set(colors, styles);
    return styles;
  };
}
