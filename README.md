# Cachelog

Crew planning for tree planting: the crew boss plans caches, pieces and assignments, reviews a plain-language list of changes, publishes a numbered plan, and AirDrops it to planters. Planters get a morning brief and an offline map, and log bag-ups. At the end of the day, tallies are checked against cache drops and bag-ups, and payroll is exported as CSV.

Expo SDK 58 · React Native · TypeScript · MapLibre · SQLite. Field work runs offline. Email sign-in, approval and crew changes need a connection.

See `SPEC.md` for the feature checklist and `CONTRACTS.md` for how the modules fit together.

## Accounts and field work

Choose **Continue offline** for the existing device workspace, including plans stored before this update. To join a company, use email sign-in on the welcome screen or open the menu on Plans. If the email contains a link, copy the unopened link and choose **Got a link instead?** on the verification screen. Request your company and tap **Refresh status** after approval and crew assignment.

An administrator opens **Organization** from the menu, selects a company, reviews the request and assigns a crew. Crew bosses can reach the menu through **Settings → Account and organization**. The local role selector changes field tools only. Follow the [company setup guide](supabase/README.md) to provision the first verified admin and configure email delivery.

Choose **Planter**, open a crew plan and tap **Start planting → Add trees**. Enter a positive whole count and save. Use **Undo** for mistakes and **Finish** for a session summary. Restarting the app resets the session summary. Saved entries remain in Days and Stats. Stats follow the planter ID on the selected roster.

The Plans screen keeps previous versions on this device. Opening an earlier version leaves the active assignment unchanged. A different device needs an imported plan or backup. Signed-in data and the offline workspace use separate SQLite files. Anyone with access to this unlocked device can open the offline workspace.

## Sketch tomorrow’s block

Open a block and choose **Plan tomorrow**. The draft starts with the last published layout. Use **Draw area** to trace a piece, **Sketch** for a labeled tree line, arrow or freehand mark, and **+ Cache** to place a landing. Tap a piece or cache and choose **Choose planters** to put several planters there, including anyone who has yet to receive a piece. Review the date and changes, choose **Publish and send**, and share the full plan file so the crew receives the drawings.

Try the [Cedar 07 practice plan](docs/examples/cedar-day-sketch.cachelog) on an updated pilot build. Sam and Jo start at the west landing, Alex starts at the east landing, and the arrow points uphill to the flagged timber edge.

## Run it on your iPhone

For a preview with picture maps, run `npm ci` and `npx expo start --go` with a compatible Expo Go version. Try importing [Cedar 07](docs/examples/cedar-day-sketch.cachelog). For native MapLibre maps and Bluetooth radio, use a development build.

1. Install the dependencies: `npm install`
2. Create a free Expo account and log in: `npx eas-cli@latest login`
3. Register your iPhone: `npx eas-cli@latest device:create` (open the link on the phone)
4. Build: `npx eas-cli@latest build --profile development --platform ios`
   This needs an Apple Developer account ($99 US/yr). EAS signs the app for you.
5. Install the build on the phone from the link EAS gives you, then run `npx expo start` on your laptop and open the app.

With a Mac and Xcode, `npx expo run:ios --device` does the same build locally.

## Checks

```
npm test            # unit tests: plan versioning, merge, diffs, files, pins, tallies, storage, map helpers, import
npm run typecheck
npx expo export --platform ios   # confirms the app bundles
```

## How data moves

Every file ends in `.cachelog`. Tap one that was AirDropped to you and it opens in the app, or use any Import button; the app works out which kind it is.

- **Plan (boss → crew):** Publish and send (or Send plan on the block screen) → AirDrop. Carries the block, the published version, the map images and every crew pin. Older or identical versions are skipped.
- **Crew updates (anyone → boss):** "Send my updates" carries that phone's bag-ups, pins and piece status. Importing the same file twice is safe.
- **Suggestion (boss/foreman → publishing boss):** Review → "Suggest instead". The receiver sees the change list and loads it into their draft; nothing is published until they review it.

See `docs/GAP-REVIEW.md` for what changed in v0.2 and why.

## Not done yet / needs a real phone

- Nothing has run on a device yet. Expect MapLibre, location and file-sharing issues to show up in the first test.
- The iPhone app renders GeoPDF images on-device. For a PDF with multiple georeferenced pages, choose the page to add. Native rendering and sharing need a device check. For a plain PDF, JPG, or PNG, import a flat, north-up map. In the full app, tap where its upper-left and lower-right corners belong on the basemap. You can also enter the west, south, east and north edges in WGS84 decimal degrees. Choose the page of a multipage PDF. For a photo from Apple Photos, first save a JPG or PNG copy to Files. Check the manually placed map against known landmarks before relying on it in the field.
- Map label font and the OpenFreeMap basemap style are unverified (the build machine couldn't reach them).
- Opening `.cachelog` files from AirDrop is wired up (file type registered, `/open` route) but untested on a device.
- Share complete plans and crew updates as files. In a native development build, a boss can pair one verified radio per planter and send assignment-only changes from one Bluetooth connection. The crew roster remembers phone delivery and human confirmation across restarts and allows retrying one unresolved update. The baseline map must already be on each phone. The planter’s paired radio can receive while Today, Map or Plan is open. Review and confirm from Today to apply the change. After you connect, the iPhone retries the same paired radio up to three times if Bluetooth drops while Cachelog is open. The pilot requires the app in the foreground. Import the full plan file for map changes.
