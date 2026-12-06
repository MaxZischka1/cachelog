/**
 * Cachelog theme: clean tracker look (iOS first), in a night and a day palette with the same keys.
 * One warm accent for the main action, solid edges and high-contrast text for glare and gloves.
 */
const night = {
  bg: '#0B0B0D',
  surface: '#17171A',
  surfaceRaised: '#222226',
  text: '#F5F5F4',
  textMuted: '#A3A3A8',
  textFaint: '#8C8C93',
  /** Edges of keys and cards: at least 3:1 against every ground, so shapes survive glare. */
  border: '#707078',
  borderLight: '#2A2A2F',
  /** The accent as a fill: main actions, selected chips. Dark text sits on it (6.9:1). */
  primary: '#FF6A2B',
  primaryText: '#120A06',
  primaryMuted: '#3A1D10',
  /** The accent as text, icons and edges on the grounds above. */
  primaryInk: '#FF6A2B',
  secondary: '#222226',
  secondaryText: '#F5F5F4',
  danger: '#FF453A',
  /** Solid red behind white text: 5.4:1, where the brighter red only reaches 3.4:1. */
  dangerFill: '#D70015',
  dangerText: '#FFFFFF',
  dangerBg: '#3A1412',
  warning: '#FFB340',
  warningBg: '#2E2310',
  ok: '#32D74B',
  okBg: '#10291A',
};

export type Colors = typeof night;

const day: Colors = {
  bg: '#FFFFFF',
  surface: '#F2F2EF',
  surfaceRaised: '#E8E8E4',
  text: '#111113',
  textMuted: '#3F3F45',
  textFaint: '#55555C',
  border: '#6E6E75',
  borderLight: '#CFCFCA',
  primary: '#FF6A2B',
  primaryText: '#120A06',
  primaryMuted: '#FFE4D6',
  primaryInk: '#983400',
  secondary: '#E8E8E4',
  secondaryText: '#111113',
  danger: '#A80010',
  dangerFill: '#D70015',
  dangerText: '#FFFFFF',
  dangerBg: '#FFE3E1',
  warning: '#6F4400',
  warningBg: '#FFEFCF',
  ok: '#0A5F1F',
  okBg: '#DDF3E1',
};

export const palettes = { night, day } as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const font = {
  small: 15,
  body: 17,
  large: 20,
  title: 28,
  huge: 44,
  /** The day's tree count. */
  hero: 76,
} as const;

/** Minimum touch target height (points). HIG says 44; gloves need more. */
export const touch = {
  min: 56,
  big: 68,
} as const;

/** Corner radii: cards, controls, and fully rounded pills. */
export const radius = 14;
export const radii = { card: 20, control: 14, pill: 999 } as const;

/** Tabular figures so counts don't jump around as digits change. */
export const tabular = { fontVariant: ['tabular-nums' as const] };
