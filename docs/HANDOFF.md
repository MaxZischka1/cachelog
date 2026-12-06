# Handoff for the next agent (Codex or Claude)

Written 2026-12-06 at the end of a long Claude Code session. Read this first, then `docs/OPEN-ITEMS.md`.

## Where things are

- Branch `mesh-sync` (from `main` at 306ffd5). It holds everything below. Check `git log --oneline main..mesh-sync`.
- `AGENTS.md` rules apply: Expo SDK 58, check versioned Expo docs before using an Expo API, `npx expo install` only, run `npx tsc --noEmit` and `npm test` before calling anything done. ESLint is not a dependency, so lint does not run.
- `src/pdf/pdfjsSource.generated.ts` is gitignored. If `tsc` complains, run `node scripts/gen-pdfjs.js`.
- Older radio and firmware work lives elsewhere (see the memory-style notes below). Do not assume it is merged here.

## What this session did

1. Honest status wording (radio, tallies, "Not entered"), fixed bag-up pad with double-tap guard, hazards and emergency changes, past days show the plan that applied.
2. Day / Night / Follow phone appearance through `useColors()` and `makeStyles()` in `src/ui/appearance.ts`. Accent text uses `primaryInk`, accent fills use `primary`, solid red uses `dangerFill`. The map surface stays dark in both.
3. Boss: Today card (`src/core/tally/dayProgress.ts`), ranked block screen, crew list with unassigned planters first, Open crew files picker (`pickMany`).
4. Planter: inline messages beside the day count, name picker, first-run help, plan confirmation on the Plan tab.
5. Data: AirDrop arrivals list (`src/ui/arrivals.ts`), whole-phone backup/restore (`src/core/backup.ts`), former-device handling so a planter's restored bag-ups still go out with "Send my day".
6. Prices saved on each new tally (`TallyEntry.pricesCents`).
7. Join-request radio pairing (CJ1 frames in `src/mesh/join*.ts`), simulated only. See `docs/PROTOCOL.md`, `docs/TESTING.md`.
8. Firmware defaults and flashing guide are on a separate repo branch (see below).

Data-model and format changes are listed in `docs/OPEN-ITEMS.md`.

## Not verified anywhere

- Nothing has run on an iPhone or a real radio. The browser build was used for all screen checks.
- EAS cloud simulator access is not enabled for the account, so no iOS check was possible.
- MapLibre labels, the home-indicator gap, the multi-file picker, Dynamic Type on the pad, 375x667 with the radio bar showing, a second AirDrop while the Crew files list is open, the plan-confirm return param.
- Day/Night on a device needs a new native build (`app.json` `userInterfaceStyle` is `automatic`, `expo-system-ui` added for Android).

## Decisions already made by the user (do not reopen)

- Join-request pairing: the boss approves a planter's request in the app.
- No big button on the boss block screen outside edit mode.
- Style: tracker look plus a real Day mode, solid edges, fixed bag-up pad. Pad buttons stay 56 pt for now (a bigger pad is an open question: weak evidence, costs height on small phones).
- Tree price is saved per tally; old tallies fall back to the block price.

## Firmware (outside this repo)

- Repo `/home/maxzed/Projects/RAK4630Firmware`, branch `cachelog-defaults` (not merged into `planter-bringup`). Builds with `CACHELOG_BLE_PIN=<6 digits>`; flashing guide at `docs/cachelog/FLASHING.md` on that branch.
- Boards have not arrived. Charge resistor 3.3 kOhm gives about 303 mA against a 175 mA standard cell rate: check before charging.
- Region is forced to US on every boot, which conflicts with the mesh spec's "first boot only" wording. Decide.

## Next steps, in order

1. Build a development build and check the app on an iPhone (Day/Night, maps, file picker, AirDrop).
2. Decide: pad button size, firmware merge, website direction.
3. When boards arrive: follow `docs/TESTING.md`. Not built: mid-day plan changes over radio, boss collect view over radio, store-and-forward, power work.

## Other work started in this session

See the bottom section "Agents in flight" if present (maps, UI polish, website). It is updated when they finish.
