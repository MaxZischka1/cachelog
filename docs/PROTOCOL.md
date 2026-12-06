# Crew radio protocol

Status: written against the firmware source (`planter-bringup`, `d67fb1c`) and the installed `@meshtastic/protobufs` 2.8.0. **Nothing here has run on a radio.** The boards have not arrived. Every statement about radio behaviour is what the source says should happen, to be confirmed on the bench (see `docs/TESTING.md`).

`docs/crew-radio.md` still describes the CL1 and CB1 frames in detail. This file adds the BLE layer, the new CJ1 pairing frames and the security limits.

## 1. BLE to the node

The phone talks to its own node through the Meshtastic GATT service (`6ba1b218-15a8-461f-9fa8-5dcae273eafd`): write `ToRadio` to `f75c76d2-...`, read `FromRadio` from `2c55e69e-...`, and read again whenever `FromNum` (`ed9da18c-...`) notifies. One session at a time, serialised (`src/mesh/session.ts`).

Handshake: write `ToRadio.wantConfigId = <random>`. The node replies with `myInfo`, its own `nodeInfo`, config blocks, the other nodes' `nodeInfo`, then `configCompleteId = <that id>`. The session is ready when it has seen `myInfo` and the matching `configCompleteId`.

What the app reads from the handshake (new):

| Need | Source | Note |
| --- | --- | --- |
| Own node number | `myInfo.myNodeNum` | A typed or saved ID is only an expectation; a mismatch fails the connection. |
| Own public key | own `nodeInfo.user.publicKey`, else `config.security.publicKey` | Public half only. The security block also carries the private key (unless lockdown redacts it); the app never stores or logs it. |
| What the node holds for a peer | other `nodeInfo`: `user.publicKey`, `isKeyManuallyVerified` | Used for read-back. |

A node with no LoRa region set has no identity key (`NodeDB.cpp`, `regionBlocksKeygen`). The app then stops with a plain message instead of pairing.

## 2. Frames

All application frames are canonical compact JSON arrays in UTF-8, at most 200 bytes, on `PRIVATE_APP` (256). Decoders re-encode and compare bytes, so non-canonical input is rejected.

| Family | Purpose | Doc |
| --- | --- | --- |
| CL1 | boss to planter assignment changes, planter receipts | `docs/crew-radio.md` |
| CB1 | planter to boss bag-ups, undos, pins, piece status, boss receipts | `docs/crew-radio.md` |
| CJ1 | pairing and plan report | below |

CL1 and CB1 are unchanged.

### CJ1

| Kind | Wire | Transport |
| --- | --- | --- |
| Join request | `["CJ1","q",bossNode,scope,planterId,planterKeyB64,commit]` | broadcast, not authenticated |
| Challenge | `["CJ1","c",planterNode,session,bossNonceHex]` | broadcast, not authenticated |
| Reveal | `["CJ1","r",bossNode,session,planterNonceHex]` | broadcast, not authenticated |
| Allow | `["CJ1","a",session,planterId]` | PKI direct message from the boss key |
| Plan held | `["CJ1","h",scope,planterId,version,publishedAt]` | PKI direct message from the planter key |

* `scope` = first 8 bytes of SHA-256 of `["CJ1","scope",blockId,bossNode,bossKeyHex]`, hex. Ties a request to one block and one boss radio.
* `commit` = first 16 bytes of SHA-256 of `["CJ1","commit",scope,planterId,bossNode,bossKeyHex,planterNode,planterKeyHex,planterNonceHex]`. `session` is its first 8 bytes in hex.
* Short code = SHA-256 of `["CJ1","code",...same context...,planterNonceHex,bossNonceHex]`, first 4 bytes as an unsigned integer, modulo 1,000,000, six digits.
* The planter's node number comes from the radio-reported sender of the broadcast, not from the frame. The planter name shown to the boss comes from the boss's own plan, looked up by `planterId`, never from the air.
* Broadcasts are sent with `hopLimit 0` and no ack: pairing is in person, and nothing relays them.

Broadcast packets from the mesh are accepted by the app only if they decode as request, challenge or reveal. Everything else, including CL1 and CB1, is ignored when it arrives unauthenticated. A request, challenge or reveal arriving inside a PKI message is ignored too.

## 3. Pairing state machine

Setup: the boss connects their own radio (one tap, nothing typed). The app writes the radio's node ID and key into the block (`block.bossRadio`), which travels in the next plan file. The planter imports that file, picks their name, and taps their own radio.

1. **Planter taps radio.** Phone reads own ID and key, reads the boss radio from the plan, saves a pending pairing (`awaitingBoss`), and tells its own node to hold the boss key (`add_contact`, `manually_verified`, section 4). It picks a random 128-bit nonce, commits to it, and broadcasts the request. It repeats every 10 s, at most 8 sends, for at most 5 minutes.
2. **Boss hears the request.** It validates (section 5), keeps it in a table, and broadcasts a challenge with its own random nonce. Nothing is shown yet.
3. **Planter hears the challenge** from the boss radio, for its own session, and uses the first one only. It computes the code, shows it, and broadcasts the reveal.
4. **Boss hears the reveal**, checks it against the commitment, computes the code and shows "Sam, radio 7F3A. Allow?" with the code. A bad reveal drops the session.
5. **Both people compare six digits.** The boss taps "Code matches. Allow" (or "Not them"). If a different radio is already saved for that planter, the screen says so and a second explicit tap is needed.
6. **Boss allows.** The app saves the planter's radio and key, pins it for this session, writes `add_contact` to its own node, reads the node list back, and only when the node shows the key sends the allow message as a PKI direct message. It resends up to three times, 6 s apart, until the planter answers.
7. **Planter hears the allow**, authenticated by the boss key from the plan file, and only after having used a challenge. It marks the pairing complete and sends a plan-held report.
8. **Boss records the plan-held report** (version and publication time) for that planter. This replaces the earlier file round trip that unlocked sending an assignment change. It is a report from the planter's phone, not a person confirming; the assignment still needs the planter's own confirm.

Reconnects: the planter app sends a plan-held report after every connection, 15 s and 60 s later, every 10 minutes while connected, and whenever its plan version changes. The boss app gets the report only if it is connected and in range at the time.

Why a commitment: if the code were only a hash of both keys, an attacker who sees a request could grind for a substitute key that shows the same six digits. With commit and reveal the planter fixes its nonce before it sees the boss's, so a substituted key shows a different code with probability about 1 - 10^-6 per attempt, and each attempt needs a fresh session that the boss rate-limits.

## 4. `add_contact`

`AdminMessage.add_contact` (`SharedContact`: node number, `User` with ID, names and public key, `manually_verified = true`) is sent as a local admin packet to the app's own node. The firmware (`NodeDB::addFromContact`) then stores the key, favourites the node and sets the manually-verified bit, and refuses later contact updates that carry a different key unless they are also manually verified.

* The node does not reply. The app asks for the node list again (`wantConfigId = 69421`, nodes only) and checks that the peer is listed with exactly that key. `verified` means key present and verified bit set; `key-only` means key present without the bit (the firmware refused the flag, for example at the protected-node cap); `missing` means neither. The screen shows "Saved on your radio and checked" only for `verified`.
* The app skips the write when the handshake already shows that key as verified, to avoid needless flash writes.
* Names are cut to fit the firmware limits (39 and 4 bytes).
* Whether a local admin packet needs no session key on this build, and whether the per-connection access control is compiled out for nRF52, are read from the source and are bench items.
* Removing a planter does not remove the contact from the node.

## 5. Security limits

Threat model: anyone in radio range can read and send broadcasts. The plan file is trusted as far as the channel it arrived on (AirDrop) and carries the boss radio identity. There is no server.

What the design does:

* Never auto-accepts. Allowing is a human tap on the boss phone after comparing the code.
* The code binds both public keys, both node numbers, the planter ID, the block and the boss, and uses commit and reveal (above).
* Boss-side validation of a request: right boss node and scope; planter ID exists on the current plan; key is 32 non-zero bytes and is not the boss key; sender is not the boss radio; sender is not already pinned to a different planter; canonical frame of at most 200 bytes.
* Boss-side limits: 8 pending, 3 per planter, 6 new sessions per minute on the air, one new session per radio per 20 s, a repeat answered at most every 8 s, requests expire after 5 minutes.
* Planter-side: accepts one challenge, only from the boss radio named in the plan, for its own session and node. An allow is accepted only as a PKI message from that boss key and only after a challenge. Retries are bounded.
* A saved verified radio for a planter is never replaced silently. The boss sees the old radio's last four digits and must tap a second confirmation. A radio or key already bound to another planter on the block is refused. On the planter side, a plan that names a different boss radio than the saved one needs an explicit approval.
* Randomness: `crypto.getRandomValues` or the native UUID generator; the app refuses to pair rather than fall back to `Math.random`.
* The planter's own private key and the node's private key are never stored, logged or sent by the app.

What it does not do (see `docs/OPEN-ITEMS.md`):

* A person who ignores the code can be tricked. The code only helps if it is compared.
* A flood from many spoofed radio IDs can fill the boss's pending table and block a real request until entries expire. Nothing is spent or granted, and the boss can retry.
* Broadcast frames are unsigned and the sender field is whatever the radio reports; only the PKI messages are authenticated.
* The plan file is trusted for the boss identity. Someone who can swap the plan file can point planters at a different radio.
* No revocation: removing a planter from the app stops the app trusting them but does not delete the key from the node.
* Node numbers are derived from the public key in this firmware, but the app does not enforce that relation.
