# Open items

Written 2026-12-05. None of the radio behaviour has run on hardware.

## Built in this change, simulated only

Tested with a fake GATT transport and in-memory state machines, never with a radio:

* CJ1 frames, commit-and-reveal short code, boss join table with limits, planter join state, replacement and conflict rules (`src/mesh/join*.ts`).
* Session: identity from handshake, pairing broadcasts, `add_contact` with node-list read-back (`src/mesh/session.ts`, `src/mesh/protobuf.ts`).
* Plan report that replaces the file round trip for unlocking a send.
* The screens (`src/app/mesh.tsx`) are typechecked only. No screen has been rendered or tapped.

## Needs the bench first

* Local `add_contact` is accepted without a session key, and the read-back shows the key and verified flag (TESTING 1.14).
* A phone broadcast with hop limit 0 and no ack reaches the other node and is handed to its phone (1.15).
* The firmware's per-connection access control is compiled out for nRF52 unless lockdown is on (spec section 5, Phase 2). Not confirmed.
* Node-list read-back timing: the app waits up to 4 s, 3 tries. May be too short or long.
* Channel match: both nodes must share the primary channel key to hear pairing broadcasts. Firmware defaults are another agent's work; re-check after it lands.

## Gaps and decisions

1. **Import path does not save the boss radio when the plan version is unchanged.** The boss radio travels in `block.bossRadio`. `useImportFlow` skips a plan the phone already has, so a planter who imported v1 before the boss connected their radio never gets it. Workaround built: "Read boss radio from a plan file" on the planter's Crew radio screen. Proper fix is in `src/ui/hooks/useImportFlow.ts` (not touched): save `file.block.bossRadio` on the skip branches. Also `src/app/boss/[blockId]/share.tsx` should nudge the boss to connect their radio before sharing.
2. **Boss identity is in `block.bossRadio`, not a top-level plan file field.** Chosen so no edit to the owned-elsewhere share and import code was needed. The spec said "optional field on the plan file". Same effect, different place. Say if you want it moved.
3. **Pairing is direct range only** (hop limit 0). Planter and boss must be in the same place. Intentional, and the join-time relay case is a bench item (4.2).
4. **Spoofed floods.** A flood from many fake radio IDs fills the boss's pending table (8 total, 3 per planter) until entries expire (5 minutes). No data is granted. A real planter would retry.
5. **Six-digit code.** Chosen for readability. Commit and reveal makes each attempt about one in a million; each attempt needs a new session and the boss limits sessions to 6 a minute. Raising to eight digits is a one-line change if you want more margin.
6. **No revocation.** Removing a planter does not delete the contact from the node (`remove_by_nodenum` is not sent).
7. **Boss radio swap.** If the boss replaces their node, planters hold the old identity until they get a new plan file; the planter app flags a changed boss radio and asks for approval. The boss app does not yet warn when it connects a different radio than before.
8. **Node number is not checked against the key.** This firmware derives the node number from the key (`createNewIdentity`), so an app check would be possible, but it would break pairing if the derivation changes. Not enforced.
9. **Plan-held reports reach the boss only if it is connected at the time.** There is no store and forward. Reconnects and a 10 minute repeat cover most cases.
10. **No `plan-held` request from the boss.** The boss cannot ask a planter to resend. Planter phones repeat every 10 minutes while connected.
11. **Background sync, mid-day plan changes (CP1), the collect view, node storage, power work** are Phases 3 to 7 of the mesh spec and not started. Store and forward is not implemented.
12. **iOS only for the saved link.** Reconnect and saving of the boss pair stay behind the existing `Platform.OS === 'ios'` checks.
13. **Lint was not run.** ESLint is not installed in the shared dependencies. A lint command was run by mistake and tried to install it; the package manifest changes were reverted. Typecheck and tests are green except the existing missing generated PDF.js file error that also exists on the base commit.
14. **Format changes, all additive and optional:** `Block.bossRadio`, `PlanterRadioPair.awaitingBoss`, `DeviceSettings.radioPlanReports`. Old plan files load. Older apps ignore the new fields; a planter on an older app simply sees no boss radio and uses manual entry.

## Data-model and format changes in this branch (all optional, old files still load)

| Change | Where | Notes |
|---|---|---|
| `DeviceSettings.appearance` (`day`/`night`/`system`) | `src/core/types.ts` | Stored in the settings JSON blob, no migration. `app.json` `userInterfaceStyle` is now `automatic`, and `expo-system-ui` was added for Android. Needs a new native build. |
| `Block.bossRadio` | types | The boss radio's node and public key, carried in the plan file's block. Trusted from the file. |
| `PlanterRadioPair.awaitingBoss` | types | Pairing state. |
| `DeviceSettings.radioPlanReports` | types | Plan versions a planter phone reported over radio. A phone report, not a person's confirmation. |
| `DeviceSettings.formerDevices` | types, `backup.ts` | `{deviceId, planterId}` pairs. Only a planter phone restoring that same planter's backup adopts one. Boss phones never do. |
| `TallyEntry.pricesCents` | types, `tally/pricing.ts` | Prices in effect when the tally was saved. Older tallies still use the block's current price. Invalid values make `isValidLogEntry` drop the entry as damaged. |
| New file kind `cachelog-backup` (`.backup.cachelog`) | `core/backup.ts` | An older app opening one says "Not a Cachelog file". `sniffFile` now returns `unknown` for non-JSON. Backup `from.planterId` is new and optional. |
| CJ1 join frames | `docs/PROTOCOL.md` | CL1 and CB1 are unchanged. |
| Payroll CSV | `tally/csv.ts` | A planter with bag-ups and no tally has empty cells, not 0. |

## Spec conflicts to decide

- The firmware forces the US region on every boot (branch `cachelog-defaults`, not merged). The mesh spec says build defaults apply only on first boot.
- Not built: mid-day plan changes over the mesh (CP1), the boss collect view over radio, store-and-forward, power work.

## Not verified anywhere (browser only, or simulation only)

- Everything on a real iPhone and a real radio.
- MapLibre labels, the hazard-area label possibly repeating, the home-indicator gap, the multi-file picker.
- A second AirDrop arriving while the Crew files list is showing.
- The 375-wide layout when the radio bar is present, and large text (Dynamic Type) on the pad.
- The "Crew files received" list and the restore dialog were not reached by the capture script.
- Lint is not configured (ESLint is not a dependency).
