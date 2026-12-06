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
2. Decide: pad button size, firmware merge (the website direction is decided, see below).
3. When boards arrive: follow `docs/TESTING.md`. Not built: mid-day plan changes over radio, boss collect view over radio, store-and-forward, power work.

## Later work in this session (all merged into `mesh-sync`)

- **UI polish, two rounds.** The "I am…" picker is a grouped list (`src/ui/planter/NameList.tsx`). Buttons, fields, chips and keys share a 14 pt radius. There is one orange (primary) action per screen. Role choice is a list with checks (`ChoiceList` in `src/ui/Pickers.tsx`), and appearance is a segmented control labelled Day / Night / Auto. Empty states take an icon. The Today card is tighter. The bag-up pad geometry is unchanged.
- **Picture map** (`src/map/ImageMap.tsx`). It fills the view and the first view zooms to the plan. Markers scale with zoom, with a cap. Labels that would collide are dropped. The map takes an optional `contentInsets` prop, which `PlanMapEditor` and the planter Map tab now pass. Test maps are USGS US Topo GeoPDFs (public domain) in `docs/test-maps/`, with plan files in four shapes under `docs/test-maps/plans/` and the generator in `docs/test-maps/tools/`.
- **Website** in `website/` (static HTML/CSS, Inter). The user chose "the product, plainly" (Linear/Things style). The first screen is a big real screenshot. The radio add-on is a headline feature labelled "Planned. Not finished." The one button is "Email me when it's out". `hello@example.invalid` is a placeholder on every page; replace it. There is no domain yet, and nothing is deployed. Preview instructions and contrast figures are in `website/README.md`.

## Open after this session

- **Picture map:**
  - Zoomed views blur, because the PDF is rendered at 72 dpi and scaled by transform.
  - The PDF reader keeps the whole page, including collar and legend, for some sheets and crops others. Decide which is wanted.
  - The boss plan tab row (`src/app/boss/[blockId]/plan.tsx` around lines 62-72) and the "No radio set up" bar (`src/ui/RadioStatus.tsx`, about 44 pt) still take height from the map.
  - Browser check after the `contentInsets` change: the planter Map tab fills the screen well. The boss plan editor (Cedar 07 demo) still shows the plan as a small block in the middle of a dark frame with empty space around it, which is the user's "tiny square" complaint. Fix this first: the first view in `PlanMapEditor` should zoom to the plan like the planter map does.
- **PDF import on web:** "Open a map or file" with a PDF does nothing in the web build, because `expo-file-system` is unsupported there. Test maps were loaded through plan files.
- **A UI article** the user asked about (a Medium post on SaaS UI examples) returned HTTP 403, so its advice was not used.
- **UI makeover:** the plan is in `docs/UI-MAKEOVER.md` (recommended: direction A, native iPhone look with the glare rules kept). It is not started. Its five questions need the user's answers first.
- **Expo Go:** opening the project in Expo Go on the user's phone failed with "There was a problem running the requested project". The cause was not looked into. A development build is needed anyway for MapLibre, Bluetooth and Day/Night.
- **Lint:** `npx expo lint` tries to install ESLint, which changes `package.json`. Lint has not run.
- **Unmerged agent worktrees** remain under `.claude/worktrees/` (untracked). Delete them only with the user's OK.

## Speed and progress work (branch `worktree-agent-a18f199a0c4747009`, from `mesh-sync` b4f7c00)

Request: every press feels instant; anything over about 300 ms shows progress.

**What was slow on the bag-up path.** The count appeared only after the SQLite write, then after every query on the phone had reloaded (`bump()` reloaded settings, block, plan versions, the whole-season log for the radio and the pins, and `useMyDay` read every block's whole log). The Today screen then redrew every row, and each row built a new `Intl` formatter (`fmtTime`, about 365 constructions per tap with 60 rows). A second tap during a write was dropped silently by the bag guard.

**What changed.**
- `src/ui/optimisticLog.ts`: a tap adds its entry to a pending list on the same frame; writes run one at a time; a failed write removes the entry again and the caller says so (`showError(..., 'It is not in your count. Tap again to log it.')`). `useLogWriter` has `addNow` (Today pad, optimistic), `add` (screens that wait for the write, unchanged behaviour) and `voidIt(target, reason, onScreenNow)`. Pending entries are merged only in `useMyDay`, and stay 8 s so the reload can land.
- `src/ui/store.tsx`: `bump('log')` is coalesced (400 ms after the last tap) and reloads only log queries; `bump('log-now')` is the same at once; plain `bump()` still reloads everything. Plan, block, version, draft, dispatch and settings queries pass `{ ignoreLog: true }`. A reload with unchanged deps no longer flips `loading` (two fewer renders per query).
- `useMyDay` reads today and yesterday only, not the season.
- `src/ui/planter/LogPad.tsx` and `BagRow.tsx` are memoised; Today passes them handlers that never change (refs). Pad geometry is unchanged (screenshots before and after are pixel-identical).
- `src/ui/format.ts` builds its `Intl` formatters once.
- Progress: `src/ui/taskProgress.ts` (`withProgress(label, job(report))`, `stepStatus`, `paint`) and `src/ui/Progress.tsx` (`Progress`, `TaskBanner` mounted in `_layout.tsx`, pinned top, takes no taps). Real stages are reported by `src/import/fileImport.ts` (`onProgress` in `MapImportOptions`: Reading the map, Drawing the map, Reading the shapes, Saving, with the bar silent while a page or placement prompt is open), `mapImport.ts`, `useImportFlow` (plan, updates, suggestion, backup restore by block, batch by file), `shareBackup`, Send my day, Share plan (per map picture), offline download (real percent), and Publish. The triggering button is `busy` while it runs. The bar fraction is "step n of N" and never reaches the end before the job ends.
- `flushLogWrites()` runs before Send my day and backup read the log, so a tap a moment ago is never missing from the file.

**Measured** (web build, headless Chrome, 390x844, Today screen; 4000 older bag-ups plus 60 today on the phone; click event to the day count changing on screen, median of 12):

| CPU | before | after |
|---|---|---|
| 1x | 133 ms | 12 ms |
| 4x slowdown | 385 ms | 17 ms |
| 6x slowdown | 528 ms | 25 ms |
| 4x, no history | 130 ms | 12 ms |

A burst of 8 taps 90 ms apart counted all 8 before and after. Scripts were in the session scratchpad, not committed.

**Not verified.**
- Nothing ran on an iPhone. The web build uses a fast wasm SQLite, so it understates the saving from not waiting for the native write. Hermes timings will differ from Chrome's.
- Map import stages (PDF in the hidden WebView) are covered by a mocked test only: `expo-file-system` does not work on web. The bar's wording and look were checked in the browser through plan and crew-update imports at 20x CPU slowdown.
- The radio hook still reads the whole block log (`useLog`) and rebuilds its outbox after each coalesced reload; entries still being written are not in it until the reload.
- Tab switches, the name picker (`useSettings.update` reads then writes then reloads everything) and the map tabs were not changed. `ImageMap.tsx` and `BlockMap.tsx` were not touched.
- Gotcha for web builds from a worktree: a symlinked `node_modules` makes expo-router bundle the routes of the main checkout, not the worktree. Use `cp -al` (same filesystem) instead.
