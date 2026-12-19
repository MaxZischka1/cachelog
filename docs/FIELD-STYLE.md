# Blockline field style

The visual rules every screen follows. Tokens live in `src/ui/theme.ts`; shared pieces in `src/ui/`.
Written 2026-12-11 on branch `ui-field-polish`. This is the first slice of `docs/UI-MAKEOVER.md`
direction A, done without new native dependencies.

## Who it is for

Crew bosses and planters on a cutblock: sun glare, rain, gloves, a phone in one hand, often offline.
Everything below follows from that.

## Rules

1. **Edges tell you what you can tap.**
   - Buttons, keys, chips, fields, tappable cards and tappable lists: solid `border` edge (3:1 or
     better on every ground, both modes).
   - Cards and lists you only read: soft `borderLight` edge on `surface`.
2. **One text system.** Use `typo` roles, never a bare size and weight:

   | Role | Size / weight | Used for |
   |---|---|---|
   | `largeTitle` | 34 / 800 | Planter tab titles |
   | `display` | 28 / 800 | Big readouts (totals, plan version). Add `...tabular` for counts |
   | `title3` | 22 / 700 | Sheet titles |
   | `headline` | 20 / 700 | Section titles, names of blocks, planters, caches, pieces |
   | `label` | 17 / 700 | Buttons, list row titles, emphasised values |
   | `body` | 17 / 500 | Running text |
   | `subhead` | 15 / 500 | Metadata, hints, secondary lines |
   | `caption` | 13 / 700 | Tags only |

   Weights sit one step above iOS because thin strokes disappear in glare. 800 is kept for big
   numbers and tab titles, so headings no longer shout at the same weight as the day count.
3. **The solid `primary` fill means "the main thing" or "selected".** One per screen: bone at
   night, spruce by day (palette "Spruce and Bone", Dec 2026). Done is blue, hazards vermillion.
4. **Disabled is flat grey, not faded.** `disabledBg` / `disabledText` / `disabledBorder`, so a
   disabled main button no longer looks like a different, salmon button.
5. **Runs of similar things are lists, not card stacks.** `List` + `ListRow` (`src/ui/List.tsx`):
   name left, number right, hairline separators, rows at least 56 pt.
6. **No state by colour alone.** Done shows a check, a held tap shows a hand, flags have a warning icon.
7. **Show status only when there is something to say.** The radio bar is hidden until a radio is
   set up or entries are waiting; Crew radio is in Settings and on the block screen.

## Rules that did not change

The bag-up pad never moves, touch targets are at least 56 pt, offline wording stays honest
("saved on this phone"), and the Emergency button stays red and one tap away.
