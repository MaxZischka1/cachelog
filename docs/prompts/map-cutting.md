# Prompt: Blockline — precise PDF maps and a "cut the block" tool for crew bosses

You are working on **Blockline**, an Expo / React Native iPhone app for tree-planting crews. Repo: `MaxZischka1/cachelog` (local copy at `~/Documents/cachelog`). Read `PRODUCT.md`, `SPEC.md`, `AGENTS.md` and `CONTRACTS.md` before anything else. AGENTS.md rules apply: check versioned Expo docs, don't trust remembered APIs, read the installed packages' `.d.ts` files, and run `npx tsc --noEmit` and the tests before calling anything done.

Your job has two parts, both in service of one person: **the crew boss planning his crew's day on a phone.**
1. Make imported PDF block maps **precise**: in the right place on the ground, and sharp when zoomed in.
2. Design and build a **map-cutting tool**, so the crew boss can split a block into every planter's piece quickly and accurately on a phone.

Spend more effort on UI/UX than on code. The code is not the hard part here. Making it feel effortless is.

---

## 1. Who this is for and what Max is worried about

**The crew.** One crew boss and about 18 planters. Planters are paid per tree. Today the plan lives in the boss's head and on a paper map, and 18 people each need to know their piece, their cache and the spec. Block maps come from the licensee or contractor as GeoPDFs, and crews currently open them in Avenza.

**The crew boss's day.**
- **Night before, in camp:** calmer, more time. He plans pieces, caches, assignments and notes.
- **Morning at the truck, and in the block:** almost no time. One hand, often gloves, glare, cold, no cell service. Changes have to take seconds.
- **The phone is the only device.** No laptop, no tablet. Everything has to work on an iPhone screen with a thumb.

**Max's worries. Treat these as requirements:**
- **Ease of use is the hardest part and the biggest risk.** If planning a day in Blockline is slower or fiddlier than a paper map and a Sharpie, or than Avenza, crew bosses won't switch. This is a slow-moving industry. There's no second chance at a first impression.
- **The map has to be precise or nobody will trust it.** If the block outline, a piece edge or a cache lands a few metres off the licensee map, or the map goes blurry when the boss zooms in to place a cache, he'll go back to Avenza.
- **"I want this really nice and precise way to draw maps as a crew boss, so that even on a phone I can basically plan my entire crew's blocks for the day."** That's the bar.
- **Calm by default.** The first version should feel almost empty. Advanced tools appear only when needed. Planters and the boss share one map and one mental model; the boss just has edit tools.

Keep the existing product principles in PRODUCT.md: answer each glance in 3 seconds; gloves, glare, one hand (touch targets ≥ 56 pt, taps over swipes where possible, no typing in the block); a real dark mode; offline is non-negotiable; the clean tracker look Max chose on 2026-11-25.

**Benchmark to beat:** with a GeoPDF already imported, a crew boss can split a block into pieces for 18 planters, put caches with tree counts in each, assign everyone, and publish, **in under 5 minutes, one-handed, on an iPhone**. Re-cutting one piece mid-day takes **under 30 seconds**.

---

## 2. Repo state: sort this out first, and report before merging

There are divergent branches. Don't merge anything blindly.
- `origin/field-pilot-20261126` (newest, Nov 28): builds on `v0.3-redesign-geopdf`. Dark tracker redesign. GeoPDF rendering with **PDF.js in a hidden WebView** (`src/pdf/PdfRenderer.tsx`, `renderHtml.ts`), reads block outlines and planting units from PDF layers (`src/import/pdfVectors.ts`, `geopdfFeatures.ts`), an Expo-Go-friendly picture map (`src/map/ImageMap.tsx`) with a **freehand lasso** ("Draw area"), plus 38 commits of crew radio work. In MapLibre builds, drawing falls back to tapping corners.
- `geopdf-import` (Nov 16): a **native Swift/PDFKit renderer** (`modules/geopdf-render`) with rotation and region handling, a map-sheet text reader (`src/import/pdfSheet.ts`), cutblock outline reading (`src/import/pdfPaths.ts`, `cutblock.ts`, `target.ts`), the Today/Map/Messages/Profile tab redesign, and a Makefile (`make update` installs on the plugged-in iPhone).
- `main` is behind both. The working tree on `geopdf-import` has uncommitted changes in `package.json` and `package-lock.json`.

**Do this first:** work on a new branch off `origin/field-pilot-20261126` (e.g. `map-cutting`). Write Max a short comparison of the two GeoPDF pipelines (PDF.js WebView vs native PDFKit): accuracy, sharpness, speed, memory, Expo Go vs dev build, rotated pages. Recommend which to keep and what to port over from `geopdf-import` (sheet text reading, Makefile, anything better). **Wait for Max's answer before porting or merging.**

---

## 3. Part one: precise PDF maps

### Accuracy (right place on the ground)
- Georeferencing is in `src/import/geopdf.ts`: ISO /VP /Measure /GEO and TerraGo LGIDict, fit as an affine in local UTM. Add a **georeference quality report** for each import: control-point residuals in metres, the CRS found, the frame used. If the fit is poor, warn the boss in plain language rather than silently placing the map.
- **Check rotated pages end to end.** The PDF.js render job uses `rotation: 0`, while the corner math handles /Rotate. Prove with a test that a page with /Rotate 90/180/270 draws with corners on the right ground points, or fix it.
- Make sure the rendered image region and the georeferenced region are the **same rectangle**: map frame (viewport BBox) vs crop box vs legend and title block. Off-by-a-margin errors here show up as a constant shift of tens of metres.
- **Target:** block outline and features from the PDF's vector layers land within about 2 m of the coordinates the PDF itself encodes. That's well inside phone GPS error, so the map never looks wrong next to the GPS dot.
- **Real files.** `src/import/geopdf.samples.test.ts` reads real licensee maps from `samples/` (gitignored). That folder isn't on Max's Mac right now. **Ask Max for real block GeoPDFs** (the two Alberta ArcGIS maps used before, plus any from other licensees or GIS tools) and run every check against them. Don't claim accuracy you haven't measured on a real file.

### Sharpness (readable when zoomed in)
- Right now one image is rendered at import (8 MP JPEG, scale capped at 8×). That's soft when the boss zooms in to place a cache, and JPEG blurs thin lines and small text.
- PDFs are vector, so take advantage of that. Options to evaluate: re-render the **visible region at the current zoom** once a pinch settles (keep the low-res base underneath while it loads); pre-render a small **tile pyramid** at import; PNG or higher-quality output for line work. Keep memory within iPhone limits and keep rendering offline.
- **Target:** at a zoom where about 50 m of ground spans the screen width, line work and small labels on the licensee map are crisp, and panning stays smooth (60 fps on a recent iPhone).

### Vector layers
- The block outline and planting units should come straight from the PDF's layers (`pdfVectors.ts` / `bestPlantingLayer`), not be traced by hand. Show the boss which layer was picked ("Block outline: 17.5 ha") and let him pick another in one tap if it's wrong. Also keep roads, creeks and reserve or no-plant areas, because they're what the cut tool snaps to.

---

## 4. Part two: the "cut the block" tool

**The job:** the boss has the block outline. He needs to split it into one piece per planter (or pair), each with a cache, a tree count, and a name on it. Today he does it with a pen on paper. Make it faster than paper and more accurate.

**Design before you code.** Use the brainstorming skill. Come back to Max with 2–3 interaction designs, shown as quick mockups (an HTML page, Penpot frames, or annotated screenshots). Max designs in Penpot. Get his pick before you build. Ideas to consider, not decisions:

- **Cut with a line:** drag a finger across the block and every piece the line crosses splits along it. The ends snap to the boundary. The line can bend to follow a road or creek, or snap to one from the PDF layer.
- **Split into N:** select a piece, choose N, pick a direction (or follow the long axis), and get N strips of **equal area or equal trees**. Then nudge the edges. This is probably the fastest path to "18 fair pieces".
- **Merge** two neighbouring pieces with one gesture. **Drag a shared edge or vertex** and both neighbours update together, so gaps and overlaps never appear.
- **Live labels on each piece:** name, hectares, trees (area × prescription density), assigned planter, cache. **A fairness view:** each planter's trees today side by side, so lopsided pieces stand out.
- **Assign by tapping:** tap a piece, then tap a planter chip (or drag a chip onto a piece). Each planter gets a colour, but never rely on colour alone (PRODUCT.md accessibility rule).
- **Exclusions:** reserves, wet areas and roads subtract from planting area automatically, and the tree estimate reflects that.

**Precision on a small screen (required whatever design wins):**
- A **magnifier loupe** with a crosshair offset above the finger, so the thumb never hides the point being placed.
- **Snapping** to block-boundary vertices and edges, existing piece vertices, and PDF vector features, with haptic feedback on snap and an easy way to turn snapping off.
- **Undo and redo always visible.** Every cut lands in the draft and shows up in the existing review diff (the git-style draft → review → publish model stays).
- Forgiving gestures: a slightly short line still cuts if its ends are within snap distance of the boundary.

**Geometry correctness (test it hard):**
- Pieces form a **partition** of the plantable block: no gaps, no overlaps, nothing outside the outline. Write property-style tests: random cuts, then check the areas add up to the block area minus exclusions within a tiny tolerance, there are no slivers below a minimum size, and pieces with holes and multipolygon blocks work.
- Do the geometry in a projected frame (local UTM, as `geopdf.ts` already does), not in raw lon/lat.
- If you need a polygon-clipping library, pick a small, maintained, pure-TS one that runs under Hermes. Justify the choice and keep it out of the UI layer (`src/core/` or `src/map/`, with tests).

**Map view:** the cut tool has to work on whichever map view is primary. Right now that's `ImageMap` (picture map) in Expo Go and MapLibre in dev builds, with different drawing support. Recommend one primary planning surface and say why.

---

## 5. How to work

1. Read the docs listed at the top, plus this prompt. Skim `src/ui/plan/PlanMapEditor.tsx`, `src/map/ImageMap.tsx`, `src/map/simplify.ts`, `src/import/geopdf.ts`, `src/import/pdfVectors.ts`, `src/pdf/*`.
2. Write the branch comparison (section 2) and **stop for Max's decision**.
3. Run the precision audit on real samples (ask Max for files). Report numbers: residuals in metres, rotation results, sharpness screenshots at the target zoom.
4. Present the cut-tool designs (section 4) and **stop for Max's pick**.
5. Build in small vertical slices, each with tests and runnable on an iPhone: split by line → snapping + loupe → live labels + assign → split into N / fairness → edge dragging → exclusions. Commit after each slice with a clear message.
6. After each slice, give Max a 2-minute test script he can run on his phone: what to tap, and what he should see.
7. At the end, time yourself (or Max) against the 5-minute benchmark on a real block map and report the result honestly.

**Ask Max when unsure. Don't guess** about planting practice, for example: Do bosses split by strips or by natural features? Is a piece ever shared by two planters? Are tree counts per piece set by density × area or by a number the boss types? What do licensee maps actually look like across companies?

## 6. Out of scope for this task

LoRa / crew radio, tallies and payroll, contractor web dashboard, Android polish, and app-store submission. Don't break the crew radio work on `field-pilot`. Keep its tests passing.

## 7. Done means

- The branch comparison was delivered and Max's decision followed.
- On Max's real GeoPDFs: the georeference report shows residuals, rotated pages are proven correct, and the map stays crisp at about 50 m screen width.
- A crew boss can import a GeoPDF, get the block outline automatically, cut it into 18 assigned pieces with caches and tree counts, and publish in under 5 minutes, one-handed on an iPhone.
- Geometry tests show pieces always partition the block with no gaps or overlaps.
- `npx tsc --noEmit` and `npm test` pass, and the app runs on Max's iPhone.
