# Mesh sync: review and implementation plan (awaiting approval)

Date: 2026-12-05. Status: proposal. No product code has been written.

## 1. Intent

Planters and crew bosses should prefer Cachelog to paper and radio. The pilot target: flash two
nodes, open the app on two iPhones, and within a few minutes exchange plan changes and bag-ups over
the mesh with almost no manual steps. Every delivery claim on screen must be true.

Non-goals: sending map images over LoRa, Android background sync, a server or web dashboard,
a new mesh protocol.

## 2. What exists today

Newest app code is `origin/field-pilot-20261126` at `85f49ff`. The checkout in `~/cachelog` is on
`map-cutting` (`a35effc`), four commits behind it, and its `node_modules` is incomplete
(no `tsc`, no `jest` binary). In the Codex worktree at `85f49ff`, 314 tests and the typecheck pass
(run 2026-12-05; lint and iOS export not re-run).

| Area | State at `85f49ff` |
| --- | --- |
| BLE to node | Meshtastic GATT service via `react-native-ble-plx` (`src/ui/meshBle.ts`, `src/mesh/session.ts`) |
| Boss to planter | `CL1`: assignment-only change against the previous version; delivery and human confirm are separate |
| Planter to boss | `CB1`: bag-ups, undos, pins, pin resolutions, piece status; boss receipt; retry outbox in SQLite |
| Security | PKI direct messages on `PRIVATE_APP` (256) to pinned node ID + public key |
| Pairing | Typed by hand: hex node IDs and a pasted 32-byte public key |
| Lifecycle | Reconnect and send only while the app is in the foreground |
| Status | `RadioStatus` bar: link, pending, file-only |
| Firmware | Meshtastic fork `MaxZischka1/RAK4630Firmware`, branch `planter-bringup` (`d67fb1c`), env `cachelog_planter`: PlanterBoard pins, battery divider, LED patterns, phone-queue headroom |

Hardware: your notes from 2026-12-04 list flashing, BLE, power, GNSS and over-the-air behaviour as
unverified. This machine shows no serial port for a node.

## 3. Gaps against the pilot target

1. **A freshly flashed node is not usable by Cachelog.** With LoRa region unset the firmware
   generates no identity key (`NodeDB.cpp`, `regionBlocksKeygen`). `cachelog_planter` sets no region,
   so today the Meshtastic app is needed first.
2. **Mesh sends are blocked until a file comes back.** The boss cannot send a change until the planter's
   plan receipt for the previous version has been imported from a crew update file
   (`crewRadio.tsx:569`), and `CB1` does not carry that receipt.
3. **Pairing needs typing**, and the app never gives the radio its peer's key. The firmware refuses a
   PKI message to a node whose key it does not hold (`PKI_SEND_FAIL_PUBLIC_KEY`). It does accept
   `add_contact` admin messages, so the app can supply the key itself.
4. **A pocketed phone does not sync.** Everything is gated on the app being active.
5. **Only assignment changes travel mid-day.** A moved cache, new counts, a new hazard or a note needs
   a file. A planter who missed one version cannot take the next.
6. **Status is partial.** No "last mesh contact", no "3/8 planters updated", no collection view.
7. **Nodes do not store messages for long.** Meshtastic Store & Forward is built for ESP32/PSRAM, not
   nRF52. Today storage is the phone outbox plus a 16-slot RAM queue on the node, lost on power loss.
8. **Battery life is unmeasured.**

## 4. Approaches

| | A. Extend the Meshtastic fork (recommended) | B. Custom firmware (Arduino or Zephyr) | C. Stock Meshtastic, app changes only |
| --- | --- | --- | --- |
| Reuses | App protocol, tests, PlanterBoard target | Data model only | App protocol |
| Gets | Routing, encryption, BLE, power handling already written | Full control of sleep and radio timing | Easiest upgrades |
| Costs | GPL-3, upstream merges, limited flash and RAM | Rebuild mesh, security, BLE and DFU; rewrite the app transport | Manual region setup, PlanterBoard pins wrong, no node storage |

A is the pick: field reliability matters most, and most of it already exists. B would only be worth
revisiting if measured current draw on A cannot meet a shift on a pack you are willing to carry. C does
not run correctly on your board.

## 5. Plan

Work happens on a new branch `mesh-sync` from `origin/field-pilot-20261126`, and a firmware branch from
`planter-bringup`. `map-cutting` and `docs/prompts/` stay untouched. Each phase is test-first, ends with
`npm test`, typecheck and lint, and is committed separately.

### Phase 0: baseline
Clean install, confirm 314 tests, build `pio run -e cachelog_planter` unmodified.

### Phase 1: a fresh flash works
- Per-env build flags (not the repo-wide `userPrefs.jsonc`): region, modem preset, role, BLE PIN,
  GPS mode, position precision 0, long position and telemetry intervals.
- Flashing guide: bootloader check, SWD (J9) first-time path, UF2 updates. Build-time defaults apply
  only on first boot or factory reset, so a board with saved settings needs the factory-erase UF2
  from `bin/` first. An iPhone bonded to an erased radio may need "Forget This Device" before it
  reconnects; both are test steps.
- Done when: erase, flash, connect from Cachelog, node reports a node ID and public key.

### Phase 2: pairing without typing
- App reads its node's ID and public key from the connection handshake.
- Plan file carries the boss radio's identity (optional field; old files still load).
- Planter imports, picks a name, taps their radio once. The phone broadcasts a join request. The boss
  sees "Sam, radio 7F3A. Allow?" and taps once after checking the code on Sam's screen.
- Both apps push the peer key to their own node with `add_contact`, `manually_verified: true`, so a
  later unverified contact update cannot replace it. The firmware's per-connection access control is
  compiled out for nRF52 unless lockdown is enabled (`configuration.h`), and this build does not
  enable it. Confirm on the bench.
- The join exchange and every reconnect report the planter's plan version and publication time over
  the mesh. This replaces the file round trip that currently unlocks sending.
- Manual entry stays under an "Advanced" disclosure.

**Hardware checkpoint.** After Phase 2 you run the two-phone, two-node bench test: pair, send an
assignment change, log a bag-up. The existing `CL1` and `CB1` frames cover it. Phases 3 to 6 start after
that passes, so they are not built on untested hardware.

### Phase 3: sync with the phone in the bag
- iOS `bluetooth-central` background mode and BLE state restoration.
- Outbox driven by BLE notifications instead of JavaScript timers.
- Local notification for a new assignment or hazard (adds `expo-notifications`).
- Limits to state in the app: swiping Cachelog away stops sync; iOS may delay background work.
  Behaviour has to be measured on real phones.

### Phase 4: mid-day plan changes (`CP1`)
- Supported: assignments; cache add, move, rename, counts, remove; point hazard add and remove; notes.
- Diff runs from the version each planter last acknowledged to the latest, so missed versions heal.
- At most 200 bytes per frame, up to 4 parts. Larger changes say "Share the plan file".
- Frame carries `publishedAt`, `parentVersion`, author, message and a digest of the resulting content.
  The boss builds the published version by decoding its own frame and applying it to the previous one,
  so both phones start from identical numbers and unchanged geometry is left alone. The planter saves a
  real version N in SQLite and accepts it only if the digest matches.
- Hazards display on arrival, marked unconfirmed. Assignment changes still need the planter's confirm.
- Quick Publish gets one button: "Publish and send".

### Phase 5: honest status and the two home screens
- Sync bar on every screen, including when no radio is set up.
- Last-heard time per peer; states: queued, sent to radio, received by phone, confirmed by person.
- Boss collect view: "3/8 updated", per planter last contact, entries received, who needs a visit.
  Collection runs by itself when in range; "Retry now" is the one tap.
- Planter home: bag-up controls first, a one-tap Pin button (type, then saved at GPS), radio card below.
- Boss hazard pins relay to planters.

### Phase 6: node storage (after a two-node bench run)
- Small firmware module that keeps undelivered Cachelog packets in internal flash and resends when the
  destination is heard. Capacity and flash wear need measuring first; PlanterBoard builds without
  external flash.
- Until then the UI says the phone is holding the update.

### Phase 7: power
Measure at the battery per `12-hour-power.md`, then tune. No runtime claim before that.

### Documents delivered alongside
`docs/PROTOCOL.md` (BLE, LoRa frames, sync state machine), `docs/TESTING.md` (pairing, plan push,
upload, relay, store and forward, battery; each item marked pass/fail by you), `docs/FLASHING.md`,
`docs/OPEN-ITEMS.md`.

## 6. Spec and data model changes
- `SPEC.md`: move "mid-day plan updates over LoRa" from later to the pilot; add a table of what travels
  by file and what by mesh.
- `PRODUCT.md`: "no live sync in the block" is no longer true.
- `CONTRACTS.md` / types: optional radio identity on plan files; per-planter acknowledged version;
  last-heard per peer (SQLite migration 4); coordinate rounding at publish.

## 7. Limits to know now
- Full plans with maps are too large for LoRa. The morning plan still goes by AirDrop; mesh covers the day.
- Two nodes cannot show relaying. That needs a third node.
- Multi-day: at the same draw, three 12-hour days need three times the capacity of one. The proposed
  332 mAh pack allows about 22 mA average for one shift with 20% reserve. Actual draw is unknown.
- Unicast to 18 planters multiplies airtime. Fine for the pilot; measure before a full crew.

## 8. Decisions

Needed before work starts:

1. **Pairing trust.** Recommended: the boss approves a join request after matching a short code. Stricter
   alternative: identities travel only inside AirDropped files, at one extra AirDrop per planter.
2. **Boards.** Which are assembled and bootloaded (PlanterBoard, stock RAK4631, or both), and has either
   run firmware?

Defaults used unless you object:

| Topic | Default |
| --- | --- |
| Radio region | US915, assuming you plant in Canada |
| Node GNSS | Off, using phone GPS, as your power budget advises. You asked for node GNSS, so an on-demand fix is added after power measurements |
| BLE PIN | One crew PIN set at build time instead of 123456 |
| `@meshtastic/protobufs` (GPL-3) in the app | Keep for a private pilot; get advice before commercial distribution |

Safety check before charging a pack: your notes show the 3.3 kΩ charge resistor gives about 303 mA,
above the candidate cell's 175 mA standard rate (350 mA maximum). Confirm the cell and charger first.
