# Offline-first and low-connectivity UX for a field crew app

Scope note: I used about 20 tool calls. Primary sources fetched: the Ink & Switch local-first essay, Google Open Health Stack offline/sync design guidelines, web.dev offline UX guidelines, Esri Field Maps sync docs, Figma's multiplayer engineering blog, Meshtastic Apple app message docs, Google Maps offline help, Apple DTS forum posts (Quinn) on background execution and Multipeer Connectivity, and Apple TN3213. **Not fetched or verified this session** (treat as gaps): NN/g articles, Material Design and Apple HIG pages on offline state, Linear/Notion/Things/PowerSync/Ditto/Electric engineering blogs, WhatsApp tick semantics, Survey123/Avenza docs, goTenna/Bridgefy, iPhone Messages via satellite, and ACM papers on intermittent connectivity (ICTD/HCI4D).

Every finding ends with **Implication** (a one-line consequence for the field crew app).

## 1. Local-first principles, and what CRDT vs server-authoritative sync means for users

### Takeaway
Local-first holds that the copy on the device is the primary one: the app never shows a spinner, works without a network, and syncs over any channel, Bluetooth and local Wi-Fi included. Concurrent edits to the same field are the only true conflict. A server-authoritative design with per-property last-writer-wins, as Figma does it, is simpler and works well when a central arbiter exists. CRDTs earn their extra cost only when peers must merge with no server at all.

### Cited Findings
- Ink & Switch's seven ideals: (1) no spinners, (2) not trapped on one device, (3) the network is optional, (4) seamless collaboration, (5) the Long Now (data outlives the vendor), (6) security and privacy by default, (7) ultimate ownership and control. — [Ink & Switch, Local-first software (2019)](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Write every tally to on-device storage first and give instant feedback. The server is a backup and aggregation point, not a prerequisite for logging a bag-up.
- "The network is optional": users can read and write offline, and sync can happen later, "possibly via Bluetooth or local WiFi." — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Treat camp Wi-Fi, the truck, phone-to-phone and LoRa as interchangeable transports for one replicated event log, not as separate features.
- Conflicts arise only when users concurrently change the same property of the same object; everything else merges automatically. The CRDT "keeps track of the conflicting values, and leaves it to be resolved by the application or the user." Users of the prototypes "surprisingly rarely encounter conflicts." — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Bag-up events are add-only and owned by one planter, so they cannot conflict. Only mutable shared objects, such as the plan or a block assignment, need a conflict policy.
- CRDTs "store all history," which causes performance and storage costs over time. — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Prefer a simple append-only event log with IDs over a general-purpose CRDT document. You get the history benefit (an audit trail for pay) without the overhead of a general CRDT.
- Ink & Switch's Trellis prototype offered "time travel" through earlier states of a merged document. Without such tools "it can be difficult to understand how a document came to look the way it does." — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Give each planter's day total a "how this was calculated" view listing each event (time, count, species, block, source device). This is a trust tool for pay disputes.
- The essay does not specify a sync indicator. It flags how to "communicate online and offline states" as an open question; its prototypes kept working without warnings. — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Don't make "offline" an alarming state. In the bush it is the normal state.
- Figma: the server is the final arbiter and defines event order, so no timestamps are needed. The server keeps the last value received per property per object (last-writer-wins). Edits to different properties don't conflict. Figma rejected OT as "very complicated and hard to implement correctly" and CRDTs as aimed at decentralized systems, though it borrows LWW registers. — [Figma blog, How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)
  - **Implication:** For the plan, a single-writer, server- or crew-boss-authoritative model with version numbers is enough. You don't need CRDT merges for something only the crew boss edits.
- Figma offline: on reconnect the client downloads a fresh copy, reapplies its offline edits on top, and resumes. Local edits apply immediately. Incoming server values that conflict with pending, unacknowledged local edits are discarded to avoid flicker. — [Figma blog](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)
  - **Implication:** At camp sync, pull the authoritative state first, then replay the planter's unacknowledged events (idempotent by event ID). Never let a server snapshot visually "erase" a planter's local tallies before they are acknowledged.
- Ink & Switch's later work (Upwelling, Patchwork) addresses "creative privacy while still ensuring every change can be accounted for" and calls for tools to "examine the history, review changes, and evaluate alternatives." It notes Git's steep learning curve for non-technical users. — [Ink & Switch, Universal version control](https://www.inkandswitch.com/universal-version-control/)
  - **Implication:** Model plan revisions as named, numbered versions (a "draft" the crew boss publishes) with a plain-language "what changed since v3" diff, not as live edits that silently mutate.

### Inferences
- The domain fits a hybrid. (a) Planter events are append-only and single-writer, so they never conflict and can be gossiped peer-to-peer safely. (b) The plan is single-writer (crew boss) and versioned, so "highest version wins" is unambiguous across any transport. True multi-writer merges are needed nowhere, which removes most conflict UX by design.
- Event IDs (device ID plus a monotonic counter, or UUIDs) make dedup trivial when the same events arrive by several routes (peer relay, then later camp Wi-Fi).

### Gaps
- I did not fetch Linear's sync engine talks, the PowerSync, Ditto or ElectricSQL blogs, or the Local-First Conf 2024–2026 talks, so I have no citations on their UX conventions.
- Ink & Switch's Keyhive (local-first access control) and Beehive work, relevant to authenticating the crew boss as sole plan writer, were not reviewed.

## 2. Communicating sync state without anxiety or noise

### Takeaway
The best-documented guidance (Google Open Health Stack, written for community health workers offline in the field) recommends a small set of sync states, offline shown in neutral grey rather than as an error, "last synced" timestamps only on key screens, reassurance that work is saved, and error messages only when action is urgent. Field Maps shows pending-edit counts per map and changes its sync icon when edits are unsynced. Meshtastic shows how delivery status can be made specific for each message.

### Cited Findings
- Four states: offline, syncing, sync failed, sync complete. "Only show the status bar when relevant." Offline uses neutral grey, not error styling. Syncing uses a light blue bar and icon. Complete shows a checkmark and "sync complete." If a sync fails because the device is offline, show "offline," not "failed." — [Google Open Health Stack, Offline & Sync guidelines](https://developers.google.com/open-health-stack/design/offline-sync-guideline)
  - **Implication:** Out in the block, show a calm "Not connected · 23 tallies saved on phone." Never show red "sync failed" just because there's no signal.
- Show "last updated" timestamps sparingly, on lists and key cards, not on every field. Above 24 hours, reduce precision. The manual sync page shows last sync and next scheduled sync. — [Google OHS](https://developers.google.com/open-health-stack/design/offline-sync-guideline)
  - **Implication:** Put "Plan v4 · received 9:42 pm last night" in the header, and "Last uploaded at camp: today 6:10 am" on the tally screen, nowhere else.
- Reassure users they can keep working offline and that changes will upload later. Avoid retry countdowns. Avoid alarmist or guilt-inducing reminders. "Only provide error messages when action is urgent." Avoid generic "Something went wrong." Give fix steps, a second set if the first fails, and a human help path. — [Google OHS](https://developers.google.com/open-health-stack/design/offline-sync-guideline)
  - **Implication:** Escalate only when it matters for pay: for example "Your tallies from yesterday still haven't reached the crew boss. Open the app on camp Wi-Fi or tap Share with crew boss."
- Prioritize what syncs first (the record just completed). Use a progress bar with percentage, not spinners. Offer a manual "sync now." Don't make users pick granular data to sync. — [Google OHS](https://developers.google.com/open-health-stack/design/offline-sync-guideline)
  - **Implication:** At camp, upload today's tallies before any map tiles or photos, with one big "Sync now" button and a percentage bar.
- Tell users the app's state and what they can still do (for example, "Messages will be sent when the network is restored"). Distinguish "the network is down" from "you are disconnected." Avoid the word "offline" and jargon with non-technical audiences. Use action-based language. Don't rely on color alone. Greyed-out UI for offline can read as "disabled," so add labels. — [web.dev, Offline UX design guidelines](https://web.dev/articles/offline-ux-design-guidelines)
  - **Implication:** Write the copy as "Saved on your phone, will send at camp," not "Offline, queued." Pair every status color with an icon and text, which also matters in bright sun and with gloves.
- "Some apps can always show the last time they were updated." Notify users of content updates with a visual cue such as a toast. Don't auto-replace content the user is reading: use tap-to-update so they don't lose their place. — [web.dev](https://web.dev/articles/offline-ux-design-guidelines)
  - **Implication:** When a mid-day plan v5 arrives by peer or LoRa, show a banner "New plan from crew boss, tap to view changes" instead of silently swapping the planter's map.
- Field Maps: the Sync icon changes when there are unsynced edits. The Maps list shows the number of local edits per map. A Sync panel lists them. Auto-sync runs every 15 minutes only if a connection exists and the app is on screen. Cellular sync is off by default. — [Esri ArcGIS Field Maps, Sync](https://doc.esri.com/en/arcgis-field-maps/latest/use-maps/sync.html)
  - **Implication:** A pending count ("12 not yet sent") on the sync button is a proven field-app convention. Auto-sync while foregrounded on camp Wi-Fi.
- Meshtastic iOS gives distinct per-message states: "Sending..." (orange clock), "Delivered to mesh" (channel), "Delivered to recipient" (DM), "Relayed, not confirmed by recipient" (orange), "Failed to deliver to mesh" after retries or timeout, plus red hard failures (too large, key mismatch). — [Meshtastic Apple docs, Messages](https://meshtastic.org/docs/software/apple/user/messages/)
  - **Implication:** Use a receipt ladder for each item: Saved on phone, then Passed to a crewmate's phone, then Reached the crew boss, then Confirmed at camp server. "Relayed" must look different from "confirmed."

### Inferences
- A per-item receipt ladder (like WhatsApp's single tick, double tick, blue ticks; I did not verify current semantics this session) is the strongest trust signal for pay data. Planters can see exactly how far each bag-up has travelled.
- Two tiers of status work best. A quiet global indicator shows the count of unsent items and the age of the plan. A per-item detail screen shows each record's receipt state. Alerts are reserved for actionable, pay-risking states, such as unsent data older than 24 hours or a stale plan at departure.

### Gaps
- I did not fetch NN/g, Material Design (snackbar or offline guidance) or Apple HIG pages, so I have no direct citations from them.
- I did not verify specific UI for Linear, Things, Notion offline, Survey123, or Avenza. Survey123 has an Outbox and Sent box model that is likely relevant but unverified here.

## 3. Conflict resolution UX and avoiding conflicts by design

### Takeaway
The documented default in field GIS is "last edit synced wins" unless an administrator reconciles. That model is dangerous for pay data. The better strategy is to design conflicts out with append-only events, single ownership, and a single writer for the plan. Corrections become new events (voids or adjustments), never edits.

### Cited Findings
- Field Maps: for hosted feature layers, "the last edit synced is kept." For versioned enterprise data, a database administrator resolves conflicts by reconciling and posting. Esri recommends versioned data when several workers edit the same records. — [Esri Field Maps, Sync](https://doc.esri.com/en/arcgis-field-maps/latest/use-maps/sync.html)
  - **Implication:** Never let two people edit the same tally record, or one person's sync will silently overwrite the other's. Route contested corrections to the crew boss as an approval step (the "administrator reconcile" role).
- Figma: last-writer-wins per property; text is atomic at the property level, so concurrent edits to the same text can't merge. — [Figma blog](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)
  - **Implication:** If the crew boss and a foreman could both edit plan fields, LWW would silently drop one of them. Enforce a single writer per plan (or per block) instead.
- CRDTs preserve both conflicting values and leave resolution to the app or user. Conflicts were rare in practice. — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** If a conflict is possible at all (say, two foremen reassigning the same piece), show both values side by side with who and when, and let the crew boss pick. Never auto-pick silently.

### Inferences
- Patterns to design conflicts out:
  - (1) Bag-ups are immutable events. A mistake is fixed by a "void" or "adjust" event that references the original, shown as a strikethrough with the reason, so the history stays auditable.
  - (2) Each event is owned by its creator's device, so there are no concurrent writers.
  - (3) The plan has one publisher and a monotonic version number: higher wins, and older versions are retained.
  - (4) Crew boss approval or "lock day" is an explicit event that freezes the pay basis.
- For non-technical users, explain any residual conflict in human terms ("Jess says 3 bags in piece 4B at 2:10 pm; Sam's phone says piece 4C"), not as data diffs.

### Gaps
- I found no rigorous user study of conflict-resolution UX for non-technical field workers. Search results were mostly vendor blog posts of uncertain quality, which I excluded.
- ACM, ICTD or HCI4D papers on intermittent connectivity (for example CommCare and ODK deployments) were not retrieved.

## 4. Optimistic UI, never blocking, and proving that data isn't lost

### Takeaway
Apply every action locally and immediately, queue it, and never block on the network. Trust comes from showing durable local saves and a visible path to acknowledgement. Sources agree on no blocking modals, no spinners, and plain-language reassurance.

### Cited Findings
- "No spinners": the primary copy is local, so the app responds instantly. — [Ink & Switch](https://www.inkandswitch.com/essay/local-first/)
  - **Implication:** Confirm a bag-up tap with haptic feedback and an updated running total in under 100 ms, whatever the connectivity.
- "Avoid network requests that block content"; don't trap users in full-screen modals during slow or failed requests. Queue tasks to sync when connectivity improves. When users edit offline, show that the change was "saved" and will sync. — [web.dev](https://web.dev/articles/offline-ux-design-guidelines)
  - **Implication:** Login, plan refresh or sync must never gate logging. Logging must work even if the planter's session token expired in the bush.
- Figma reapplies unacknowledged local edits after reconnect and suppresses server echoes that would overwrite them. — [Figma blog](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)
  - **Implication:** Keep a durable "outbox" of unacknowledged events that survives app kill, reboot and app update. Only mark items confirmed after a server or crew-boss acknowledgement by event ID.
- Meshtastic distinguishes retryable failures (timeouts, rate or duty-cycle limits, missing keys) from non-retryable ones (message too large, key mismatch) and offers retry only for the former. — [Meshtastic Apple docs](https://meshtastic.org/docs/software/apple/user/messages/)
  - **Implication:** Retry automatically and silently on transient failures. Surface to the user only failures they can act on, and say what to do.

### Inferences
- Showing data is safe: (a) a "Saved on this phone" receipt; (b) a daily summary card ("Today: 14 bag-ups, 4,200 trees, 14 saved, 9 confirmed by crew boss"); (c) a reconciliation screen after camp sync ("All 14 received by crew boss ✓" or "2 not yet received"); (d) an end-of-day count the planter and crew boss can compare (paper-tally parity).
- Redundant gossip of each planter's events to crewmates' phones (store-and-forward) protects against a lost or broken phone, which is a real data-loss risk in the bush.

### Gaps
- I did not retrieve sources on iOS storage durability (SQLite or Core Data write-ahead logging, file protection classes while the phone is locked), which affects whether writes survive a locked or dead phone.

## 5. Pre-flight and "ready to go offline" patterns

### Takeaway
Offline content expires and must be refreshed deliberately. Google Maps refreshes maps that are close to expiry over Wi-Fi when auto-update is on. web.dev recommends telling users clearly whether the app is ready for offline use and what is available offline. Applied here, this becomes a readiness check the app runs before leaving camp.

### Cited Findings
- Google Maps offline areas expire and "you must update [them] before they expire." With 15 days or fewer left and Wi-Fi connected, the app tries to auto-update (if Auto-update is on). Offline navigation works only if the whole route lies in the downloaded area. — [Google Maps Help](https://support.google.com/maps/answer/6291838?hl=en)
  - **Implication:** Auto-refresh block maps and plans whenever the phone is on camp Wi-Fi. Warn if any assigned block lies outside downloaded map coverage.
- On first load, say whether the app is ready for offline use. Make "save for offline" obvious. Show download size. Clarify what is available offline (an offline library). Explain offline saving during onboarding. — [web.dev](https://web.dev/articles/offline-ux-design-guidelines)
  - **Implication:** Make the night-before ritual explicit, for example "Ready for tomorrow ✓ Plan v4 · Block 12 map (38 MB) · Crew list" or "Not ready: map still downloading 62%."
- Field Maps: offline map areas are downloaded in advance and updated only through sync. Cellular sync is off by default. — [Esri Field Maps](https://doc.esri.com/en/arcgis-field-maps/latest/use-maps/sync.html)
  - **Implication:** Prefetch everything at camp. Assume nothing can be fetched in the block.

### Inferences
- Readiness checklist pattern. The app computes a green or red status from the plan version against the latest the server or crew boss knows about, maps cached for all assigned blocks, unsent tallies from yesterday equal to zero, battery level, and app version. A morning "departure check" screen shows it. The crew boss's view shows each planter's readiness ("7/9 have plan v4"), so stragglers are caught at the truck. This is an inference; no cited product implements exactly this for crews.
- The plan should carry a version number and publication time that planters can read aloud ("v4, 9:42 pm") as a low-tech cross-check.

### Gaps
- I did not retrieve sources on Avenza's or Gaia GPS's map-download UX, or on aviation "electronic flight bag" currency checks, a likely strong analogue for verifying a plan is current before departure.

## 6. Peer-to-peer, mesh and very-low-bandwidth messaging on iOS

### Takeaway
Apple deprecated Multipeer Connectivity in Xcode 27. The path forward is Network framework with opt-in peer-to-peer Wi-Fi, or Wi-Fi Aware with DeviceDiscoveryUI for pairing. None of these run while the app is suspended, so phone-to-phone exchange must happen in the foreground, with both people holding their phones. LoRa (Meshtastic-class) gives about 200 bytes per message, needs byte budgeting, and has a multi-state delivery model.

### Cited Findings
- "Xcode 27 deprecates the entire Multipeer Connectivity framework." Network framework has opt-in Apple peer-to-peer Wi-Fi (`peerToPeerIncluded`) and supports Wi-Fi Aware. Use DeviceDiscoveryUI to pair over Wi-Fi Aware. Peer-to-peer Wi-Fi can reduce network performance, so stop browsing as soon as a peer is chosen. Wi-Fi Aware with QUIC is unsupported before iOS 27. Persistent peer IDs carry tracking/privacy implications; consider rotating them. — [Apple TN3213](https://developer.apple.com/documentation/technotes/tn3213-moving-from-multipeer-connectivity-to-network-framework.md)
  - **Implication:** Build plan or tally handoff on Network framework and Wi-Fi Aware, not Multipeer. Design an explicit, short "tap to share with crewmate" session, not always-on discovery.
- Quinn (Apple DTS): "Multipeer Connectivity was never meant to be used in the background." Other networking APIs work in the background "but they don't work when the app is *suspended*." There's no general-purpose way to resume an app on network activity. Local push connectivity is available only in managed deployments. — [Apple Developer Forums thread 836124](https://developer.apple.com/forums/thread/836124)
  - **Implication:** Don't promise automatic background mesh relay between pockets. Use a deliberate foreground ritual, such as "hold phones together at the cache," where a QR or tap starts the exchange, and show "Exchanged with Sam: plan v5 received, 6 tallies shared."
- Meshtastic LoRa messages are limited to 200 bytes, with a byte counter in the toolbar. "Message is too large to send" is non-retryable. Duty-cycle and rate limits produce "retry after waiting." Encrypted direct messages need key exchange first. — [Meshtastic Apple docs](https://meshtastic.org/docs/software/apple/user/messages/)
  - **Implication:** Over LoRa, send compact coded messages (for example "PLAN v5 avail: block 12 piece C closed") as a signal that a change exists, with the full plan fetched later by peer or Wi-Fi. Show "queued: radio busy" honestly, and pre-share keys at camp.
- Garmin Messenger sends over the internet when available and over satellite otherwise (with an active inReach plan); received messages may incur charges if delivery is attempted over both. — [Garmin Messenger App manual](https://www8.garmin.com/manuals/webhelp/GUID-F31CF821-79A9-46E5-A45B-8765F918488F/EN-US/GUID-BC0B9CB6-ED4B-4F23-93E8-4EAF4724F5E9.html)
  - **Implication:** Choose the transport automatically (camp Wi-Fi, then peer, then LoRa) and deduplicate by message ID, so multi-path delivery never double-counts a tally.

### Inferences
- With a few bytes per message, LoRa suits invalidation signals and summaries ("plan v5 exists, hash abc"; "planter 7: 9 bags today") better than full sync. The UI should show "You've been told plan v5 exists but don't have it yet. Find a crewmate or the crew boss to get it." Never show stale v4 as if current once the planter knows v5 exists.
- Signed plan versions (crew boss key) let planters trust a plan relayed through any peer.

### Gaps
- I did not verify goTenna, Bridgefy, or iPhone "Messages via satellite" UX details (delivery states, character limits) this session.
- I did not check Core Bluetooth background modes (state restoration, background advertising limits) with Apple docs. These matter if BLE beacons or LoRa radio tags connect to the phone in the background.
- Meshtastic user-feedback sources (Reddit, GitHub issues) on confusing delivery states were not reviewed.

## 7. iOS background execution limits relevant to sync

### Takeaway
iOS offers no general way to run code continuously, at a set time, or at a guaranteed interval in the background. BGAppRefresh is opportunistic and BGProcessing typically runs overnight. A user force-quit blocks background launch until the app is opened again. Design so that sync happens in the foreground at known moments (arriving at camp, getting in the truck), with background tasks as a bonus.

### Cited Findings
- Quinn: for running code continuously, at a specific time, periodically at a guaranteed interval, or resuming on network or IPC, "the short answer to all of these is **You can't.**" — [Apple Developer Forums, iOS Background Execution Limits](https://developer.apple.com/forums/thread/685525)
  - **Implication:** Don't rely on the plan arriving silently overnight. Make "open the app at camp" part of the routine and verify readiness explicitly.
- BGAppRefreshTaskRequest grants a small amount of time chosen heuristically: if you expect "every 15 minutes, you'll be disappointed," and some scenarios get none. BGProcessingTaskRequest gives extended time "typically delivered overnight when the user is asleep." BGContinuedProcessingTask continues user-visible work after leaving the app. URLSession background sessions handle large uploads and downloads, subject to a resume rate limiter. — [Apple Developer Forums 685525](https://developer.apple.com/forums/thread/685525)
  - **Implication:** Use BGProcessing (charging, on camp Wi-Fi overnight) and background URLSession for map downloads as best-effort extras. Start a BGContinuedProcessingTask when the planter taps "Sync now," so sync finishes if they pocket the phone.
- Force-quit (swipe up) terminates the app and sets a flag that prevents background launch until the user next opens it manually; "there's no documented way for your app to override the user's choice." — [Apple Developer Forums 685525](https://developer.apple.com/forums/thread/685525)
  - **Implication:** Teach crews not to swipe the app away (many people do it out of habit to save battery). The readiness check must work even if the app was force-quit.
- Forum reports describe BGAppRefreshTask staying pending for 6–12 hours overnight. — [Apple Developer Forums thread 862563](https://developer.apple.com/forums/thread/862563) (title only; not fetched, anecdotal)
  - **Implication:** Expect background refresh after the plan is published to be unreliable within an evening's time window.
- Field Maps auto-syncs only while the app is on screen and connected. — [Esri Field Maps](https://doc.esri.com/en/arcgis-field-maps/latest/use-maps/sync.html)
  - **Implication:** A mature field app takes the same approach: foreground sync is the reliable path.

### Inferences
- Design around the limits:
  - (1) A foreground "camp check-in" moment triggers a full two-way sync.
  - (2) Silent push from the server when the crew boss publishes (best effort, needs internet).
  - (3) A local notification at a set evening time ("Open to get tomorrow's plan") as a reliable prompt, since local notifications don't need background execution.
  - (4) The crew boss dashboard shows who hasn't fetched the plan, so a human can follow up.
- Background location modes exist but must be used only for their stated purpose (App Review Guideline 2.5.4, cited in Quinn's post). Using location as a keep-alive for sync would risk rejection.

### Gaps
- I did not fetch Apple's documentation on Core Bluetooth background modes, background location (`allowsBackgroundLocationUpdates`, Live Activities) or BGContinuedProcessingTask specifics such as iOS version availability and UI requirements.
- I did not review the WWDC 2020 session 10063, "Background execution demystified," directly.
