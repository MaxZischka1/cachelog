# UI makeover plan (proposal, not started)

Written 2026-12-06 from a research pass. **Update 2026-12-11:** a first slice of phase 1 (type roles, edge rules, flat disabled state, grouped lists, radio bar only when needed, full-size day count during undo) is on branch `ui-field-polish`, with no new native dependencies; see `docs/FIELD-STYLE.md`. Native tabs, glass, SF Symbols and the five questions below are still open. **The direction and the five questions at the end need the user's answers before work starts.** The screenshots behind this are browser renders, so the type is not SF. Apple's HIG pages did not load for the researcher, so the Apple guidance comes from WWDC25 session transcripts.

## Five weakest things now

1. **Every surface is a bordered grey box.**
   - Keys, chips, "Same as last", cards and sheets all share the same 1 pt dark edge and grey fill (`src/ui/theme.ts`, `Button.tsx`, `Card.tsx`), so it reads like a wireframe.
   - Disabled orange buttons at 0.4 opacity look salmon.
2. **The top of Today fights itself.**
   - The red Emergency pill competes with the 76 pt count (`planter/(tabs)/index.tsx`, `src/ui/planter/TopBar.tsx`).
   - Right after a log, the undo card shrinks the number you just changed (`UndoToast.tsx`).
3. **No type system.**
   - Sizes are ad hoc (15/17/20/28/44/76), and almost everything is weight 700–800.
   - There is no Dynamic Type.
   - Planter and boss headers don't match.
4. **Navigation chrome takes room and doesn't look like iOS.**
   - The tab bar is drawn in JS at 62 pt.
   - A permanent "No radio set up" bar takes about 44 pt (`RadioStatus.tsx`).
   - The boss map stacks about 140 pt of controls (`PlanMapEditor.tsx`).
   - The location-off message on the planter map is a paragraph laid over the map.
5. **Boss screens are long runs of identical cards.**
   - Tallies is 18 cards of about 90 pt, each showing "—".
   - The red Emergency button is the strongest thing on boss home.
   - "Other amount" is a full-height sheet for one field.
   - Haptics are the only success signal besides the toast, and iOS mutes them in Low Power Mode.

## Sources

- **WWDC25 "Get to know the new design system":** https://developer.apple.com/videos/play/wwdc2025/356/ — use capsules, nested radius = parent radius minus padding, hierarchy by grouping rather than decoration, and one tinted primary action.
- **WWDC25 "Meet Liquid Glass":** https://developer.apple.com/videos/play/wwdc2025/219/ — glass belongs only on the navigation layer, never in content and never stacked on glass. Accessibility settings adapt it.
- **Expo SDK 58:** `expo-router/native-tabs`, `expo-glass-effect`, `expo-symbols` and `expo-haptics`. Haptics are silent in Low Power Mode, and while dictation or the camera is active.
- **Flighty:** https://developer.apple.com/news/?id=970ncww4 — one line per item, "boringly obvious", offline state designed first.
- **Slopes:** https://developer.apple.com/news/?id=wq48r7mj — guard against glove bumps, and show few stats.
- **Halide:** https://developer.apple.com/news/?id=x6bv1a36 — one highlight colour means "active", and a field test showed state needs shape, not colour alone. Controls go bottom-up, readouts in the top corners.
- **Things 3:** https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/ — lists rather than cards, and the opened item becomes a card.
- **Strava record:** https://www.bikeradar.com/news/strava-redesigned-record-feature — map and live stats on one screen.

## Directions

### A. Native, plainly (recommended)

Blockline as a first-party iPhone app, with the glare and glove rules kept.

- **Type:** SF Pro text styles with Dynamic Type. The count uses SF Pro Rounded with tabular figures.
- **Colour:** grouped system greys and fills instead of strokes. Orange appears only on the one primary action and on the selected state.
- **Glass:** Liquid Glass only on the tab bar and the map buttons.
- **Pad:** filled capsule keys that reach 3:1 against the ground through their fill.
- **Lists:** inset grouped lists for tallies and crew, name on the left and number on the right.
- **Navigation:** large titles, and native tabs with SF Symbols. Radio status moves into the tab bar's bottom accessory and shows only when a radio is paired.
- **Sheets and map:** half-height sheets for "Other amount" and the cache picker. The map gets one floating toolbar with a "More" menu.
- **Day and Night:** Day is white/grey, Night is true black with grey layers.
- **Motion and feedback:** the count rolls when a bag-up is logged, with a visible check as well as the haptic.
- **Effort:** M.
- **Risk:** glass contrast in noon glare, and native tabs limit custom height.

### B. Field instrument

A rugged readout:

- SF Pro Display Heavy numbers and SF Mono readouts.
- Matte surfaces with no glass and 2 pt keylines.
- A pad that looks like a hardware keypad and a status strip across the top.
- An amber-on-black Night mode for pre-dawn.

Effort M. Risk: close to the "themed world" the user turned down (see PRODUCT.md).

### C. Calm editorial

The Things style: generous spacing, hairline lists, the accent used once per screen, and the opened item becomes a card.

Effort S–M. Risk: too soft in glare, and it wastes space on the boss tally and crew screens.

Ranking: A, then C, then B. Recommended: A, with B's glare rules built in.

## Rules that do not change

- The bag-up pad never moves.
- Touch targets are at least 56 pt.
- Shapes reach 3:1 or better.
- No state is shown by colour alone.
- Offline wording stays honest ("saved on this phone").

## Phased plan for A

1. **Tokens and primitives.**
   - Files: `src/ui/theme.ts` (text styles, fill ladder, separators, capsule and nested radii), `appearance.ts`, `Button.tsx`, `Card.tsx`, `Section.tsx`, `Screen.tsx`, `Sheet.tsx`, `NumberField.tsx`, `Pickers.tsx`.
   - Add `expo-symbols` and `expo-glass-effect` with `npx expo install`.
   - Verify: tsc, jest, a contrast check over every token pair, and the screenshot set retaken in Day and Night at 375 and 390.
2. **Planter screens.**
   - Files: `planter/(tabs)/_layout.tsx` (switch to NativeTabs), `(tabs)/index.tsx`, `plan.tsx`, `TopBar.tsx`, `DayStrip.tsx`, `UndoToast.tsx`, `QuickPin.tsx`, `planter/totals.tsx`, `who.tsx`, `EntryList.tsx`, `emergency.tsx`.
   - Verify: the pad rectangle stays identical through log, undo, hazard and empty states. Audit every target for 56 pt. Try a dev build outdoors.
3. **Boss screens and map chrome.**
   - Files: `boss/index.tsx`; `boss/[blockId]/*` (tallies, tally detail, review, share, drops, history, layers); `TodayCard.tsx`, `PlantersPanel.tsx`, `CrewSheets.tsx`, `FeatureSheets.tsx`; `PlanMapEditor.tsx`, `planter/(tabs)/map.tsx`; `RadioStatus.tsx`, `settings.tsx`.
   - Verify: the 18 crew tallies fit on about two screens.
4. **Polish.**
   - Haptics: selection for chips, success for a log, warning for a double-log hold. Always pair each with a visible signal.
   - Count roll animation that respects Reduce Motion.
   - Dynamic Type up to the accessibility sizes, with the pad capped so it never reflows.
   - VoiceOver labels, and support for Increase Contrast and Reduce Transparency.
   - Verify on a device with each accessibility setting on.

## Questions for the user (answer before starting)

1. Can the app require iOS 26 or later? This decides glass and native tab behaviour.
2. Should radio status show only when a radio is paired?
3. Should Emergency stay a red element on every screen, or move to one fixed place?
4. Is Android in scope within a year?
5. Is the orange fixed? Should Night stay neutral, or go amber or red for pre-dawn?
