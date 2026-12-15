# Core HCI Science and Usability Heuristics for a "Frictionless" iPhone-First Field-Work App (tree-planting crews)

Source-status legend used below:
- **[fetched]**: page read during this research session (Dec 2026).
- **[canonical]**: well-established primary or standard source cited from domain knowledge. The URL or DOI is the standard reference, but the page was NOT re-read this session (fetch budget or rate limits). The report writer should treat these numbers as standard textbook values and spot-check them if they are load-bearing.
- NN/g pages (nngroup.com) were rate-limited by the fetch service on two attempts, so NN/g claims come from canonical knowledge or from secondary summaries, labelled as such.

Field context assumed in the implications: cold or wet hands, sometimes gloves; bright overcast or direct sun; one hand often busy (shovel, bag strap, tree bundle); walking over slash and rough ground; intermittent or no connectivity; fatigue late in a 10+ hour day; young seasonal planters with little training time; crew bosses as daily power users.

---

## Q1. Classic heuristic frameworks (Nielsen, Norman, Shneiderman, Tognazzini): what they say and which matter most for a task-focused mobile tool

### Takeaway
All four frameworks converge on a short core: show status, speak the user's language, prevent errors before handling them, make actions reversible, favour recognition over recall, keep things consistent, and give fast, clear feedback. For a field tool used under physical stress, the highest-leverage items are visibility of system status (especially sync and plan version), error prevention and undo, recognition over recall, and a clear conceptual model of "the plan" versus "what actually happened".

### Cited Findings

**Nielsen's 10 usability heuristics** (1994, wording refreshed 2020) [canonical] — [NN/g: 10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/)
1. *Visibility of system status.* Implication for a field crew app: always show sync state ("Plan v3, received 21:14", "12 tallies not yet uploaded") and GPS fix quality on the map.
2. *Match between system and real world.* Implication: use crew vocabulary (cache, piece, bag-up, tally, block, species codes such as Sx, Pl, Fd), not database terms.
3. *User control and freedom (undo, emergency exit).* Implication: every tally or bag-up entry gets an immediate Undo rather than a confirmation dialog.
4. *Consistency and standards.* Implication: use standard iOS tab bar, sheet and toolbar patterns, so young planters bring skills they already have from other apps.
5. *Error prevention.* Implication: constrain inputs (steppers, species pickers limited to the species in today's cache) instead of free-text fields.
6. *Recognition rather than recall.* Implication: show the planter's assigned piece and cache on the map; never make them remember an ID.
7. *Flexibility and efficiency of use (accelerators).* Implication: crew bosses get bulk actions, "copy yesterday's plan" and shortcuts; planters get a one-tap primary action.
8. *Aesthetic and minimalist design.* Implication: the in-field screen shows only map, own piece, own count and the primary log button.
9. *Help users recognize, diagnose and recover from errors.* Implication: error messages say what to do ("Tally saved on phone; will send when in range"), not "Network error".
10. *Help and documentation.* Implication: put minimal, contextual help inside the flow; seasonal workers will not read a manual.

**Norman's design principles** (*The Design of Everyday Things*, revised 2013, which added "signifiers" to distinguish perceivable cues from affordances) [canonical] — [The Design of Everyday Things (overview)](https://en.wikipedia.org/wiki/The_Design_of_Everyday_Things)
- *Affordances* (what actions are possible) vs. *signifiers* (perceivable cues to where the action is). Implication: Liquid Glass's low-contrast, borderless controls weaken signifiers, so give primary field controls a solid fill or label (see Q4).
- *Mapping* (spatial or conceptual correspondence between control and effect). Implication: piece polygons on the map are themselves the tap targets for assigning planters, rather than a separate list that must be mentally cross-referenced.
- *Feedback* (immediate, informative). Implication: every logged bag-up triggers a haptic tick plus a visible count change within 100 ms, even offline.
- *Constraints* (physical, logical, semantic, cultural). Implication: you cannot assign more trees to a piece than the cache holds, and the UI should make that impossible rather than warn about it.
- *Conceptual model.* Implication: make the "published plan (versioned)" vs. "actual (logged)" distinction explicit and visible, because that model drives reconciliation trust.
- *Gulfs of execution and evaluation.* Implication: test whether a planter can answer "what do I do next?" and "did that work?" at a glance.

**Shneiderman's Eight Golden Rules** (from *Designing the User Interface*) [canonical] — [Shneiderman: Eight Golden Rules](https://www.cs.umd.edu/users/ben/goldenrules.html)
1. Strive for consistency. Implication: use the same tally widget everywhere counts are entered.
2. Seek universal usability, including shortcuts for frequent users. Implication: design two tiers, a novice planter path and an expert crew-boss path.
3. Offer informative feedback. Implication: show a short "Logged 1 bag-up, 400 Sx" line after each entry.
4. Design dialogs to yield closure. Implication: end-of-day reconciliation ends on a clear "Day closed, earnings $X" summary screen.
5. Prevent errors. Implication: as in Nielsen #5.
6. Permit easy reversal of actions. Implication: undo plus an editable history for the day.
7. Keep users in control (support the internal locus of control). Implication: never auto-change a planter's assignment without an explicit, visible notice.
8. Reduce short-term memory load. Implication: as in Miller and Cowan (Q2); do not ask users to carry numbers between screens.

**Tognazzini, "First Principles of Interaction Design"** (revised 2014) [canonical] — [AskTog: First Principles](https://asktog.com/atc/principles-of-interaction-design/)
- *Anticipation* (bring needed information and tools to the user). Implication: show today's piece and cache when the app opens.
- *Autonomy and visible status.* Implication: same as the sync-state guidance above.
- *Defaults* that are easy to replace. Implication: prefill bag-up species and count from the planter's last entry or the plan.
- *Efficiency of the user, not the computer.*
- *Fitts's law.* Implication: large targets near the natural grip area.
- *Latency reduction* (acknowledge within about 50 ms; show progress).
- *Protect users' work.* Implication: nothing logged offline is ever lost, and drafts persist across app kills and battery deaths.
- *Readability.* Implication: high contrast and large type for sun-lit screens.
- *Track state.* Implication: resume exactly where the user left off.
- *Visible navigation.* Implication: avoid hidden menus.

### Inferences
- For a task tool used in short bursts under physical load, the most important heuristics are status visibility (sync and plan version), error prevention through constraints, undo, recognition over recall and protecting the user's work. Aesthetic or minimalist design matters mostly as "remove everything but the next action".
- The four frameworks overlap heavily. A single merged checklist of about 10 items would be more usable for the team than four separate lists.

### Gaps
- No primary empirical study was found that ranks these heuristics by impact specifically for field or industrial mobile apps. The ranking above is inference.

---

## Q2. Quantitative laws and models: implications for target size, number of choices and steps per task

### Takeaway
Use the numbers. Targets should be at least 44 pt, and larger (about 10–15 mm) for in-motion or gloved use. Keep primary choices few and familiar. Count taps and mental operations per frequent task with KLM. Keep working-memory demands to about 4 chunks. Keep interaction feedback under 100 ms and system responses under about 400 ms to 1 s, which offline-first local writes make achievable.

### Cited Findings

**Fitts's law** (Fitts 1954). Movement time MT = a + b·log2(D/W + 1) in MacKenzie's Shannon formulation, so time grows with distance and shrinks with target width. [canonical] — [Laws of UX: Fitts's Law](https://lawsofux.com/fittss-law/); [Smashing: Fitts' Law in the Touch Era](https://smashingmagazine.com/2022/02/fitts-law-touch-era/)
- Implication: make the bag-up/tally button the largest target on screen and place it where the thumb already rests.

**Touch-target empirical data** (compiled by Hoober, 2017) [fetched] — [UXmatters: Design for Fingers, Touch, and People, Part 3](https://www.uxmatters.com/mt/archives/2017/07/design-for-fingers-touch-and-people-part-3.php)
- Touch accuracy is about 7 mm at screen centre and about 12 mm at the corners. One-handed use while carrying a bag can push corner accuracy above 30 mm.
- Lee & Zhai (2009): 10 mm buttons gave 98–99.4% accuracy.
- Henze et al. (2011): error rises sharply below 15 mm and exceeds 40% under 8 mm.
- Schildbach & Rukzio (2010): 6.74 mm buttons had up to 23% error while walking. About 10 mm performed much better, and 20 mm solved nearly all problems.
- Parhi et al. (2006): 9.2–9.6 mm suffices for one-handed thumb use, and 11.5 mm gave no further improvement.
- Park et al. (2008): 10 mm beats 7 mm, 4 mm performs very poorly, and the bottom of the screen is hard to tap accurately.
- Hoober advises sizing about 20% above baseline to absorb device scaling and poor eyesight.
- Implication: for planters walking on slash, make the primary log button at least 15–20 mm (roughly 85–110 pt on current iPhones), well above Apple's 44 pt default.

**Apple minimums** [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md)
- iOS default control size is 44×44 pt; the minimum is 28×28 pt.
- Padding of about 12 pt around bezelled elements and about 24 pt around un-bezelled elements.
- Implication: treat 44 pt as the floor for secondary controls only. Never use 28 pt controls in field mode.
- Cross-reference [canonical]: WCAG 2.2 SC 2.5.8 requires a 24×24 CSS px minimum (AA) and SC 2.5.5 a 44×44 px enhanced target (AAA) — [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/).

**Hick–Hyman law** (Hick 1952; Hyman 1953). Choice reaction time grows with log2(n+1) of equally likely, familiar alternatives. [canonical] — [Laws of UX: Hick's Law](https://lawsofux.com/hicks-law/)
- Caveat: the law applies to simple, practised choices. For unfamiliar options that must be read, search time is closer to linear, so the law is often over-applied as "fewer options is always faster".
- Implication: limit the species picker to the 2–5 species actually in today's cache, ordered by frequency, rather than the full provincial list.

**Keystroke-Level Model (KLM/GOMS)** (Card, Moran & Newell 1980). Operators [canonical] — [Card, Moran & Newell, CACM 1980, DOI 10.1145/358886.358895](https://doi.org/10.1145/358886.358895):
- K (keystroke): about 0.2 s for an average typist (range 0.08–1.2 s)
- P (point): about 1.1 s
- H (home hands): about 0.4 s
- M (mental preparation): about 1.35 s
- R (system response): variable
- Mobile and touch extensions add operators such as gestures and attention shifts: Holleis et al., CHI 2007, "Keystroke-level model for advanced mobile phone interaction" — [DOI 10.1145/1240624.1240851](https://doi.org/10.1145/1240624.1240851) [canonical].
- Implication: model "log a bag-up". Unlock → open app → tap log → confirm species → confirm count → done is roughly 3–4 M plus 4–5 P, or about 8–10 s. A Lock Screen or Live Activity button with prefilled defaults cuts this to 1 M plus 1 P, or about 2.5 s. At 15–30 bag-ups per planter per day, multiplied across the crew, the savings add up.

**Working memory: Miller (1956) "7±2" and Cowan (2001) "4±1 chunks"**. Cowan's capacity of about 4 chunks is the more current estimate, and Miller's 7±2 is widely regarded as overstated for unrehearsed items. [canonical] — [Cowan 2001, Behavioral and Brain Sciences, DOI 10.1017/S0140525X01003922](https://doi.org/10.1017/S0140525X01003922)
- Implication: never require a user to remember a number (such as a cache count or piece ID) across screens. Show it where it is needed. Keep the crew boss's per-planter summary to about 3–4 key figures.

**Response-time limits: 0.1 s / 1 s / 10 s** (Miller 1968; Card et al. 1991; popularised by Nielsen 1993) [canonical] — [NN/g: Response Times, The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/)
- 0.1 s feels instantaneous. 1 s keeps the flow of thought. 10 s is the limit of attention, beyond which a progress indicator and the ability to do other things are needed.
- Implication: write logs locally first and confirm within 100 ms. Never block the UI on network sync. Plan downloads and map-tile packs over 10 s need progress bars and must run in the background.

**Doherty threshold** (Doherty & Thadani, IBM 1982). Productivity rises sharply when system response is under about 400 ms. [canonical] — [Laws of UX: Doherty Threshold](https://lawsofux.com/doherty-threshold/)
- Implication: map pan, zoom and polygon edits for crew-boss planning must stay under 400 ms on device with large offline vector tiles. Budget for this in the map engine choice.

**Tognazzini latency guidance** (acknowledge within about 50 ms) [canonical] — [AskTog: First Principles](https://asktog.com/atc/principles-of-interaction-design/)

### Inferences
- Steps per task: no law gives a hard maximum. KLM gives a way to compare designs in seconds, and the 1 s / 10 s limits give budgets. A practical target is that the most frequent planter action takes 1 tap plus at most 1 confirmation, measured in KLM seconds.
- Gloves, cold fingers and walking all widen effective touch error, which argues for 15 mm or larger primary targets. This is an extrapolation from the walking data (Schildbach & Rukzio); no glove-specific iPhone study was fetched.

### Gaps
- No primary study was found on capacitive-touch accuracy with work gloves or wet, cold fingers on iPhone. That needs field testing.
- The KLM time estimates for this app's flows are illustrative calculations, not measured values.

---

## Q3. "Friction" as a research concept: interaction cost, cognitive load, decision fatigue, defaults, recognition vs. recall, error prevention vs. recovery, undo vs. confirmation

### Takeaway
"Friction" is best operationalised as *interaction cost*: the physical plus mental effort to reach a goal. Defaults are among the strongest, best-replicated levers (meta-analytic d ≈ 0.68). Undo usually beats confirmation dialogs, because users habituate to dialogs. "Decision fatigue" as a depletable resource has weak replication, so justify fewer decisions by time and error cost instead.

### Cited Findings
- **Interaction cost.** NN/g defines it as the sum of mental and physical effort (reading, scanning, thinking, remembering, clicking, typing, waiting) to reach a goal. [canonical] — [NN/g: Interaction Cost](https://www.nngroup.com/articles/interaction-cost-definition/). Implication: audit each planter flow in counts of taps, reads and decisions.
- **Cognitive load theory** (Sweller 1988) separates intrinsic, extraneous and germane load. Design should cut extraneous load. [canonical] — [Sweller 1988, Cognitive Science, DOI 10.1207/s15516709cog1202_4](https://doi.org/10.1207/s15516709cog1202_4). Implication: tired planters at day's end have little spare capacity, so reconciliation screens should pre-compute totals and ask only for exceptions.
- **Defaults: field evidence.** Johnson & Goldstein (2003, *Science*) found organ-donor consent far higher in opt-out countries (about 86–99.98%) than in opt-in countries (about 4–28%). [canonical] — [Johnson & Goldstein 2003, DOI 10.1126/science.1091721](https://doi.org/10.1126/science.1091721)
- **Defaults: meta-analysis.** Jachimowicz et al. (2019, *Behavioural Public Policy*) pooled 58 studies with N = 73,675 and found an overall effect of d = 0.68 (95% CI 0.53–0.83), with heterogeneity. Defaults work better when read as an *endorsement* (a recommendation) or an *endowment* (the status quo). Two studies found negative effects. [fetched] — [IDEAS/RePEc record](https://ideas.repec.org/a/cup/bpubpo/v3y2019i02p159-186_00.html)
  - Implication: the published plan should be the default for every planter entry (species, piece, cache). Planters then confirm or adjust, and since the default reads as the boss's endorsement, compliance is likely.
  - Caveat: wrong defaults are adopted just as readily, so a stale default (such as yesterday's species) can create silent data errors. Show defaults visibly and highlight a default that differs from today's plan.
- **Choice architecture** (Thaler & Sunstein, *Nudge*, 2008) covers defaults, expecting error, giving feedback and structuring complex choices. [canonical] — [Nudge (overview)](https://en.wikipedia.org/wiki/Nudge_(book)). Implication: expect errors and design for them, for example by flagging a tally that is 3 times a planter's typical bag-up.
- **Decision fatigue / ego depletion: contested.** A 23-lab registered replication (Hagger et al. 2016, *Perspectives on Psychological Science*) found an ego-depletion effect near zero (d ≈ 0.04). [canonical] — [Hagger et al. 2016, DOI 10.1177/1745691616652873](https://doi.org/10.1177/1745691616652873). The often-cited parole-judge study (Danziger et al. 2011) has been critiqued for confounds such as case ordering. Implication: do not lean on "decision fatigue" as the rationale. Justify fewer decisions with KLM time, error rates and the physical fatigue of field work instead.
- **Recognition over recall.** Recognition (choosing from visible options) takes less memory retrieval than recall. [canonical] — [NN/g: Memory Recognition and Recall in UI](https://www.nngroup.com/articles/recognition-and-recall/). Implication: show planter faces or names and piece shapes on the map. Use pickers and recents, not typed entry.
- **Confirmation dialogs vs. undo.** Users habituate to frequent confirmations and click through them automatically. NN/g advises reserving confirmations for consequential, irreversible actions and preferring undo. [canonical] — [NN/g: Confirmation Dialogs](https://www.nngroup.com/articles/confirmation-dialog/). Neuroimaging work (Anderson et al., CHI 2015) shows rapid habituation to repeated security warnings. [canonical] — [Anderson et al. 2015, DOI 10.1145/2702123.2702322](https://doi.org/10.1145/2702123.2702322)
  - Implication: no "Are you sure?" on tallies. Use an Undo toast or snackbar and a day-history list instead. Reserve confirmation for publishing a new plan version, deleting a piece, or closing the day for payroll.
- **Apple Assistive Access guidance** says to "always ask for confirmation twice" before hard-to-recover actions in that mode, and to break multistep workflows into one interaction per screen. [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md). Implication: day-close and payroll-affecting actions warrant strong confirmation. Everyday logging does not.
- **Avoid time-boxed UI.** Apple advises minimising auto-dismissing views and preferring explicit dismissal. [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md). Implication: an Undo toast that vanishes in 3 s is risky with gloves. Keep undo available in a persistent "last action" chip or a history list.

### Inferences
- The two largest friction reducers for planters are plan-derived defaults and local-first writes with undo. For crew bosses, the largest are "duplicate and edit" templates and bulk assignment.
- Prevention through constraints is cheaper than recovery for count fields. For contentious data (disputed tallies), auditable recovery (history, edits with reason) matters more, because the data affects pay.

### Gaps
- No empirical study was found that compares undo vs. confirmation error rates specifically on mobile in motion.

---

## Q4. Apple HIG (2026): navigation, targets, gestures, haptics, system integration, and Liquid Glass (iOS 26) plus iOS 27 changes and critiques

### Takeaway
Current HIG (tab bars updated June 8, 2026; Live Activities updated October 13, 2026) keeps the floating Liquid Glass tab bar, a strict "tabs for navigation, toolbars for actions" rule, a 44 pt default target, and simple gestures with on-screen alternatives. Liquid Glass drew strong legibility criticism (NN/g, October 2025). iOS 27 (WWDC June 2026) responded with better content diffusion, darker edges, a user transparency slider and a uniform toolbar that appears when content scrolls under floating bars. For an outdoor app, use opaque or tinted treatments for critical controls and test in sunlight.

### Cited Findings

**Navigation (tab bars)** [fetched] — [Apple HIG: Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars.md)
- "Use a tab bar to support navigation, not to provide actions… use a toolbar instead." Implication: "Log bag-up" belongs in a toolbar or a prominent in-content button, not as a tab.
- Keep the tab bar visible across sections, except when a modal covers it. Avoid overflow "More" tabs. Do not disable or hide tab buttons when content is unavailable; explain why instead.
- Use single-word labels. Reserve badges for critical information.
- Change log: guidance for Liquid Glass added July 28, 2025, updated December 16, 2025, and "Updated terminology and art" June 8, 2026.
- In iOS the tab bar "floats above content" on Liquid Glass. It can minimise on scroll when it has an accessory, and it can include a dedicated search tab at the trailing end.
- Implication: use 3–4 tabs for planters (Map, My Day, Earnings) and up to 5 for crew bosses (Plan, Map, Crew, Reconcile). An accessory (like Music's MiniPlayer) could hold the persistent "current piece / count" strip.
- Hoober's limit of four bottom-bar items on iOS, or five on the largest phones, agrees with this. [fetched] — [UXmatters 2017](https://www.uxmatters.com/mt/archives/2017/07/design-for-fingers-touch-and-people-part-3.php)

**Targets, spacing, text, contrast** [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md)
- 44×44 pt default and 28×28 pt minimum controls. About 12 pt padding around bezelled elements and about 24 pt around un-bezelled ones.
- Body text defaults to 17 pt, with an 11 pt minimum. Support text enlargement to at least 200%.
- WCAG AA contrast: 4.5:1 for text up to 17 pt, 3:1 for 18 pt or bold. Provide higher contrast when Increase Contrast is on.
- Convey state with more than colour. Implication: planter-status dots on the map (active, inactive, SOS) need shape or icon differences, not just red and green.

**Gestures** [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md)
- "Use the simplest gesture possible — avoid custom multifinger and multihand gestures."
- "Offer alternatives to gestures… if you use a swipe gesture to dismiss a view, also make a button available."
- "Prefer system gestures and behaviors people are already familiar with over creating custom gestures."
- Implication: no custom long-press or two-finger gestures for core logging. Swipe-to-delete on a tally row must also have a visible Edit/Delete button. Map drawing for pieces needs explicit "Draw / Done" mode controls.

**Haptics and multimodal feedback** [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md)
- "Use haptics in addition to audio cues… for people who can't perceive the audio or have their audio turned off."
- Implication: distinct haptic patterns for "logged", "undo" and "error / out of piece" let planters confirm actions without looking.
- Gap: the dedicated HIG "Playing haptics" page was not fetched.

**System integration** [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md); [Apple HIG: Live Activities](https://developer.apple.com/design/human-interface-guidelines/live-activities.md)
- Siri and Shortcuts let people run tasks "from Siri, the Action button on their iPhone or Apple Watch, and shortcuts on their Home Screen or in Control Center".
- Live Activities:
  - Suited to tasks with a defined start and end that "don't exceed eight hours". Once ended, they stay on the Lock Screen up to four hours; a 15–30 minute custom dismissal is usually enough.
  - "Focus on simple, direct actions… prefer limiting it to a single element to help people avoid accidentally tapping the wrong control."
  - "Offer an App Shortcut that starts your Live Activity" (for example via the Action button).
  - "Update… only when new content is available". Alert only for essential updates. Don't duplicate Live Activity updates with push notifications.
  - Use large, medium-or-heavier text. Lock Screen margin is 14 pt. October 13, 2026 added "limited width" layouts that must fit a 28 pt circle.
  - Lock Screen visibility means sensitive data should be redacted or summarised.
- Implications:
  - A "Planting shift" Live Activity (today's count, current piece, one "+1 bag-up" button) fits the single-control guidance.
  - The eight-hour guidance is shorter than many planting days (10+ hours). Plan to restart the activity mid-day or split it, for example by session. The OS-enforced duration was not verified this session; see Gaps.
  - The Action button or a Control Center control for "log bag-up" gives near-zero-navigation logging.
  - Do not show earnings on the Lock Screen by default.

**Liquid Glass critiques (iOS 26)**
- NN/g (Raluca Budiu, about October 10, 2025), "Liquid Glass Is Cracked, and Usability Suffers in iOS 26", argues Apple prioritises "spectacle over usability" and calls the UI "restless, needy, less predictable, less legible", like "a fogged-up window". Users must relearn everyday tasks. [secondary summary; the NN/g page itself was rate-limited] — [Anderegg summary of NN/g article](https://anderegg.ca/2025/10/12/nielsen-norman-group-on-ios-26-usability); original: [NN/g: Liquid Glass](https://nngroup.com/articles/liquid-glass)
- Further coverage — [Michael Tsai: On Liquid Glass](https://mjtsai.com/blog/2025/10/16/on-liquid-glass/); [WebProNews](https://www.webpronews.com/apples-ios-26-liquid-glass-design-draws-usability-critique-from-experts) (not fetched; listed for the writer).
- The HIG itself warns: "Avoid applying a similar color to tab labels and content layer backgrounds… prefer a monochromatic appearance for tab bars." [fetched] — [Apple HIG: Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars.md)

**iOS 27 changes (WWDC June 8, 2026)** [fetched] — [MacRumors, June 10, 2026](https://www.macrumors.com/2026/06/10/how-liquid-glass-is-changing-in-ios-27/)
- Liquid Glass "diffuses complex content more effectively" for readability.
- Darkened edges and brighter specular highlights.
- A new Settings slider from "ultra clear to fully tinted".
- Adapts to Reduce Transparency and Increase Contrast.
- "A uniform toolbar appears across the top when content scrolls beneath floating bars", adjustable via scroll-edge-effect APIs.
- Existing Liquid Glass apps get improvements without recompiling.
- Tweaktown frames the slider as a response to "a year of user complaints about readability". [search snippet only] — [Tweaktown](https://www.tweaktown.com/news/112090/apple-is-adding-a-liquid-glass-slider-in-ios-27-after-a-year-of-user-complaints-about-readability/index.html)

**Superseded guidance**
- Pre-iOS 26 guidance described opaque or translucent tab bars docked at the screen edge. That was superseded by the floating Liquid Glass tab bar (HIG, July 2025).
- iOS 26's initial clear glass was partly walked back by iOS 27's diffusion, edge darkening and user slider. Designs should not assume the user's glass setting.

### Inferences
- Over a map, a floating translucent tab bar and toolbar will sit on top of busy imagery (satellite and terrain), which is the worst case for Liquid Glass legibility. Use tinted or prominent glass, or solid backgrounds, for field-critical controls, and check contrast against real satellite tiles in sunlight.
- Because users can set glass anywhere from clear to tinted in iOS 27, test both extremes.

### Gaps
- The HIG pages for Materials, Toolbars, Sheets, Playing haptics, Widgets, Controls and App Intents were not fetched this session. The writer should verify the specific sheet-detent and toolbar guidance.
- The hard OS limits on Live Activity duration (beyond the HIG's "don't exceed eight hours" best practice) were not verified this session.
- The full text of the NN/g Liquid Glass article was not readable (fetch-service rate limit). Claims about it rely on a secondary summary.

---

## Q5. Thumb-zone and one-handed use research (Hoober and later work)

### Takeaway
Hoober's 2013 field observations (1,333 observations, 780 involving touch) found grips split roughly 49% one-handed, 36% cradled and 15% two-handed, with frequent grip shifts. Hoober later disavowed his own popular "thumb zone" reach drawings and found that people prefer and are most accurate touching the centre of the screen. Edges and corners are the least accurate, and the bottom edge is hard to tap. Put primary actions in the middle band, use generous sizes, and keep dangerous actions away from easy accidental reach.

### Cited Findings
- **Hoober (2013), "How Do Users Really Hold Mobile Devices?"** [fetched] — [UXmatters 2013](https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)
  - 1,333 observations; 780 touching the screen.
  - Grip among touching users: one-handed 49%, cradled 36%, two-handed 15%.
  - One-handed thumb: 67% right, 33% left. Cradled: 72% thumb, 28% finger. Two-handed: 90% portrait.
  - Hoober cautions that these figures are not population estimates.
- **Hoober's own correction (2017 comment on the same article):** the reach drawings were "based on over-assumptions". People touch the centre more quickly, accurately and by preference, and readers should "ignore those drawings". [fetched] — [UXmatters 2013, author comment](https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)
  - Superseded guidance: the classic green/yellow/red "thumb zone" heat maps (popularised in 2013–2016) should not be used as primary evidence.
  - Implication: do not bury the log button in the bottom corner for "thumb reach". Put it low-centre to mid-screen, large.
- **Hoober (2017), Part 3** [fetched] — [UXmatters 2017](https://www.uxmatters.com/mt/archives/2017/07/design-for-fingers-touch-and-people-part-3.php)
  - Accuracy is 7 mm at centre vs. 12 mm at corners.
  - Screen position matters more than user age, education or touchscreen familiarity.
  - Put key actions in the middle half to two-thirds of the screen and secondary navigation along the top and bottom edges.
  - Make whole rows and boxes tappable. Add bottom padding so the last content can scroll to the viewport centre.
  - Implications: list rows for planters and caches should be at least 9–10 mm and fully tappable. Map overlays should keep the primary action out of the extreme bottom edge.
- **Hoober (2013): avoid placing low-priority or dangerous functions in hard-to-reach areas**, because users shift grip to reach them, and test prototypes in each likely grip. [fetched] — [UXmatters 2013](https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php). Implication: test with a planting bag on, one hand holding a shovel, on uneven ground.
- **Stellmacher et al., CHI 2026, "Understanding How Mobile Interactions Shape Grasp and Contact Patterns Beyond the Touchscreen"** [fetched] — [CHI '26 preprint](https://umtl.cs.uni-saarland.de/paper_preprints/stellmacher-et-al-phone-touch-pre-print-chi-2026.pdf)
  - Lab study: N = 23, 207 grasps, Pixel 7.
  - Map tasks were split 56.5% one-handed vs. 43.5% two-handed. Scrolling was 69.6% one-handed. Typing was 95.7% two-handed. In one-handed map use, the non-dominant hand was used 46.2% of the time.
  - Implications: a map-centric app must work in both grips and with either hand. Avoid right-hand-only placements. Avoid typing in field flows, since typing pushes users to two hands.

### Inferences
- Modern iPhones (6.1–6.9") make the top corners unreachable one-handed. Combined with the centre-accuracy data, this means:
  - field-critical actions should sit centre to low-centre;
  - the top bar should hold only infrequent items (settings, sync detail);
  - pickers should be bottom sheets (Apple's standard), which bring choices into the middle and lower band.
- Planters are likely to use one hand while the other holds trees or a shovel, which pushes the one-handed share well above Hoober's 49% street-observation figure. This is inference and needs field observation.

### Gaps
- No primary study was found of phone grip and accuracy for outdoor manual workers (gloves, rain, cold) or for the newest 6.9" iPhones. Le et al. (2016, finger-placement study) was found in search but not read.

---

## Q6. Cost of modes, hidden gestures and discoverability on mobile

### Takeaway
Modes cause "mode errors" (the same action does different things depending on hidden state). Hidden UI (gestures, hamburger menus) is used far less than visible UI. Apple's own HIG requires visible alternatives to gestures. For a map app with view, draw-polygon and assign modes, keep modes few, visible and quasi-modal (spring-loaded), and never make a core action gesture-only.

### Cited Findings
- **Modes and mode errors.** A mode error happens when the user believes the system is in one mode while it is in another. Visible mode indicators and minimising modes reduce these errors. Raskin's *The Humane Interface* (2000) advocates avoiding modes, or using quasimodes held by the user. Tesler's "no modes" principle dates from Xerox PARC. [canonical] — [NN/g: Modes in User Interfaces](https://www.nngroup.com/articles/modes/); [Raskin, The Humane Interface (overview)](https://en.wikipedia.org/wiki/The_Humane_Interface)
  - Implication: in crew-boss map editing, show a persistent, high-contrast "Drawing piece — Done / Cancel" bar, and exit draw mode automatically on completion. Planters' field mode should have no hidden modes.
  - Implication: an offline vs. online state is effectively a mode. Make it visible, but make behaviour identical in both, so users don't need to track it.
- **Hidden navigation and discoverability.** NN/g's 2016 study found hidden navigation (hamburger menus) used less often and less efficiently than visible or combo navigation on both desktop and mobile. Discoverability was markedly lower when navigation was hidden. [canonical; exact percentages not re-verified this session] — [NN/g: Hamburger Menus and Hidden Navigation Hurt UX Metrics](https://www.nngroup.com/articles/hamburger-menus/). Implication: use a visible tab bar, not a drawer.
- **Gestures lack signifiers.** Apple: "offer alternatives to gestures" and "prefer system gestures… over creating custom gestures people must learn and retain". [fetched] — [Apple HIG: Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility.md). Implication: swipe and long-press can be accelerators for crew bosses, but every function must also have a visible button.
- **Tab stability.** Apple: don't hide or disable tab buttons conditionally, because that makes the UI "appear unstable and unpredictable". [fetched] — [Apple HIG: Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars.md). Implication: planter and crew-boss roles may show different tab sets, but within a role the tabs stay fixed day to day.
- **Liquid Glass and hidden controls.** iOS 26's minimising tab bar and auto-collapsing controls reduce persistent visibility, which critics tie to relearning costs. [secondary] — [Anderegg summary of NN/g](https://anderegg.ca/2025/10/12/nielsen-norman-group-on-ios-26-usability). Implication: do not opt into tab-bar minimise-on-scroll on field screens.

### Inferences
- The two-role design (crew boss as power user, planter as novice) maps onto Nielsen #7: power users get gesture and shortcut accelerators layered on top of a fully visible, button-based UI that novices can use alone.
- LoRa inactivity and position overlays will add a "live monitoring" layer to the map. Use a visible layer toggle rather than a separate mode or screen, and use alert patterns that resist habituation (rare, escalating, distinct haptics), drawing on the confirmation-habituation research in Q3.

### Gaps
- The exact NN/g hamburger-study percentages could not be re-verified (rate limit), so they are omitted.
- No primary study was found quantifying discoverability of iOS 26 or iOS 27 Liquid Glass minimised controls specifically.
