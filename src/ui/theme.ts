/**
 * Flagline theme "Spruce and Bone": deep spruce green and bone white, in a night and a day palette
 * with the same keys. No neon accent: the main action is a solid spruce shape with a pale edge at
 * night and the darkest solid shape by day, never the brightest slab on a dark screen. Solid edges and high-contrast text for glare and gloves.
 *
 * Field style rules (see docs/FIELD-STYLE.md):
 * - Anything you can tap has a solid `border` edge (3:1 on every ground). Things you only read sit on
 *   a `surface` with the soft `borderLight` edge, so the eye can tell controls from content in glare.
 * - Text comes from `typo` only: one size and weight per role, never ad hoc numbers.
 * - The solid `primary` fill (bone at night, spruce by day) marks the one main action on a screen and
 *   the selected state, nothing else.
 * - Status is blue (`ok`, done) against vermillion (`danger`, hazard): the safest pair for red-green
 *   colour blindness. Red stays reserved for safety.
 * - Disabled controls go flat grey (`disabledBg`, `disabledText`) instead of a faded colour.
 */
/**
 * Colours for drawn scenery only: fills and strokes that never carry text or meaning, so no contrast
 * rule applies. Kept here so the artwork stays on the palette instead of picking its own colours.
 * - The ridgeline above Today follows the appearance: a warm bone sky by day, a spruce dusk at night.
 * - The cutblock scene (`hero*`) always sits on the dark band, so it is the same in both.
 */
function illustration(scheme: 'light' | 'dark') {
  const dark = scheme === 'dark';
  return {
    /** Ridgeline sky behind everything. */
    sky: dark ? '#193239' : '#FBE9C9',
    /** A low sun by day (muted ochre, never a bright orange) and a pale bone moon at night. */
    sun: dark ? '#F6DCAD' : '#DE9C52',
    /** Bare ridges, farthest to nearest: they get darker and greener as they come forward. */
    ridgeFar: dark ? '#344E55' : '#D8B394',
    ridgeMid: dark ? '#2C454A' : '#98A695',
    ridgeNear: dark ? '#243D40' : '#668C7D',
    /** Spruce stands, farthest to nearest. The nearest matches `bandPanel` by day, so the forest runs into the card. */
    standFar: dark ? '#183237' : '#416F64',
    standMid: dark ? '#10282D' : '#235048',
    standNear: dark ? '#081A20' : '#10362F',
    /** The few birds drawn in the sky. */
    birds: dark ? '#C0D0CA' : '#36554B',
    /** Topographic contour lines laid faintly over a `bandPanel` (drawn at low opacity). */
    contour: '#72AF94',
    /** Cutblock scene: sky gradient, top to horizon. */
    heroSkyTop: '#3C5F55',
    heroSkyBottom: '#1E3B33',
    /** Cutblock scene: far ridges, farthest first. */
    heroRidgeFar: '#2B4A41',
    heroRidgeNear: '#22403A',
    /** Cutblock scene: the treeline left standing at the block edge. */
    heroTreeline: '#16302A',
    /** Cutblock scene: open ground of the block, and the slash lying on it. */
    heroGround: '#5E6B4E',
    heroSlash: '#3E4934',
    /** Cutblock scene: a bare wooden survey stake (the tape on it is `tape`). */
    heroStake: '#C9B48A',
  };
}

const night = {
  bg: '#0E1F1B',
  surface: '#17312A',
  surfaceRaised: '#1F3B33',
  text: '#EEE8DA',
  textMuted: '#A9B8AE',
  textFaint: '#93A49A',
  /** Edges of keys and cards: at least 3:1 against every ground, so shapes survive glare. */
  border: '#6F8A80',
  borderLight: '#24413A',
  /**
   * The main action as a fill: deep sage with bone text (5.4:1). Its edge is `primaryInk`, so the
   * shape still reads against the night ground without a glaring bone slab.
   */
  primary: '#2F6B57',
  primaryText: '#F4EFE3',
  primaryMuted: '#2A4A41',
  /** The accent as text, icons and edges on the grounds above: pale sage, 7.5:1 or better. */
  primaryInk: '#A8D5BE',
  secondary: '#1F3B33',
  secondaryText: '#EEE8DA',
  danger: '#FF7A66',
  /** Solid vermillion behind white text: 6.0:1. */
  dangerFill: '#B8301B',
  dangerText: '#FFFFFF',
  dangerBg: '#3A1A14',
  warning: '#F0A65A',
  warningBg: '#33270F',
  /** Done is glacier blue, not green, so it never leans on red against green. */
  ok: '#8EC5E8',
  okBg: '#12303F',
  /** Hairline between rows inside a grouped list. */
  separator: '#2A4840',
  /** Flat look for a control that can't be used yet: no colour, still a visible shape. */
  disabledBg: '#15291F',
  disabledText: '#7F9088',
  disabledBorder: '#34514A',
  /**
   * Flagging-tape pink, the brand mark and the cache flags, as on the website. Never a button or a
   * status: in the bush pink tape means "here", and that is all it means in the app.
   */
  tape: '#FF3E8A',
  /** Text printed on tape: 4.9:1 on the pink, so bold short labels only (tree counts). */
  tapeText: '#10241F',
  /** The page behind a big photo or the brand band: the website's spruce band. */
  band: '#0E1F1B',
  bandText: '#EEE8DA',
  bandMuted: '#A9B8AE',
  /**
   * A spruce card laid on or beside the band (the Today hero, the day strip): dark in both
   * appearances, so it takes `bandText` (10.8:1) and `bandMuted` (6.4:1).
   */
  bandPanel: '#10362F',
  /** A strip inside a `bandPanel`: `bandText` 8.4:1. Not for `bandMuted` below large text (4.9:1). */
  bandPanelRaised: '#17493C',
  /** A caution line on a `bandPanel`: warm ochre, 6.5:1. The day `warning` is too dark for it. */
  bandWarning: '#F0A65A',
  illustration: illustration('dark'),
};

export type Colors = typeof night;

const day: Colors = {
  bg: '#F3F0E7',
  surface: '#E9E5D9',
  surfaceRaised: '#DFDACB',
  text: '#10241F',
  textMuted: '#3F4D47',
  textFaint: '#4F5D57',
  border: '#66736C',
  borderLight: '#CFCABB',
  /** Spruce fill with bone text (8.4:1). */
  primary: '#1E4D40',
  primaryText: '#F3F0E7',
  primaryMuted: '#D6E4DC',
  primaryInk: '#1E4D40',
  secondary: '#DFDACB',
  secondaryText: '#10241F',
  danger: '#A3200F',
  dangerFill: '#B8301B',
  dangerText: '#FFFFFF',
  dangerBg: '#F8DED8',
  warning: '#6F4400',
  warningBg: '#F6E6C4',
  ok: '#1D5A86',
  okBg: '#D9E8F2',
  separator: '#D6D1C3',
  disabledBg: '#E6E2D7',
  disabledText: '#5E6863',
  disabledBorder: '#C6C1B3',
  tape: '#FF3E8A',
  tapeText: '#10241F',
  band: '#0E1F1B',
  bandText: '#EEE8DA',
  bandMuted: '#A9B8AE',
  bandPanel: '#10362F',
  bandPanelRaised: '#17493C',
  bandWarning: '#F0A65A',
  illustration: illustration('light'),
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
 * Typefaces, the same two as the Flagline website. Big Shoulders Display is a tall condensed face
 * for titles and big numbers: it fits long piece names and counts on a narrow screen and stays
 * readable at arm's length. Barlow is a plain, sturdy face for everything people read in lines.
 * Both are embedded by the expo-font config plugin (app.json) and loaded at runtime on web and in
 * Expo Go (`useAppFonts`). Until they load the system font stands in, so nothing waits on them.
 * Condensed text keeps the same point size as before: narrowing and shrinking together would close
 * up the letters in glare.
 */
export const fonts = {
  body: 'Barlow',
  display: 'Big Shoulders Display',
} as const;

/**
 * Text roles. Spread one into a style (`{ ...typo.headline, color: colors.text }`) instead of
 * picking a size and weight by hand. Sizes follow the iOS text styles; weights sit one step heavier
 * than iOS because thin strokes vanish in sun glare. 800 is kept for big numbers and titles.
 */
export const typo = {
  /** Tab titles ("Today"). */
  largeTitle: { fontFamily: fonts.display, fontSize: font.largeTitle, fontWeight: '800', letterSpacing: 0.2 },
  /** Big readouts: a total, a version, a piece name on the plan. Add `...tabular` for counts. */
  display: { fontFamily: fonts.display, fontSize: font.title, fontWeight: '800', letterSpacing: 0.2 },
  /** Sheet titles and card headings. */
  title3: { fontFamily: fonts.display, fontSize: font.title3, fontWeight: '800', letterSpacing: 0.2 },
  /** Section titles and the names of things in lists (blocks, planters, caches). */
  headline: { fontFamily: fonts.body, fontSize: font.large, fontWeight: '700' },
  /** Button labels and emphasised body text. */
  label: { fontFamily: fonts.body, fontSize: font.body, fontWeight: '700' },
  body: { fontFamily: fonts.body, fontSize: font.body, fontWeight: '500' },
  /** Secondary lines: metadata, hints, the line under a title. */
  subhead: { fontFamily: fonts.body, fontSize: font.small, fontWeight: '500' },
  /** Small labels that must still read in glare (flags, tab labels). */
  caption: { fontFamily: fonts.body, fontSize: font.caption, fontWeight: '700', letterSpacing: 0.2 },
  /** The small line above a title that says where you are ("Step 2 of 4", "Block 14"). */
  eyebrow: { fontFamily: fonts.body, fontSize: font.caption, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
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
