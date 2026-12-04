# Crew radio pilot

Pair each iPhone with its own configured Meshtastic radio and verify the other node’s ID and public key out of band. The boss binds planter radios by name on the Crew radio screen. Both phones need the same block, crew IDs and map from the full plan file. Keep Cachelog open in the foreground during the pilot.

## Transport

Cachelog exchanges Meshtastic ToRadio and FromRadio protobufs through BLE. It requests direct PKI-encrypted packets on PRIVATE_APP (256) to a pinned node and asks the radio for reliable delivery. The two application protocols share that port. CL1 carries assignments against a known baseline and separates phone delivery from the planter’s confirmation. CB1 carries original bag-up entries, their undo entries, and boss storage receipts.

CB1 uses canonical compact JSON arrays in UTF-8, at most 200 bytes each. The scope is the first eight bytes of SHA-256 of the compact JSON array ["CB1",blockId,planterId], lowercase hex. IDs and timestamps below are strings; species counts are positive integers.

| Kind | Fields in wire order |
| --- | --- |
| Bag-up | ["CB1","b",scope,id,day,createdAt,deviceId,author,cacheId,[[species,count],…]] |
| Undo | ["CB1","v",scope,id,day,createdAt,deviceId,author,targetId,reason] |
| Boss receipt | ["CB1","a",scope,id,digest] |

The digest is the first eight SHA-256 bytes of the exact entry frame, lowercase hex. Peer identity comes from the verified radio key. The boss checks block and planter scope, saves the original log entry, and replies with its receipt. A repeated identical entry can recover a lost receipt. The planter can send again from the saved log after a disconnect or app restart. Oversized records remain available in the crew update file. This provides phone-backed store-and-forward while radios are reachable; disconnected intermediate-node storage and multi-day battery life still need separate firmware work and physical tests.

## Two-phone acceptance run

1. Start with one published plan on two updated iPhones and a paired radio for each. Disable Wi-Fi and cellular, leaving Bluetooth on. Record the boss’s starting tree count.
2. Send a changed assignment between known pieces and caches. Observe phone delivery, deliberately wait, then confirm as the planter. Check both states on the boss.
3. Turn off the planter radio. Log 100 trees and restart Cachelog. Open the same block and check the pending upload count. Restore the radio with the boss in range and both apps open.
4. Check that the boss’s count increased by exactly 100 and the planter shows a saved receipt. Import the same crew update file on the boss phone. The count should stay unchanged.
5. Undo that bag-up. Repeat with the boss radio out of range and then back. The boss’s total should return to its starting value. Record time to receipt and battery usage during the outage.
6. Repeat steps 3–5 with the boss using another screen in the same active block. Use a third radio to test a relay. Record whether a phone, an endpoint radio or the relay retained the message.
