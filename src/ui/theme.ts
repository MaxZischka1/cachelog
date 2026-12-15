/**
 * Cachelog theme: clean tracker look (iOS first), in a night and a day palette with the same keys.
 * One warm accent for the main action, solid edges and high-contrast text for glare and gloves.
 *
 * Field style rules (see docs/FIELD-STYLE.md):
 * - Anything you can tap has a solid `border` edge (3:1 on every ground). Things you only read sit on
 *   a `surface` with the soft `borderLight` edge, so the eye can tell controls from content in glare.
 * - Text comes from `typo` only: one size and weight per role, never ad hoc numbers.
 * - Orange (`primary`) marks the one main action on a screen and the selected state, nothing else.
 * - Disabled controls go flat grey (`disabledBg`, `disabledText`) instead of a faded colour.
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
  /** Hairline between rows inside a grouped list. */
  separator: '#34343A',
  /** Flat look for a control that can't be used yet: no colour, still a visible shape. */
  disabledBg: '#1C1C1F',
  disabledText: '#7C7C84',
  disabledBorder: '#3A3A40',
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
  separator: '#D9D9D4',
  disabledBg: '#EDEDEA',
  disabledText: '#6A6A71',
  disabledBorder: '#C4C4BF',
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
  /** Badges and tiny tags only. */
  caption: 13,
  small: 15,
  body: 17,
  large: 20,
  /** Sheet and card headings. */
  title3: 22,
  title: 28,
  /** Planter tab titles. */
  largeTitle: 34,
  huge: 44,
  /** The day's tree count. */
  hero: 76,
} as const;

/**
 * Text roles. Spread one into a style (`{ ...typo.headline, color: colors.text }`) instead of
 * picking a size and weight by hand. Sizes follow the iOS text styles; weights sit one step heavier
 * than iOS because thin strokes vanish in sun glare. 800 is kept for big numbers and titles.
 */
export const typo = {
  /** Tab titles ("Today"). */
  largeTitle: { fontSize: font.largeTitle, fontWeight: '800', letterSpacing: -0.5 },
  /** Big readouts: a total, a version, a piece name on the plan. Add `...tabular` for counts. */
  display: { fontSize: font.title, fontWeight: '800', letterSpacing: -0.3 },
  /** Sheet titles and card headings. */
  title3: { fontSize: font.title3, fontWeight: '700' },
  /** Section titles and the names of things in lists (blocks, planters, caches). */
  headline: { fontSize: font.large, fontWeight: '700' },
  /** Button labels and emphasised body text. */
  label: { fontSize: font.body, fontWeight: '700' },
  body: { fontSize: font.body, fontWeight: '500' },
  /** Secondary lines: metadata, hints, the line under a title. */
  subhead: { fontSize: font.small, fontWeight: '500' },
  /** Small labels that must still read in glare (flags, tab labels). */
  caption: { fontSize: font.caption, fontWeight: '700', letterSpacing: 0.2 },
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
