# Lone-worker safety, off-grid comms and fleet dashboards: product patterns for a field crew app

Research note, December 2026. **How the evidence was gathered:** the shared web-fetch budget ran out early in this session, after one search per topic. Only the sources marked **[verified]** were opened and read: Blackline G7 support, Apple Check In, WorkSafeBC G4.21 (2008 text), Garmin SOS manual page, Ok Alone's WorkSafeBC article, and the Chong et al. 2023 MDPI study. Everything else in the Gaps sections comes from prior knowledge. Each such item comes with a candidate URL that turned up in search, but those pages were not read. The writer should treat those items as leads to check, not as facts.

## 1. Check-in timers, missed check-in escalation, "I'm OK", SOS confirmation and false-alarm cancel

### Takeaway
The products share one design: an alert escalates in steps, and each step can be cancelled. First the worker gets a private prompt, then a short countdown, then an alert to the contact or monitor, and finally an automatic hand-off to responders. Cancelling an SOS is a deliberate act that is confirmed later, not a silent undo. Apple Check In and Blackline are the clearest examples. *Implication for a field crew app: build alerts as worker prompt, then grace period, then crew boss, then escalation. Most false alarms should be resolved at the worker's own wrist or pocket before anyone else sees them.*

### Cited findings
- **Apple Check In (iOS 17+) has two modes.** "After a timer" shows the contact the start and end time. "When I arrive" uses a destination, an arrival radius (Small/Medium/Large) and a travel mode. *Implication: offer both a "check in by 3 pm" timer and an "arrive at the cache or landing" trigger.* — [Apple Personal Safety Guide](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **Check In nudges the user before it tells anyone.** When the timer ends, the user is asked to end the Check In or add time. If the phone isn't moving toward the destination, the user gets a prompt with **15 minutes to respond** before the contact is notified. *Implication: about 15 minutes is a recognized consumer grace period between "you missed it" and "your boss is told".* — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **Snooze steps are fixed.** "Add More Time" offers 15, 30 or 60 minutes, and the contact sees the new end time. *Implication: give planters one-tap extensions, and show the boss the new deadline instead of a new alert.* — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **Check In lets the user choose how much is shared.** "Limited" shares current location, battery and network signal. "Full" adds the route travelled, the last iPhone unlock location and the last Apple Watch removal. Nothing is shared unless the user fails to respond. The Lock Screen shows only a prompt, and details appear after unlock. *Implication: share data only after a missed check-in. Battery and signal are the most useful extras for a boss judging a silent planter.* — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **A lost phone counts as no response.** If the phone is lost during a Check In, the contact is notified as if the user didn't respond. *Implication: silence is treated as a reason to check, not as a sign of danger. Label it "no response", not "emergency".* — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **Blackline G7 escalates in steps.** An unacknowledged **low-urgency** no-motion notification on the device becomes **high-urgency**. If that is also unacknowledged, designated responders are alerted. Any movement or vibration resets the no-motion timer. *Implication: a quiet buzz for the planter, then a loud alarm, then the boss, so most cases stop at step one.* — [Blackline G7 Fall detection and No-motion explained](https://help.blacklinesafety.com/en/g7/product-documentation/g7-support-articles/fall-detection-and-no-motion---explained/fall-detection-and-no-motion---explained) [verified]
- **Blackline sorts notifications by urgency.** Its help centre has separate pages for "low-urgency", "high-urgency", "operational" and (on G8) "pending" notifications, each with its own acknowledgement flow. *Implication: keep "battery low / out of range" separate from "person may need help" so routine problems don't wear down attention.* — [Blackline low-urgency types](https://help.blacklinesafety.com/en/g7/product-documentation/g7-technical-user-manual/low-urgency-notifications/low-urgency-notification-types); [G8 pending notifications](https://help.blacklinesafety.com/en/g8/product-documentation/g8-technical-user-manual/notifications/urgent-notifications/pending-notifications) [page titles only, not read]
- **Garmin inReach SOS (MARQ Gen 3 manual):** the user holds a button for **5 seconds**. The device vibrates and sounds an alarm, then runs an **SOS countdown** that can be cancelled by holding any button. *Implication: a long press plus a countdown is the standard guard against pocket triggers.* — [Garmin MARQ Commander SOS](https://www8.garmin.com/manuals/webhelp/GUID-255E078A-BE83-4521-9706-8297EBB68C32/EN-US/GUID-AB656EDA-F0D4-41D0-BCD3-322489D1EF05.html) [verified]
- **Ending a Garmin SOS is a reported action that gets confirmed.** The user opens the SOS thread, selects End Emergency and **picks a reason**. Off-LTE, the device has to reach a satellite to send the cancellation, then waits for a **confirmation message from Garmin Response** before returning to normal. *Implication: a false-alarm cancel should go to the boss with a reason ("bumped it", "OK now") and show "cancel pending" until it is delivered.* — [Garmin](https://www8.garmin.com/manuals/webhelp/GUID-255E078A-BE83-4521-9706-8297EBB68C32/EN-US/GUID-AB656EDA-F0D4-41D0-BCD3-322489D1EF05.html) [verified]
- **During a Garmin SOS the user can reply** with a default message, custom text, or voice (LTE only). Garmin warns that a satellite connection can take **30+ seconds**, and the user should have a clear view of the sky and stop moving. *Implication: tell planters plainly that sending takes time ("hold still, open sky"), and offer preset replies during an incident.* — [Garmin](https://www8.garmin.com/manuals/webhelp/GUID-255E078A-BE83-4521-9706-8297EBB68C32/EN-US/GUID-AB656EDA-F0D4-41D0-BCD3-322489D1EF05.html) [verified]
- **Regulators expect an "OK signal" loop.** WorkSafeBC G4.21 says any electronic system should let the worker send an OK signal at set intervals, and should trigger contact or an emergency response if the signal is missed or help is requested. Externally monitored panic alarms should try to contact the worker before sending help. *Implication: "I'm OK" is the regulated core feature, and trying to reach the worker first is the expected false-alarm filter.* — [WorkSafeBC G4.21 (2008, via BCPSEA)](https://bcpsea.bc.ca/wp-content/uploads/documents/Publications-HealthSafetyWellDocs/ohs2008-05-revguideline.pdf) [verified]

### Inferences
- Across Apple, Blackline and Garmin, the alert passes through roughly four stages: a private nudge, a grace period, a person in the loop, then professional responders. Only the last step reaches outsiders. For tree planting, the crew boss is the "person in the loop", and the professional responder layer (Garmin Response/GEOS, a monitoring centre) is optional.
- Every product treats cancelling as something that is logged and confirmed. Nothing is cancelled silently. This builds trust in both directions: the boss knows why it was cancelled, and the planter knows the cancel actually arrived.

### Gaps (unverified prior knowledge; fetch budget exhausted)
- **SafetyLine** reportedly has configurable check-in timers, a pre-due reminder push, and missed check-in escalation to monitors in a set order. These pages turned up but weren't read: [check-in timers](https://safetylineloneworker.com/benefits/check-in-timers), [push notifications](https://safetyline.zendesk.com/hc/en-us/articles/43755156257172-How-Check-In-Push-Notifications-Work).
- **Ok Alone** reportedly has timed check-ins, missed check-in alerts to a monitor group, man-down/inactivity, and satellite-device integration. Not verified.
- **Zoleo** reportedly has a one-tap "Check-In" message with GPS, a separate SOS, and the [Check In Messages Overview](https://support.zoleo.com/hc/en-us/articles/42175101308692-Check-In-Messages-Overview) plus [How SOS works](https://zoleo.com/de-de/how-zoleo-sos-works) pages. Zoleo SOS cancel and confirmation behaviour was not verified.
- **Life360** reportedly has an SOS/Help Alert with a countdown, Crash Detection, and "Bubbles" (coarse-location privacy mode). Exact timings were not verified.
- **iPhone Emergency SOS:** not verified this session. Prior knowledge: side button plus volume hold starts a countdown; Crash Detection and Apple Watch Fall Detection have countdowns, and Watch auto-calls after about 1 minute of immobility following a fall. Exact timings in Apple docs need checking.
- **Apple Emergency SOS via satellite:** not verified. Prior knowledge: available in Canada since late 2022; uses a triage questionnaire and compressed messages.

## 2. Inactivity and no-motion thresholds, pre-alert grace, man-down design

### Takeaway
Vendors make no-motion time and sensitivity configurable instead of publishing one standard number. Blackline uses tunable percentages for fall impact and movement, and recommends higher settings for physical work. Apple uses a 15-minute response window. *Implication: active planters need different thresholds from people resting at the cache. Let the crew boss pick per-crew profiles ("planting", "lunch", "travel"), not a single global timer.*

### Cited findings
- **Blackline settings.** No-motion is set in Blackline Live under Configurations > Functional Settings. Sensitivity is set through a **fall impact %** (raise for physical work, lower for desk work) and a **no-motion movement %** (raise for active work, lower for sedentary work). The help page gives no default number of minutes. *Implication: thresholds are a per-job profile setting, not hard-coded.* — [Blackline](https://help.blacklinesafety.com/en/g7/product-documentation/g7-support-articles/fall-detection-and-no-motion---explained/fall-detection-and-no-motion---explained) [verified]
- **Blackline fall detection** uses an accelerometer and gyroscope. It combines movement in different directions and does **not** alarm on a vertical-only or horizontal-only impact, which reduces false alarms from drops and bumps. *Implication: man-down from a phone or LoRa tag needs to fuse several signals (impact plus no motion afterwards), not trigger on a single spike.* — [Blackline](https://help.blacklinesafety.com/en/g7/product-documentation/g7-support-articles/fall-detection-and-no-motion---explained/fall-detection-and-no-motion---explained) [verified]
- **Movement resets the no-motion timer.** *Implication: a tag can do the inactivity logic itself and send only a few bytes, "inactive > N min", instead of streaming motion data. That fits LoRa and is less surveillance-like.* — [Blackline](https://help.blacklinesafety.com/en/g7/product-documentation/g7-support-articles/fall-detection-and-no-motion---explained/fall-detection-and-no-motion---explained) [verified]
- **Apple's grace period:** a 15-minute window before the contact is notified when progress stalls. — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **G4.21 has no fixed interval.** It doesn't set check-in intervals by risk level. Intervals must reflect the risk ("high risk activities require shorter time intervals"), must be developed **with the worker and the joint committee/H&S rep**, and must include an **end-of-shift check**. *Implication: make the interval configurable and record that the crew agreed to it. An end-of-day "everyone's back at the truck" roll call is legally required, so make it a first-class feature.* — [WorkSafeBC G4.21](https://bcpsea.bc.ca/wp-content/uploads/documents/Publications-HealthSafetyWellDocs/ohs2008-05-revguideline.pdf) [verified]

### Inferences
- Planters bend and move constantly while planting, so true no-motion is rare during work. Stillness of more than about 5–15 minutes during work hours is a meaningful signal. At lunch or on the bus it is normal, so a "break" state, set manually or by schedule, is the main tool against false alarms.

### Gaps
- No vendor-published default no-motion minutes were confirmed. Prior knowledge suggests commercial lone-worker devices commonly ship around **5 minutes** of no-motion with roughly a **30-second to 1-minute pre-alert** the worker can cancel, but this is not verified.
- No independent false-alarm rates for man-down devices were found.

## 3. Messaging over very low bandwidth (presets, receipts, character limits, delay perception)

### Takeaway
Satellite and mesh products rely on preset or canned messages, show clear send and delivery states, and coach users that sending takes time. *Implication: for LoRa with only a few bytes per message, every message should be an enumerated code (OK, need water, need trees, hurt, at cache, done for day) plus a time stamp, shown in the UI with a send state.*

### Cited findings
- **Garmin presets.** Garmin manuals across devices document "Sending a Preset or Check-In Message", and the Garmin Explore web portal has a "Preset and Check-In Messages" page where presets are written ahead of time on the web and sent from the device. *Implication: the boss sets up the crew's canned list on Wi-Fi in camp, and planters only pick from it in the field.* — [Garmin GPSMAP preset/check-in](https://www8.garmin.com/manuals/webhelp/gpsmap1002-1202/EN-US/GUID-CB34EE5E-68DE-4616-A9ED-C07D89883571.html); [Explore preset & check-in messages](https://www8.garmin.com/manuals/webhelp/explorewebsitepro/EN-US/GUID-CE48DCB1-8339-46BD-8872-751CE5ACA7FA_3.html) [page titles only, not read]
- **Satellite timing.** Garmin warns that satellite connection takes 30+ seconds and needs open sky. — [Garmin](https://www8.garmin.com/manuals/webhelp/GUID-255E078A-BE83-4521-9706-8297EBB68C32/EN-US/GUID-AB656EDA-F0D4-41D0-BCD3-322489D1EF05.html) [verified]
- **Meshtastic modules.** Meshtastic documents a **Canned Message module** (preset messages chosen with buttons or a rotary encoder), a **Store & Forward module** (a router node keeps messages for nodes that were offline), and a **Detection Sensor module** (sends a message when a GPIO pin changes state). *Implication: these map directly onto the planned tag (preset codes, a boss phone or base that fills in history for nodes that missed messages, and a hardware event that fires a message).* — [Canned Message](https://meshtastic.org/docs/configuration/module/canned-message/); [Store & Forward](https://meshtastic.org/docs/configuration/module/store-and-forward-module/); [Detection Sensor](https://meshtastic.org/docs/configuration/module/detection-sensor/) [titles only, not read]
- **G4.21 on remote work** lists satellite handheld alert and tracking devices (with GPS coordinates), satellite phones, radio transmitters and **crew contact arrangements**. It says devices should be **tested for reliability in the area of use**. *Implication: a "test signal" or "range check" at the start of a block is consistent with what the regulator expects.* — [G4.21](https://bcpsea.bc.ca/wp-content/uploads/documents/Publications-HealthSafetyWellDocs/ohs2008-05-revguideline.pdf) [verified]

### Gaps
- **Unverified prior knowledge:**
  - inReach messages are capped at 160 characters.
  - The Garmin Messenger app shows sending, sent and delivered states.
  - Meshtastic text payloads are roughly 200–230 bytes.
  - Zoleo offers longer messages and switches automatically between cell, Wi-Fi and satellite.
- No user research on how people perceive delayed delivery was found. App Store reviews were not reached.

## 4. Fleet and asset tracking dashboards (exceptions, "last seen", battery and health, map vs list)

### Takeaway
Fleet tools put **freshness** ("last ping" or "last seen") and **device health** next to location, and offer separate health reports so a dead or silent tracker isn't mistaken for a stationary asset. *Implication: every planter row should show the age of the last fix and the tag battery. "No data for 40 min, battery 12%" is a different problem from "inactive 40 min".*

### Cited findings
- **Samsara** publishes a KB section called "Asset Status and Tracking", a "Request a Device Check-in with Find My Asset" feature (asks a tracker to report now), and Device Health Reports aimed at reducing downtime. *Implication: an on-demand "ping this tag" button on the boss's phone is an established pattern.* — [Samsara Asset Status and Tracking](https://kb.samsara.com/hc/en-us/sections/4421734867725-Asset-Status-and-Tracking); [Find My Asset check-in](https://kb.samsara.com/hc/en-us/articles/15899934208781-Request-a-Device-Check-in-with-Find-My-Asset); [Device health reports blog](https://www.samsara.com/blog/minimize-downtime-with-samsara-device-health-reports/) [titles only, not read]
- **Geotab** has a 2026 blog and checklist on lone-worker safety for utility fleets "beyond cellular reach". This shows fleet vendors moving into lone-worker safety for areas without coverage. — [Geotab blog](https://www.geotab.com/blog/lone-worker-safety-utility-fleets/); [Geotab checklist PDF](https://www.geotab.com/CMS-GeneralFiles-production/NA/Blog/2026/Lone-Worker-Safety-checklist-MPROD-2634-EN-NA-081726-brochure.pdf) [titles only, not read]
- **Apple Check In** shares battery and network signal by default ("Limited"). *Implication: battery and signal belong in the minimum status record.* — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]

### Inferences
- Recommended layout: an exception list at the top (needs attention, sorted by severity, then by staleness), then everyone else grouped as "OK, recently heard" and "Not heard, last seen X min ago". The map stays secondary. The planter states would be:
  - Heard and moving
  - Heard and inactive
  - Not heard (stale)
  - Check-in overdue
  - SOS

### Gaps
- Verizon Connect, Teltonika and Tile/AirTag "last seen" UI details were not researched (budget). Prior knowledge only: Find My shows "Seen X min ago" with a time stamp. Teltonika devices report battery and GSM signal in AVL records.

## 5. Worker-tracking privacy UX and acceptance research

### Takeaway
The one acceptance study read here found that **perceived usefulness** strongly and consistently predicted construction workers' intention to adopt location-tracking wearables. **Privacy concern had mostly non-significant direct effects.** Apple's design shows the privacy pattern: share data only on a missed check-in, and let the user choose how much. *Implication: lead with "this gets you found if you're hurt", share location only when it's needed, and show planters exactly what the boss sees.*

### Cited findings
- **Chong, Xu, Lun & Chi (2023), *Buildings* 13(11):2747.**
  - **Sample:** 84 construction workers rating six wearable types (tags, smart hard hats, vests, insoles, glasses, wristbands) for location tracking. 76.2% had no prior wearable experience.
  - **Usefulness:** perceived usefulness was significant for all six (β 0.474–0.806, p<.001).
  - **Privacy:** privacy security paths were mostly non-significant, and its role in the fsQCA results varied by device.

  *Implication: show the safety benefit and don't over-engineer for privacy alone. But the sample is small, so don't assume privacy doesn't matter.* — [MDPI Buildings](https://www2.mdpi.com/2075-5309/13/11/2747) [verified]
- **Apple Check In limits sharing.** Data is shared only when the user doesn't respond, the user picks Limited or Full, and the Lock Screen shows only a prompt. *Implication: "location shared with your boss only if you miss a check-in or press SOS" is a credible model that consumers already know.* — [Apple](https://support.apple.com/guide/personal-safety/ips56b5bc469/web) [verified]
- **G4.21 requires worker involvement.** Intervals must be developed with the worker and the joint committee/H&S rep, and the employer must make sure the device is worn consistently. *Implication: setting thresholds together is a legal requirement and also a good way to win acceptance.* — [G4.21](https://bcpsea.bc.ca/wp-content/uploads/documents/Publications-HealthSafetyWellDocs/ohs2008-05-revguideline.pdf) [verified]

### Gaps
- Other acceptance papers turned up but were not read: [Construction Innovation 2020](https://doi.org/10.1108/CI-04-2020-0056), [PMC7864037](https://pmc.ncbi.nlm.nih.gov/articles/PMC7864037), and a [CDC stacks dataset](https://stacks.cdc.gov/view/cdc/230300/cdc_230300_DS1.pdf).
- No research specific to gig work was found.
- Vendor on/off-shift privacy modes were not verified: Blackline, SafetyLine and Ok Alone shift-based monitoring, and Life360 Bubbles.

## 6. WorkSafeBC and Ontario working-alone guidance updates since 2008

### Takeaway
The G4.21 text read here is the 2008 version: issued 1 February 2008, preliminary revision 9 April 2008. **No later substantive revision of the check-in guidance was confirmed** in this session. Ontario has no specific working-alone regulation found here. *Implication: design to the principles G4.21 sets out (intervals based on risk and agreed with workers, an OK signal, an end-of-shift check, a plan for when contact fails, devices tested in the area), not to a mandated number.*

### Cited findings
- **G4.21 content.** Issued Feb 1, 2008, preliminary revision Apr 9, 2008. It requires:
  - a designated person to check at set intervals and **record the results**;
  - an end-of-shift check;
  - a procedure for when the worker can't be contacted, including rescue;
  - for crew contact: a set meeting place and time, expected routes, a no-contact procedure and a missing-worker search plan.

  *Implication: the boss app should keep a check-in log and have a "missing planter" workflow (last known position, expected block or route).* — [G4.21 via BCPSEA](https://bcpsea.bc.ca/wp-content/uploads/documents/Publications-HealthSafetyWellDocs/ohs2008-05-revguideline.pdf) [verified]
- **Current guideline index.** The WorkSafeBC Part 4 guidelines index still lists G4.20.1, G4.20.2 and G4.21 "Procedures for checking the well-being of workers". The revision date wasn't extracted because the page was truncated. — [WorkSafeBC OHS Guidelines Part 4](https://www.worksafebc.com/en/law-policy/occupational-health-safety/searchable-ohs-regulation/ohs-guidelines/guidelines-part-04) [partially read]
- **What changed in 2008.** Ok Alone's summary says the change extended sections 4.21–4.23 from "risk of disabling injury" to cover injury **or ill health**. Ok Alone says the guidelines were not updated to match. — [Ok Alone](https://www.okaloneworker.com/legislation/ca/worksafebc-update-to-work-alone-regulations/) [verified; vendor source]
- **BC public service implementation.** The BC government's own "Working alone risk assessment and check-in" page shows how BC puts this into practice. — [gov.bc.ca](https://www2.gov.bc.ca/gov/content/careers-myhr/all-employees/health-safety-and-sick-leave-resources/workplace/planning/working-alone-risk-assessment) [title only]

### Gaps
- **2025–2026 WorkSafeBC guideline updates** were not checked. There is a filtered "Guideline Update" list for 2026 at [WorkSafeBC updates & decisions](https://www.worksafebc.com/en/law-policy/occupational-health-safety/searchable-ohs-regulation/updates-decisions?year=2026&tag=Guideline+Update) that wasn't read, so a 2026 G4.21 revision can't be ruled out. Check this before relying on "no change".
- **Ontario** wasn't checked. Prior knowledge: Ontario has no dedicated working-alone regulation, and relies on the OHSA general duty clause (s.25(2)(h)) plus IHSA guidance; see the [IHSA sample check-in procedure](https://www.ihsa.ca/pdfs/road-safety-solutions/building-your-road-safety-program/step-2/sample-check-in-procedure.pdf), not read. Alberta (OHS Code Part 28) and Saskatchewan have more explicit working-alone rules. Not verified.
