# Bench checklist: two phones, two nodes

Nothing here has been run. The boards had not arrived when this was written (2026-12-05). Mark each line Pass or Fail with the date and what you saw. A fail is useful: write what happened.

Needs: two iPhones with a development build of Blockline, two flashed nodes (same LoRa region, same primary channel and key), one published plan, a third node for the relay item, a stopwatch, and a USB power meter for the battery item.

Before starting, per node: erase, flash `cachelog_planter`, check it advertises over Bluetooth, and make sure a LoRa region is set (no region means no identity key). Forget the node in iPhone Bluetooth settings if it was bonded before an erase.

Result key: Pass [ ]  Fail [ ]  Notes ______

## 1. Pairing

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 1.1 | Boss phone: Crew radio, Find my radio, tap the boss node. | Connects. Screen shows "Radio XXXX". No ID typed. | | | |
| 1.2 | Boss: publish and share the plan file; planter imports it, picks a name. | Planter Crew radio screen offers Find my radio (boss radio is in the file). | | | |
| 1.3 | Planter: tap own node. | Connects; "Waiting for your crew boss"; "Crew boss radio XXXX: Saved on your radio and checked". | | | |
| 1.4 | Boss: within about 30 s a request appears: "Name, radio XXXX. Allow?" with six digits. | Planter screen shows the same six digits. Name comes from the boss's plan. | | | |
| 1.5 | Boss taps "Code matches. Allow". | Boss row shows "Saved on your radio and checked" for the planter within a few seconds. Planter card changes to "Your crew boss allowed this radio." | | | |
| 1.6 | Boss: Crew assignments lists the planter as paired. Planter: reconnect after closing the app. | Reconnects with no tapping. | | | |
| 1.7 | Boss: shows the plan version the planter reported (Send button no longer says to import a confirmation file). | Sending is enabled for a changed assignment. | | | |
| 1.8 | Hostile: start a request, then kill the boss app. Wait 5 minutes. | Planter shows the request timed out. Nothing was allowed. | | | |
| 1.9 | Hostile: on the boss, tap "Not them" for a real request. | Request disappears; planter stays waiting then times out; no pairing saved. | | | |
| 1.10 | Hostile: a third phone or node sends a request naming the same planter. | Boss shows a second request with a warning that others are asking; its code differs from the real planter's. | | | |
| 1.11 | Re-pair the same planter with a different node. | Boss sees "already has radio XXXX saved. Allowing replaces it", needs a second tap and a confirm dialog. Old radio no longer accepted afterwards. | | | |
| 1.12 | Planter imports a plan that names a different boss radio. | Warning and an approval dialog before any pairing. | | | |
| 1.13 | Advanced: enter IDs and key by hand on both phones. | Still connects and exchanges updates. | | | |
| 1.14 | Does `add_contact` apply without a session key from the local phone, and does the node-list read-back show the key and the verified flag? | Read-back shows "checked". If it only says "not marked verified" or "did not confirm", record it. | | | |
| 1.15 | Is the broadcast (hop limit 0, no ack, `PRIVATE_APP`) received by the other node and handed to the phone? | Request arrives. If only some arrive, note distance and orientation. | | | |
| 1.16 | Node with no LoRa region. | Plain message that the radio has no security key; no crash. | | | |

## 2. Assignment change

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 2.1 | Boss moves a planter to another piece and cache, publishes, opens Crew radio, Send. | Row says "Awaiting delivery". | | | |
| 2.2 | Planter phone (app open, radio connected). | "New assignment" card and a haptic. | | | |
| 2.3 | Boss row. | "Delivered, awaiting confirmation" only after the planter's phone replied. | | | |
| 2.4 | Planter taps Confirm. | Boss row "Confirmed by planter". Today and Map show the new assignment. | | | |
| 2.5 | Turn the planter node off during send, then back on. | Boss can retry; no false "Delivered". | | | |
| 2.6 | A change that moves a cache or boundary. | Boss is told to share the full plan file. | | | |

## 3. Bag-up upload

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 3.1 | Planter logs 100 trees with the radio on. | Boss count rises by exactly 100; planter shows a saved receipt. | | | |
| 3.2 | Undo that bag-up. | Boss total returns. | | | |
| 3.3 | Planter node off, log 100, restart the app, node on. | Pending count visible; the entry uploads once; no duplicate. | | | |
| 3.4 | Import the same crew update file on the boss. | Count unchanged. | | | |
| 3.5 | Drop a pin and mark a piece in progress. | Boss sees both. | | | |

## 4. Relay (needs a third node)

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 4.1 | Put the third node between the two phones' nodes, out of direct range of each other. Send an assignment and a bag-up. | Delivered through the relay. Record hops. | | | |
| 4.2 | Repeat the pairing from section 1 out of direct range. | Expected to fail: pairing broadcasts use hop limit 0. Record the result. | | | |

## 5. Store and forward

Not implemented. A node does not keep Blockline messages while the other end is away. What exists is the phone's own outbox for bag-ups (retries when the radio is back) and a 16-slot RAM queue on the node that is lost on power loss.

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 5.1 | Send an assignment while the planter is out of range, then bring them back. | The boss phone must send it again; nothing arrives by itself. Record whether anything was held. | | | |
| 5.2 | Power-cycle the boss node mid-send. | Nothing is claimed delivered that was not. | | | |

## 6. Plan report

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 6.1 | Planter reconnects after the boss published v2. | Boss gets the version report on reconnect or within 10 minutes while both are connected. | | | |
| 6.2 | Planter's plan is older than the boss's baseline. | Boss reason: waiting for the planter's phone to report the baseline version. | | | |

## 7. Battery

| # | Step | Expect | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| 7.1 | Planter node, connected to the phone, idle for 1 h. Record battery percent and current. | Number recorded; no runtime claim made from it. | | | |
| 7.2 | Same with the app closed on the phone. | Record. | | | |
| 7.3 | Phone in a bag, screen locked, 30 minutes. | Record whether the link survives. Background sync is not built. | | | |
