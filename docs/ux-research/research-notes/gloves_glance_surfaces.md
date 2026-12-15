# Gloves, wet screens, encumbrance, and iOS/watchOS glanceable surfaces for a tree-planting crew app

> Research status note: the shared WebFetch budget ran out after about 6 successful fetches, so many pages could not be read. Only items read in full or confirmed from primary pages are listed under "Cited Findings". Items from prior knowledge that were NOT checked this session go under "Gaps", marked UNVERIFIED, with the best candidate source URL from search results so the writer can check them or leave them out. Do not present UNVERIFIED items as confirmed.

## 1. Glove touchscreen research (accuracy, target sizes, HMI guidance)

### Takeaway
None of the glove studies could be fetched, so there is no verified glove error rate or millimetre target size in these notes. The relevant literature exists (military touch-zone sizing, industrial HMI guidance, fighter-cockpit button sizing). A design rule of very large targets plus non-touch fallbacks is safe without exact numbers.

### Cited Findings
- Search found these candidate primary sources on gloved or large-target touch sizing; none were read. "Touch Zone Sizing for Mobile Devices in Military Applications" (Springer, HCII 2016) — [Springer](https://link.springer.com/chapter/10.1007/978-3-319-40406-6_7). "Optimal Touchscreen Button Size and Button Spacing for Next Generation Fighter Aircrafts" — [ResearchGate](https://www.researchgate.net/publication/361339263_Optimal_Touchscreen_Button_Size_and_Button_Spacing_for_Next_Generation_Fighter_Aircrafts). An industrial HMI vendor guide on button size for gloved users — [CDTech](https://www.cdtech-display.com/knowledges/how-to-optimize-ui-button-size-for-gloved-users-in-industrial-hmis/). A note on why HMI glove response varies — [China Special Metal](https://www.chinaspecialmetal.com/news/manufacturing/automation/HMI-Touch-Panels-with-Gloves--Why-Response-Still-Varies.html).
  - Implication for a field crew app: these are the documents to read to justify a specific mm target. Until then, treat target size as a design assumption, not a cited fact.

### Inferences
- Apple's baseline minimum target is 44x44 pt (about 7 mm on iPhone; UNVERIFIED this session). It is designed for bare fingertips. A gloved fingertip covers a much larger, blunter area, so the primary "bag-up" target should take up a large share of the screen width (a full-width bottom button) rather than meeting the minimum.
- Regular leather or canvas planting gloves are not conductive. No touch target size works if the glove does not register on a capacitive screen. The app's core action therefore also needs a non-touch path (Action Button, Back Tap, Siri, watch), not only bigger buttons.

### Gaps
- UNVERIFIED (prior knowledge): industrial HMI guidance commonly cites about 15–20 mm minimum targets for gloved use, with about 2–5 mm spacing. Confirm in the CDTech page or the military touch-zone chapter above before citing.
- No verified error-rate numbers for capacitive-compatible gloves vs regular work gloves. Fetch failed.
- No verified data on wet-screen false touches on iPhone. UNVERIFIED: iPhone has no user-facing "water lock" for touch (Apple Watch has Water Lock). iOS has no documented API to detect water on the screen. Water droplets and running water are widely reported to cause phantom touches or unresponsive touches on capacitive screens.

## 2. Encumbrance studies (Ng, Brewster et al.)

### Takeaway
Carrying objects while walking measurably lowers tap accuracy and speed, and the dominant hand suffers more. A 2025 replication found encumbered taps were about 20–45% slower and workload was 3–6 times higher. Accuracy drops only a little (100% to 98.1%) when targets are reasonably sized.

### Cited Findings
- Ng et al. (INTERACT 2013, "The Impact of Encumbrance on Mobile Interactions"):
  - Encumbrance and walking reduced target accuracy.
  - The dominant hand was affected more, with significantly higher targeting error and more hand instability.
  - Holding a box under the non-dominant arm gave *more* accurate and faster input than holding nothing. This was the one exception.
  - [Scipedia abstract](https://www.scipedia.com/public/Ng_et_al_2013a); [IFIP DL](https://dl.ifip.org/hal-01504931v1)
  - Implication: a planter carrying a shovel in the dominant hand will tap worst with that hand. Design for a one-handed tap with the non-dominant hand, or for no tap at all.
- Ng PhD thesis (Glasgow, 2016):
  - Observation found people most often carried bags and boxes.
  - "The studies all showed a reduction in targeting performance when users were walking and encumbered."
  - A later chapter defined an enlarged target size from earlier results to raise tapping accuracy. The exact value is in the full PDF and was not read.
  - [Glasgow theses](https://theses.gla.ac.uk/7185/); [PDF](https://theses.gla.ac.uk/7185/1/2016ngphd.pdf)
  - Implication: enlarging targets is the documented mitigation. Heavy planting bags on the hips make the crew a "walking and encumbered" population.
- 2025 encumbrance study of gaze vs touch on handhelds ([arXiv 2512.16472](https://arxiv.org/html/2512.16472)):
  - Selection time, one-handed thumb: 0.83 s unencumbered vs 1.00 s encumbered.
  - Selection time, two-handed index finger: 0.72 s vs 1.05 s. Both differences were significant.
  - One-handed thumb completion: 100% unencumbered vs 98.1% encumbered (significant).
  - Bayesian analysis gave a probability of more errors when encumbered of 88.99% for thumb (BF 4.43) and 98.6% for index (BF 40.63).
  - NASA-TLX workload: thumb 5.87 to 16.4, index 3.54 to 21.4.
  - The paper summarises Ng et al. as finding that tapping and dragging both perform poorly while encumbered and on the move.
  - Implication: avoid drag, swipe and precise gestures. One large tap, or a physical button, keeps the workload rise small.

### Inferences
- The workload increase (3–6x) is larger than the accuracy drop. For paid-per-tree workers the main cost is attention and time, so cutting the number of interactions matters more than polishing accuracy.

### Gaps
- Exact Ng 2013/2014 accuracy percentages per condition (for example box vs bag, walking vs standing) were not retrieved. The Springer PDF fetch was blocked by the fetch budget: [Springer PDF](https://rd.springer.com/content/pdf/10.1007/978-3-642-40477-1_6.pdf).

## 3. Physical inputs on iPhone (Action Button, Camera Control, volume buttons, Back Tap, Siri offline)

### Takeaway
App Intents is the common layer. One intent ("Log bag-up") can be exposed to the Action Button, Siri, Shortcuts, Back Tap (through a shortcut), Control Center and Lock Screen controls, and interactive widgets. Volume buttons are not a sanctioned app input.

### Cited Findings
- Apple Support documents the Action button, side button and other controls, and the user's ability to customise them — [Apple Support 105103](https://support.apple.com/en-us/105103); [Apple iPhone User Guide: Action button](https://support.apple.com/guide/iphone/use-and-customize-the-action-button-iphe89d61d66/ios).
- LockedCameraCapture lets a third-party camera experience launch from the Lock Screen (the Camera Control / Lock Screen path, iOS 18) — [Apple Developer: Creating a camera experience for the Lock Screen](https://developer.apple.com/documentation/LockedCameraCapture/Creating-a-camera-experience-for-the-Lock-Screen).
  - Implication: Camera Control is meant for camera apps. It is not a general "log event" button unless the app is a camera capture extension.
- A `LiveActivityIntent` can start a Live Activity while the app is in the background, for example from a Control Center control. Apple gives this as its own example — [Apple ActivityKit docs](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: a "Start shift" control or Action Button press can start the all-day Live Activity without opening the app.

### Inferences
- The best "zero-look" logger is: Action Button → App Intent "Log bag-up (prefilled count)" → haptic confirmation → Live Activity tally updates. This works only on models that have the Action Button, so a widget or control fallback is needed.

### Gaps
- UNVERIFIED (prior knowledge; check against Apple Support 105103):
  - The Action Button arrived on iPhone 15 Pro / Pro Max (2023) and is on all iPhone 16 and 17 models and later, including 16e.
  - From iOS 18 it can run a Control (any app's ControlWidget) or a Shortcut, and so any App Intent.
  - It works from the Lock Screen. Intents that need the app's protected data may ask the user to unlock, depending on the intent's authentication policy (`IntentAuthenticationPolicy`).
- UNVERIFIED: Camera Control arrived on iPhone 16 (2024; not on 16e). Third-party use is limited to camera apps via the AVCapture / LockedCameraCapture APIs.
- UNVERIFIED: hijacking the volume buttons for non-volume actions has historically been rejected in App Review. iOS 17.2+ offers `AVCaptureEventInteraction`, which allows volume and Camera Control presses only for camera capture. Confirm the exact App Review Guideline number. "2.5.9" (altering standard switches/buttons) is from memory.
- UNVERIFIED: Back Tap (Settings > Accessibility > Touch > Back Tap, iOS 14+, iPhone 8 or later) can run any Shortcut, so it can run an app's App Intent. It is user-configured only. It may be unreliable through thick rugged cases or a glove.
- UNVERIFIED: since iOS 15, on-device Siri (A12+) handles some requests offline, including launching apps and timers. Whether third-party App Intents phrases run fully offline in iOS 26 was not confirmed. iOS 27 did not ship until after the knowledge window, so treat claims about it as unknown.

## 4. Lock Screen, Control Center, Live Activities, StandBy

### Takeaway
Live Activities are the strongest glance surface for "today's tally". They can be updated locally from the app with no push or network. They have a hard 8-hour active limit, 12 hours on the Lock Screen, and a 4 KB payload cap, so a 10-hour planting day needs a restart or handoff mid-day.

### Cited Findings
- A Live Activity can be active for up to **8 hours**. After that the system ends it and removes it from the Dynamic Island. It can stay on the Lock Screen for **up to 4 more hours**, so **12 hours maximum** on the Lock Screen — [Apple ActivityKit docs](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: a 10-hour day goes past the limit. Plan to end and start a fresh activity (for example at lunch, from a LiveActivityIntent on the next bag-up) or accept a stale final state.
- Static plus dynamic data, including each update and push payload, **can't exceed 4 KB combined** — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: send only a tally, last bag-up time, cache distance and bearing, and one alert string. No lists.
- A Live Activity **cannot access the network or receive location updates** itself. It is updated by the app through ActivityKit (including from the background, for example with BackgroundTasks) or through ActivityKit push — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: offline updates are possible if the app process is running, for example kept alive by background location. Distance to the cache must be computed by the app and pushed into the activity's content state.
- `staleDate` marks content as outdated. Apple explicitly describes the case of no network, where the activity goes stale and should say so — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: show a "last synced" marker on the crew-boss alerts, which depend on the network.
- Buttons and Toggles inside Live Activities run App Intents, and they do nothing in CarPlay — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: a "+1 bag" button can sit directly on the Lock Screen Live Activity.
- Lock Screen presentation height can be truncated above **160 pt** — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
- Apps generally must be in the foreground to start a Live Activity. The exception is a `LiveActivityIntent`, which can start one from the background. Scheduled start dates require an `AlertConfiguration` — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
- Dynamic Island details — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md):
  - Presentations are compact, minimal and expanded. Touch-and-hold expands an activity.
  - The current docs name "iPhone 18 Pro" as showing two simultaneous Live Activities, and add an `isDynamicIslandLimitedInWidth` environment value.
  - Live Activities also appear on a paired Apple Watch, in CarPlay, and in the Mac menu bar.
  - Implication: the planter sees the tally on the watch Smart Stack automatically, with no watch app (watchOS 11+ / iOS 18; version from prior knowledge).
- In StandBy, the Lock Screen presentation scales to full screen (`isActivityFullscreen`). On Always-On displays, animations are suppressed (`isLuminanceReduced`) — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
- With the default dismissal policy, an ended activity stays on the Lock Screen for up to 4 hours. `.immediate` and `.after(date)` are also available — [Apple](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
- Apple Developer Forums have threads on max duration and on a "Live Activity resets to initial state after 8+ hours in background" bug — [Forum 797676](https://developer.apple.com/forums/thread/797676); [Forum 779095](https://developer.apple.com/forums/thread/779095).
  - Implication: test full-day behaviour in the field and don't trust the 8-hour edge.

### Inferences
- A good pattern combines a Live Activity for tally, cache distance and boss alerts, a Lock Screen control or Action Button for logging, and an interactive widget as fallback. With these the app is rarely opened.

### Gaps
- UNVERIFIED (prior knowledge):
  - Interactive widgets (Button/Toggle with App Intents) arrived in iOS 17.
  - Controls (ControlWidget) for Control Center, the Lock Screen bottom corners and the Action Button arrived in iOS 18.
  - Widgets refresh on a budget, typically about 40–70 reloads per day. This budget does not apply when the app itself calls `WidgetCenter.reloadTimelines` from the foreground.
  - Frequent push updates to Live Activities are throttled unless `NSSupportsLiveActivitiesFrequentUpdates` is set. The push update budget is not published.
  - Lock Screen accessory widgets (iOS 16) are not interactive. Only Home Screen and StandBy widgets and Lock Screen controls are.
  - Verify all of these before citing.
- "iOS 27" features: none found. The Apple docs fetched (copyright 2026) are the current state.

## 5. Apple Watch (offline, workout sessions, Smart Stack, double tap, battery)

### Takeaway
Not verified this session. The main confirmed point is that iPhone Live Activities appear on a paired Apple Watch automatically.

### Cited Findings
- Live Activities started on iPhone appear on a paired Apple Watch. Developers can choose whether a tap opens the iPhone app or the watchOS companion, and alert titles and bodies show on the watch — [Apple ActivityKit docs](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities.md).
  - Implication: "check today's tally" on the wrist works with no watch app, but the watch needs to be in Bluetooth range of the phone (normal for a planter whose phone is in a hip pouch).

### Gaps
- UNVERIFIED (prior knowledge):
  - `HKWorkoutSession` lets a watch app run in the background with continuous GPS and heart rate.
  - Apple advertises up to 18 h typical battery (Series 9/10/11; 36 h Ultra 2/3, up to 72 h in Low Power Mode). With continuous GPS during a workout this falls to roughly 7–12 h on standard models (Apple's "outdoor workout with GPS" test figures). A 10-hour day of GPS workout tracking is realistic only on Ultra.
  - Double tap gesture: Series 9 / Ultra 2 and later, watchOS 10.1+. From watchOS 11, apps can assign it to a primary button with `.handGestureShortcut(.primaryAction)`.
  - Smart Stack widgets and relevance: watchOS 10/11. Controls on watchOS: watchOS 26.
  - Water Lock ejects water and disables touch.
  - Check all of these against Apple's battery page and WWDC sessions.
- Whether a watch is the better bag-up logger can't be settled from verified data here. The inferred trade-off: wrist taps under gloves face the same capacitive problem, but the double-tap gesture and the Digital Crown need no screen contact.

## 6. Haptics and audio

### Takeaway
Nothing was verified. Search budget went to higher-priority items.

### Gaps
- UNVERIFIED: Core Haptics (iOS 13+) supports custom patterns. Haptics from a phone in a hip belt or pocket are often missed during physical work. Apple Watch haptics on the wrist are more reliably felt. No studies on pocket-haptic detection rates were retrieved.
- No audio-cue-in-noise data retrieved.

## 7. Sunlight readability

### Gaps
- UNVERIFIED (Apple spec sheets; check apple.com/iphone/compare):
  - iPhone 15 Pro: 2000 nits peak outdoor.
  - iPhone 16 Pro: 2000 nits outdoor, 1 nit minimum.
  - iPhone 17 Pro / Air / 17: 3000 nits peak outdoor.
  - Auto-brightness must be on to reach peak outdoor brightness. Sustained peak brightness drives heat and battery drain, and iOS dims the display when hot.
- Not retrieved: DisplayMate or GSMArena measurements, WCAG-style contrast guidance for sunlight.

## 8. Battery: GPS, Low Power Mode, cold, dark mode

### Takeaway
Dark mode saves little at typical brightness (3–9%) but a lot at full brightness (39–47%). Full brightness is the sunlit-field case, so a dark, high-contrast UI is a real battery win outdoors.

### Cited Findings
- Purdue 2021 (Pixel 2, Moto Z3, Pixel 4, Pixel 5; Google Maps, News, Phone, Calendar, YouTube, Calculator) — [Purdue](https://www.purdue.edu/newsroom/releases/2021/Q3/dark-mode-may-not-save-your-phones-battery-life-as-much-as-you-think,-but-there-are-a-few-silver-linings.html):
  - Switching light → dark saves **3–9%** of power at 30–50% brightness.
  - It saves **39–47%** at 100% brightness.
  - On Pixel 5 with Google News, light mode at 20% brightness draws the same power as dark mode at 50%.
  - Implication: outdoors, auto-brightness pushes towards 100%, so a mostly black UI (and a dark Live Activity) meaningfully extends a 10-hour day. The study used Android OLED phones, so iPhone numbers aren't measured.

### Gaps
- UNVERIFIED:
  - Continuous GPS drain on recent iPhones is commonly reported at about 5–10% per hour with the screen off. No primary measurement was retrieved.
  - Low Power Mode reduces background app refresh, mail fetch and some visual effects. Its exact effect on Core Location accuracy and Live Activity updates is not documented in sources read.
  - Apple's stated ambient operating range for iPhone is 0–35 °C (32–95 °F). Cold causes temporary capacity loss and unexpected shutdowns (Apple Support "About iPhone operating temperature"). Not fetched this session.
