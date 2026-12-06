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

## Map basemap work

Branch `worktree-agent-a6a3e9dec69ebba36` (from `mesh-sync`). Goal: the map looks like a GeoPDF placed on a real basemap, in Expo Go as well as dev builds.

- **Picture map (`src/map/ImageMap.tsx`, Expo Go and web).** Content space is now north-up Web Mercator (`src/map/tiles.ts`, `makeFrame`), as wide as the view at scale 1. The map picture is placed by its georeference corners (rotation + scale, `frame.pic`), so a rotated GeoPDF sits rotated. Everything else (pieces, caches, pins, GPS dot, lasso, taps) goes through `frame.toPx` / `frame.fromPx`; `imageProjection.ts` is only used to make a north-up sheet when there is no picture. Panning is loose (`loose.ts`): the view can go anywhere, a share of the picture stays on screen.
- **Tiles** (`TileLayer.tsx`, `tileCache.ts`): plain RN `<Image>` slippy tiles in the camera-scaled layer, tile zoom chosen from the camera scale, set refreshed from a Reanimated reaction when the tile window changes. On a phone each tile is downloaded once to `Paths.cache/tiles/<source>/z/x/y.tile` (expo-file-system `File.downloadFileAsync`, 6 at a time, written as `.part` then moved), and a missing tile shows the next zoom out (up to 5 levels) or nothing. On web the remote URL is used and the browser caches. iOS can empty the cache folder when storage is low, so "works offline" is best effort, not a promise. There is no bulk "download this area" for the picture map yet.
- **Source** (`BASEMAP_TILES` in `src/map/style.ts`): USGS The National Map "US Topo" tiles, public domain, no key; credit shown bottom right as "USGS The National Map". **Coverage limit: US only at full detail. In Canada the server stops at zoom 12**, so BC blocks show a coarse, blocky level when zoomed in (screenshot `docs/test-maps/shots/basemap/canada-zoom12-fallback.jpg`). The user's real blocks are in BC, so this needs a decision. Candidates not adopted: OpenTopoMap and Esri World Topo (both serve BC at every zoom, but their terms were not confirmed to allow app use; not used), NRCan Canada Basemap Transportation (open licence, roads only, not read through). Switching source is one object in `style.ts`.
- **Chrome.** `PlanMapEditor`: compact floating tool pill (icons, "Draw area" has a label). `ImageMap`: small round buttons bottom-left, +/- bottom-right, scale bar, attribution, and a quiet chip with "2,049 km away" only when the GPS fix is more than half a map-size beyond the picture. The old banner is gone. `contentInsets` still apply (top 70, bottom 84 in the editor).
- **MapLibre `BlockMap` (dev builds)** was read, not run. It already places the picture with `ImageSource coordinates={corners}` (TL, TR, BR, BL), the same corners, so it is rotated the same way, over the OpenFreeMap "liberty" style (forests, water, roads; no contours or hillshade). Left as is. Adding the USGS tiles there as a raster source would give contours, but offline packs (`offline.ts`) only hold the style URL, so it would not be offline. Not verified on any phone.
- **Checked in the web build** (headless Chrome, 390x844 and 375x667): all four test plans, a synthetic 22 degree rotation, no picture, a BC position, far GPS chip, tap-select, pan, zoom buttons. For the WA map the border (49 N) falls on the picture's bottom neatline, as the GeoPDF's CTM says. Rotation of real USGS sheets is only about 0.3 degrees, so the rotated case is synthetic.
- **Not verified on a phone:** tile download and disk cache (web does not use them), gesture feel, the tile reaction on the UI thread under Hermes, 200+ simultaneous `<Image>` tiles on older iPhones, the pill at large Dynamic Type.
- **Web test hack.** The import path does not work in the web build (`expo-file-system`). I used a local-only patch (`window.__openText` in `useImportFlow`, data-URI images in `planFileImages`), not committed. `npx expo export` here needs `--clear`, or Metro serves a stale bundle.
- Pure maths with tests: `tiles.test.ts`, `loose.test.ts`.
