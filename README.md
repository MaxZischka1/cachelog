# Blockline

Crew planning for tree planting: the crew boss plans caches, pieces and assignments, reviews a plain-language list of changes, publishes a numbered plan, and sends it to assigned accounts. Planters get a morning brief and an offline map, and log bag-ups. At the end of the day, tallies are checked against cache drops and bag-ups, and payroll is exported as CSV.

Expo SDK 58 · React Native · TypeScript · MapLibre · SQLite. Field work runs offline. Email sign-in, approval and crew changes need a connection.

See `SPEC.md` for the feature checklist and `CONTRACTS.md` for how the modules fit together.

## Accounts and field work

Sign in with your email. If the message contains a link, copy the unopened link and choose **Got a link instead?** in Blockline. Choose your company, request access with your crew-list name and refresh after approval and assignment. A verified email alone does not unlock the map or logs.

An administrator reviews requests under **Organization**, assigns crews and can promote an assigned planter to crew boss. From **My crew**, a boss can add an approved, unassigned planter from that company by exact verified email. A boss cannot grant approvals or promote people. See the [operator guide](supabase/README.md).

Open the plan from your boss, tap **Start planting → Add trees** and enter a positive whole count. Use **Undo** for mistakes and **Finish** for a session summary. Days and Stats include saved entries even after restarting. Previous plans open read-only. The account ID identifies the planter even when two people have the same name.

### Replacing a phone

On the sign-in screen, select **Recover account** and use your original email. Recovery requires access to that inbox and will never register a new email. Allow a minute before requesting another code. Check your crew and published plans after signing in. Back up unsent work on the old phone before you retire it.

If a phone was lost, open **Organization → Sign out other devices** on the replacement. This revokes other refresh tokens. Existing access tokens can last until expiry. On native devices, previously authorized local records may remain accessible until the phone receives an updated membership decision; revoking sessions does not erase saved files. Use the phone’s remote lock feature and tell your company about a lost device.

### Backups, location and deletion

In **Settings → Backup**, create a protected file with a passphrase of at least 12 characters. Save it off the phone and store the passphrase separately. Blockline cannot recover a lost passphrase. Unprotected exports require confirmation and expose the contents to anyone who gets the file.

Restore with the same account, company, crew and role. Review the record counts before confirming. Restore adds missing records and preserves existing ones. Backups include saved block and plan history, drafts, log entries, available map pictures and received versions’ saved rates. Protected files support 32 MiB of serialized data. Large images can be left out with confirmation. Keep the original maps. Older files may lack historical maps or rates. Check totals before payroll and reconnect to refresh assignments and sync status. The transfer excludes sign-in credentials, radio keys, background tiles and sync checkpoints.

**Settings → Location privacy** controls GPS and compass use for all accounts on this device. Turning it off also stops live emergency coordinates. Saved pins and emergency details remain.

**Organization → Delete account** is available while awaiting approval and after joining. It requires access to your email and permanent deletion confirmation. Deletion removes the sign-in identity, sessions, membership and admin grants. The last administrator needs a replacement first. Shared plans, counts, local files and existing exports remain. A new account using the same email cannot restore the deleted account’s backups.

### Sending a plan and collecting counts

Publish the plan with verified crew accounts. Everyone listed receives the full plan, including names, assignments, maps and rates. Check that audience before publishing. Cloud delivery excludes crew pins. A successful upload confirms server receipt. Ask planters to open the map before leaving coverage.

Blockline checks on opening or returning to the app, after edits and about every 45 seconds while active. Tomorrow’s plan can download early without replacing today’s map and rates. Counts and undo entries stay on the phone offline. Reopen Blockline with coverage to send them and use **Retry** if sync pauses. The boss collects updates in the publishing workspace.

The cloud limit is 12 MiB per encoded plan. Use files for larger maps or when both phones are offline. For file-only blocks, send crew updates as files too. Cloud sync does not restore a whole phone.

### Before leaving coverage

Open Settings and refresh access. The native app warns when the last approved access check is older than seven days for planters or 24 hours for bosses. These are reminder thresholds, not offline access expiration: a previously authorized workspace remains available locally until a server membership decision changes it. Online permissions are checked by the server. The web client rechecks on reload. Sign out retains local files; revocation cannot erase offline copies. The exact local-access policy is a release gate.

The field database is separate for each account, company, crew and role. Changing any of these opens a different workspace. Signing in can retrieve eligible published plans. Keep a compatible backup for drafts, personal log history and unsent work. Pilot guest databases remain on disk and cannot be claimed by the first person who signs in. Legacy files without account IDs require a verified reissue. See the [launch review](docs/LAUNCH-REVIEW.md) before upgrading a device with unsent work.

## Sketch tomorrow’s block

Open a block and choose **Plan tomorrow**. The draft starts with the last published layout. Use **Draw area** to trace a piece, **Sketch** for a labeled tree line, arrow or freehand mark, and **+ Cache** to place a landing. Tap a piece or cache and choose **Choose planters** to put several planters there, including anyone who has yet to receive a piece. Review the date and changes, choose **Publish and send**, and check the upload status. You can also share the full plan file.

The Cedar 07 fixture predates accounts. For a field test, publish a fresh plan using the assigned test accounts.

## Run it on your iPhone

For a preview with picture maps, run `npm ci` and `npx expo start --go` with a compatible Expo Go version. For native MapLibre maps and Bluetooth radio, use a development build.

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

## File sharing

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
- Share complete plans and crew updates as files. In a native development build, a boss can pair one verified radio per planter and send assignment-only changes from one Bluetooth connection. The crew roster remembers phone delivery and human confirmation across restarts and allows retrying one unresolved update. The baseline map must already be on each phone. The planter’s paired radio can receive while Today, Map or Plan is open. Review and confirm from Today to apply the change. After you connect, the iPhone retries the same paired radio up to three times if Bluetooth drops while Blockline is open. The pilot requires the app in the foreground. Import the full plan file for map changes.
