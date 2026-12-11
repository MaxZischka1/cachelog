# Accessibility, Inclusive Visual Design and Validating "Frictionless" UX for a Tree-Planting Field App

Scope note: the research ran to about 20 tool calls. Items marked "[background, not verified this session]" come from established practitioner knowledge and are NOT backed by a source fetched in this session. They sit under Inferences or Gaps, never under Cited Findings. The report writer should verify them or present them as such.

## 1. WCAG 2.2 / WCAG 3 criteria most relevant to mobile

### Takeaway
WCAG 2.2 (W3C Recommendation, 5 Oct 2023) is still the normative standard as of December 2026. WCAG 3 is a Working Draft with an exploratory or developing conformance model, and it does not deprecate WCAG 2. Build to WCAG 2.2 AA, and for gloved outdoor use go well past the 24 px minimum target size.

### Cited Findings
- WCAG 2.2 was published as a W3C Recommendation on 5 October 2023 — [W3C: What's New in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
  - Implication for a field crew app: use WCAG 2.2 AA as the contractual or acceptance baseline.
- 2.5.8 Target Size (Minimum), AA: pointer targets at least 24×24 CSS px. Undersized targets pass if a 24 px circle centred on each target does not intersect another target or another undersized target's circle. Other exceptions cover equivalent controls, inline targets, user-agent controls and essential presentation — [W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/); [Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)
  - Implication for a field crew app: 24 px is the legal floor, not a design target for gloved, cold, tired hands. Treat it as the floor for secondary controls only.
- 2.5.7 Dragging Movements, AA: anything done by dragging needs a single-pointer alternative unless dragging is essential — [W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
  - Implication for a field crew app: map pan, polygon-vertex editing and slider tallies each need tap alternatives (+/- buttons, "move point here" taps, recenter button).
- 3.3.7 Redundant Entry (A): information already entered in a process must be auto-populated or selectable — [W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
  - Implication for a field crew app: prefill block, species, crew and date from the last entry, so tree-count logs never ask for the same data twice.
- 3.3.8 Accessible Authentication (Minimum), AA: no cognitive function tests such as remembering passwords or solving puzzles, unless an exception applies — [W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
  - Implication for a field crew app: use Face ID or passkeys and long-lived offline sessions, never password re-entry in the cut block.
- 2.4.11 Focus Not Obscured (AA) and 3.2.6 Consistent Help (A) are also new in 2.2 — [W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
  - Implication for a field crew app: sticky bottom sheets and map overlays must not cover the focused field. Keep the help or safety button in the same place on every screen.
- WCAG 3: the 10 Sep 2026 Explainer (a Group Note Draft) says WCAG 3 "does not deprecate WCAG 2". Its structure is labelled "Exploratory", conformance "Developing" and testing "Exploratory". It will not be published until it "covers at least as much as WCAG 2.2". Bronze, Silver and Gold are proposed "reporting tiers" above core-requirement conformance, with "Avoid physical harm" and "Foundational access" below it. The most recent full Working Draft found is dated 3 March 2026 — [WCAG 3 Explainer, Sep 2026](https://www.w3.org/TR/2026/DNOTE-wcag-3.0-explainer-20260910/); [WCAG 3 WD March 2026 announcement](https://www.w3.org/WAI/news/2026-03-03/wcag3)
  - Implication for a field crew app: do not design to WCAG 3 or APCA as compliance targets in 2026. Use them only as better guidance beyond the WCAG 2.2 baseline.

### Inferences
- For gloves, Apple's HIG minimum hit target of 44×44 pt and WCAG 2.5.5 Target Size (Enhanced, AAA) of 44×44 px are more appropriate floors than 24 px. Primary field actions (log bag, alert, confirm) should likely be 56–64 pt or more. [background, not verified this session]
- Reflow (1.4.10) matters on mobile mainly through Dynamic Type: layouts must reflow to a single column at the largest sizes rather than truncating. Motion criteria: 2.3.3 Animation from Interactions (AAA) and 2.2.2 Pause, Stop, Hide (A). [background, not verified this session]

### Gaps
- I did not fetch the 1.4.3, 1.4.11, 1.4.10 or 2.5.5 Understanding pages. Their thresholds are well known (4.5:1 text, 3:1 large text and non-text UI, 320 CSS px reflow, 44 px enhanced target) but were not verified this session.
- I found no published WCAG 3 Candidate Recommendation date. The chartered timeline is unclear beyond "two drafts a year".

## 2. Apple accessibility features, SwiftUI support and Accessibility Nutrition Labels

### Takeaway
Accessibility Nutrition Labels list 9 features on the App Store (iOS 26+). They are voluntary now and will become required in the future, with no date announced. A feature should be claimed only if users can complete all common tasks with it. These labels make the app's accessibility visible to crews and employers.

### Cited Findings
- The 9 label features are VoiceOver, Voice Control, Larger Text (200%+), Dark Interface, Differentiate Without Color Alone, Sufficient Contrast, Reduced Motion, Captions and Audio Descriptions. Labels appear on iOS/iPadOS/macOS/tvOS/visionOS/watchOS 26 and later — [App Store Connect Help: Overview of Accessibility Nutrition Labels](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels)
  - Implication for a field crew app: Larger Text, Differentiate Without Color, Sufficient Contrast, Dark Interface and Reduced Motion map directly onto the outdoor and fatigue needs. Target all five plus VoiceOver.
- Claim a feature only when "users can complete all of the app's common tasks" with it. Reporting is voluntary to start but "will be required in the future" to submit apps and updates, with no date given. App Review can query misleading labels under Guideline 2.3 — [Apple](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels)
  - Implication for a field crew app: define "common tasks" now (log trees, view block map, receive safety alert, submit day) and use them as the accessibility test script.
- Apple has per-feature evaluation criteria pages, for example for VoiceOver, and recommends evaluating VoiceOver first because that work helps other technologies — [Apple VoiceOver evaluation criteria](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/voiceover-accessibility-evaluation-criteria/); [Apple overview](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels)
  - Implication for a field crew app: audit VoiceOver first. Good labels and traits also help Voice Control ("tap Log Bag"), which is useful when gloves block touch.
- WWDC25 session 224 covers Accessibility Nutrition Labels — [WWDC25 video 224](https://developer.apple.com/videos/play/wwdc2025/224/?time=0)
  - Implication for a field crew app: use it as the team's onboarding material.

### Inferences
[background, not verified this session] Relevant SwiftUI APIs:
- Dynamic Type through text styles (`.font(.body)`), `@ScaledMetric` and `dynamicTypeSize`. Larger text goes up to the accessibility sizes AX1–AX5.
- `ViewThatFits`, or switching HStack to VStack at `dynamicTypeSize.isAccessibilitySize`.
- Environment values `accessibilityReduceMotion`, `accessibilityReduceTransparency`, `accessibilityDifferentiateWithoutColor`, `colorSchemeContrast == .increased` (Increase Contrast) and `legibilityWeight == .bold` (Bold Text).
- Modifiers `.accessibilityLabel/Value/Hint`, `.accessibilityAdjustableAction` (VoiceOver swipe to increment counts) and `.accessibilityAction`. Asset-catalog colors with High Contrast variants.

### Gaps
- No date found for when labels become mandatory.
- I did not fetch Apple's "Larger Text" or "Sufficient Contrast" evaluation criteria pages, so the exact thresholds Apple uses were not confirmed.

## 3. Color vision deficiency and colorblind-safe map and status palettes

### Takeaway
About 8% of men and 0.5% of women of European descent have a color vision deficiency, and deuteranopia (red-green) is the most common type. Crews are often male-heavy, so one or two planters per crew may be affected. Never rely on red vs green for block status. Always add shape, pattern or label.

### Cited Findings
- "About 8% of males and 0.5% of females are affected with some kind of color blindness in populations of European descent." Deuteranopia is the most common type and causes loss of red-green difference — [Krzywinski, BC Cancer Genome Sciences Centre](https://mk.bcgsc.ca/colorblind/)
  - Implication for a field crew app: in a crew of 20 mostly male planters, expect about 1–2 with CVD. Red-planted vs green-unplanted polygons would fail them.
- Apple's label feature "Differentiate Without Color Alone" requires that "shapes or text, in addition to or instead of color, distinguish key information" — [Apple](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels)
  - Implication for a field crew app: give polygons hatch patterns or labels such as "DONE" or "IN PROGRESS", and give points distinct shapes (triangle hazard, circle cache, square camp).
- WCAG 3 draft guidance via APCA sets Lc 15 as the absolute minimum for discernible non-text elements, at least 5 px in their smallest dimension — [APCA "Why APCA" (Myndex)](https://www.github.com/Myndex/SAPC-APCA/blob/master/documentation/WhyAPCA.md)
  - Implication for a field crew app: polygon outlines must be at least about 5 px wide with real luminance contrast against satellite imagery, not just a hue difference.
- Accessible palette resources include the EU data.europa.eu guide and the NCEAS colorblind-safe schemes — [data.europa.eu accessible colour palettes](https://data.europa.eu/apps/data-visualisation-guide/accessible-colour-palettes); [NCEAS Colorblind Safe Color Schemes](https://nceas.ucsb.edu/sites/default/files/2022-06/Colorblind%20Safe%20Color%20Schemes.pdf)
  - Implication for a field crew app: choose the map status palette from a vetted CVD-safe set rather than hand-picking.

### Inferences
- [background, not verified this session] The Okabe-Ito 8-color palette is: black #000000, orange #E69F00, sky blue #56B4E9, bluish green #009E73, yellow #F0E442, blue #0072B2, vermillion #D55E00, reddish purple #CC79A7. For status, a blue (#0072B2) vs orange or vermillion pair is far safer than red vs green.
- [background, not verified this session] ColorBrewer's "colorblind safe" filter and Viridis or Cividis suit sequential data such as planting density heatmaps.
- [background, not verified this session] Reserve one color (for example vermillion with a hazard icon) solely for safety meanings so it is never diluted.

### Gaps
- Okabe-Ito hex values and the ColorBrewer and Viridis claims were not verified from primary sources this session (Okabe & Ito 2002, "Color Universal Design").
- No CVD prevalence data was found for Canadian tree-planting crews or for the international and Indigenous populations in them.

## 4. Typography and contrast for outdoor readability (APCA, sizes, SF fonts, numerals, Liquid Glass)

### Takeaway
Bright sun crushes effective contrast, so design above the minimums. Aim for APCA Lc 75–90 for anything read while working, use large and bold type, and keep critical controls and numbers off translucent Liquid Glass surfaces. Liquid Glass betas showed contrast as low as about 1.5:1. It is only mitigated by Reduce Transparency and Increase Contrast, plus the developer's own opaque backgrounds.

### Cited Findings
- APCA Lc thresholds:
  - Lc 90 is preferred for body text (at least 14 px at weight 400).
  - Lc 75 is the minimum for body text (at least 18 px at 400) and "should be considered a minimum for text where readability is important".
  - Lc 60 covers other content text (24 px regular or 16 px bold).
  - Lc 45 covers headlines (36 px regular or 24 px bold) and detailed pictograms.
  - Lc 30 covers placeholder and disabled text.
  - Lc 15 covers non-text elements.
  - Source: [APCA "Why APCA"](https://www.github.com/Myndex/SAPC-APCA/blob/master/documentation/WhyAPCA.md)
  - Implication for a field crew app: tree counts, pay totals and alerts should hit Lc 90. Labels should reach at least Lc 75. Never put readable text in the Lc 30–45 range.
- APCA is perceptually uniform. WCAG 2's ratio overstates contrast for dark colors, so 4.5:1 can be unreadable near black, and WCAG 2 "can't guide dark mode design". APCA is a candidate for WCAG 3 contrast but is not final — [APCA "Why APCA"](https://www.github.com/Myndex/SAPC-APCA/blob/master/documentation/WhyAPCA.md)
  - Implication for a field crew app: check dark-mode palettes with APCA as well as WCAG 2. Passing 4.5:1 does not prove dark-on-dark text is readable.
- Liquid Glass (iOS 26): Infinum's beta testing found some screens at about 1.5:1 contrast, well below 4.5:1. Text fades into background layers, reflections and motion add noise, and blurred backgrounds make it unclear what is interactive. The author notes this was beta software — [Infinum](https://infinum.com/blog/apples-ios-26-liquid-glass-sleek-shiny-and-questionably-accessible/)
  - Implication for a field crew app: put no translucent toolbar over a busy satellite basemap in bright sun. Use opaque, high-contrast surfaces for count entry and alerts.
- Mitigations: Reduce Transparency makes glass frostier and more opaque, Increase Contrast uses black or white and adds borders, and Reduce Motion disables elastic effects. Developer guidance is to keep critical content off blurred backgrounds and test with these settings on. Apple allowed opting out of the new design for about a year — [Infinum](https://infinum.com/blog/apples-ios-26-liquid-glass-sleek-shiny-and-questionably-accessible/); [heise: Apple allows reduction of transparency](https://heise.de/-10445465); [MacRumors how-to](https://www.macrumors.com/how-to/ios-reduce-transparency-liquid-glass-effect/)
  - Implication for a field crew app: test in the field with and without Reduce Transparency and Increase Contrast. Consider an in-app "Sun mode" that forces opaque, max-contrast surfaces whatever the OS settings.
- User criticism of Liquid Glass readability was widespread after the iOS 26 launch, including from visually impaired users — [MacRumors, Sep 2025](https://www.macrumors.com/2025/09/17/ios-26-liquid-glass-critiques/); [Apple Developer Forums thread 811219](https://developer.apple.com/forums/thread/811219)
  - Implication for a field crew app: assume some crew members already find iOS 26 chrome hard to read, and do not add to the problem.

### Inferences
- [background, not verified this session] SF Pro supports tabular (monospaced) figures through `.monospacedDigit()` in SwiftUI, which stops counts from "jiggling" as they change. SF Rounded (`.fontDesign(.rounded)`) is friendlier but no more legible. Distinguish 1/7 and 0/8 at large sizes, and use semibold or bold for numerals read at arm's length.
- [background, not verified this session] Outdoor floor: no field-critical text below 17 pt (iOS Body), with key numbers at 28–34 pt or more.
- An in-app high-contrast "Sun mode" is a reasonable addition but is not documented in any source fetched.

### Gaps
- I found no peer-reviewed measurement of iPhone legibility in direct sunlight with Liquid Glass on the shipping iOS 26.x releases. The Infinum numbers are from betas.
- Apple later added a "Tinted" or clear-vs-tinted Liquid Glass toggle (iOS 26.1). This is reported in press but was not verified this session.

## 5. Plain language and localization (Canadian English and French, Quebec Charter / Bill 96, expansion, icons, units)

### Takeaway
From 1 June 2025, Quebec enterprises with 25 or more employees in Quebec are under francization rules that explicitly cover the language of work tools, including software. All Quebec employers must provide French versions of training and employment-condition documents. If any crew works in Quebec, ship full Canadian-French UI, help and training at parity with English.

### Cited Findings
- Francization applies to businesses with 25 or more employees in Quebec from 1 June 2025. The assessment must report on "the language used in work tools, such as software, databases, and IT systems". Francization programs must ensure "work documents and tools are available in French, including … IT platforms". All Quebec employers must provide French versions of training materials and employment-condition documents, and where an English version exists the French must be "equally comprehensive and accessible" — [McCarthy Tétrault](https://www.mccarthy.ca/en/insights/blogs/canadian-employer-advisor/employer-obligations-under-charter-french-language-coming-force-june-1-2025)
  - Implication for a field crew app: French must be complete, not partial. That covers onboarding, help, safety content and pay or earnings explanations, plus any exported documents.
- DLA Piper describes the June 2025 product rules: all inscriptions on products sold in Quebec must be in French with no other language more prominent, and safety-related product information must always be in French. It also states the 25-employee threshold, with slightly inconsistent wording ("25 or more" vs "more than 25") — [DLA Piper, June 2025](https://www.dlapiper.com/en/insights/publications/2025/06/quebecs-language-laws-changed-this-week)
  - Implication for a field crew app: if the app is sold or licensed to Quebec contractors, French should be at least as prominent as English. Safety alerts must always be available in French.
- Other secondary summaries of the 2025 rules — [Éducaloi](https://educaloi.qc.ca/en/legal-news/language-rights-new-rules-for-enterprises-in-quebec/); [BCF](https://www.bcf.ca/en/thought-leadership/case-studies/the-charter-of-the-french-language-new-obligations-as-of-june-2025/); [SHRM](https://www.shrm.org/topics-tools/employment-law-compliance/french-language-at-work-quebec-duties-small-employers)
  - Implication for a field crew app: get Quebec counsel to confirm. These are law-firm summaries, not OQLF primary text.
- COGA pattern "Use Familiar Metrics and Units" — [W3C COGA Making Content Usable](https://www.w3.org/TR/coga-usable)
  - Implication for a field crew app: use the metric units crews already use (hectares, metres, trees per bag, cents per tree) and follow locale number formatting.

### Inferences
- [background, not verified this session] French UI strings typically run about 15–30% longer than English, so SwiftUI layouts must tolerate expansion. Test with the pseudo-language "Double-Length Pseudolanguage" in Xcode.
- [background, not verified this session] Canadian French number formatting uses a comma decimal and a space as thousands separator ("1 234,5"), with "$" after the number ("12,50 $"). Use `Locale(identifier: "fr_CA")` and FormatStyle, never string concatenation. This directly affects pay-linked numbers.
- [background, not verified this session] NN/g research has repeatedly found icon-only controls ambiguous except for a few universal icons, and recommends visible text labels with icons. For international workers with mixed English and French ability, icon plus short label beats either alone.

### Gaps
- I did not reach the OQLF primary text on software. The specific rule that software must be available in French when a French version exists (Charter art. 52.1 / 205-era rules) was not verified this session.
- No sourced string-expansion statistic or NN/g icon-label study was fetched.

## 6. Cognitive accessibility under fatigue and stress (COGA, error tolerance)

### Takeaway
W3C COGA's eight objectives map closely onto exhausted planters entering pay-affecting numbers. Prevent mistakes, make undo easy, don't depend on memory, avoid timeouts and data loss, and keep controls from moving. COGA explicitly names cognitive fatigue in multi-step processes as a source of errors.

### Cited Findings
- COGA's 8 objectives — [W3C COGA](https://www.w3.org/TR/coga-usable):
  1. Help users understand what things are and how to use them
  2. Help users find what they need
  3. Use clear content
  4. Help users avoid and recover from mistakes
  5. Help users stay focused
  6. Don't depend on memory
  7. Provide help and support
  8. Support adaptation and personalization
  - Implication for a field crew app: use these objectives as heuristic-review categories in design critiques.
- COGA states that "Many groups may struggle with cognitive fatigue when completing complex, multi-stage processes", and that inconsistent designs make users "become tired and make more mistakes". It includes the user story "I need to avoid and recover from mental fatigue" — [W3C COGA](https://www.w3.org/TR/coga-usable)
  - Implication for a field crew app: end-of-day tally entry should be a single, consistent, short flow, the same every day.
- Error-related patterns: "Design Forms to Prevent Mistakes", "Make it Easy to Undo Form Errors", "Let Users Go Back", "Ensure Controls and Content Do Not Move Unexpectedly", "Accept different input formats", "Provide Feedback" — [W3C COGA](https://www.w3.org/TR/coga-usable)
  - Implication for a field crew app:
    - Show plausibility checks ("You logged 9,000 trees — typical is 1,500–3,500. Confirm?").
    - Provide an undo toast after each bag logged.
    - Keep map controls from reflowing when the GPS fix updates.
- Memory and time patterns: "Do Not Rely on Users Calculations or Memorizing Information" and "Avoid Data Loss and 'Timeouts'" — [W3C COGA](https://www.w3.org/TR/coga-usable)
  - Implication for a field crew app: the app should calculate earnings (trees × rate) and remaining bag targets. Autosave every keystroke offline and never time out a draft.
- "Use Clear Visible Labels" and "Use Icons that Help the User" — [W3C COGA](https://www.w3.org/TR/coga-usable)
  - Implication for a field crew app: keep labels visible permanently, not as placeholder text that disappears when typing starts.

### Inferences
- Safety alerts need to work for someone at their cognitive low point. That means one action per alert, a plain verb ("Move to road. Bear reported 200 m north."), plus haptic and sound, which do not depend on reading in glare.

### Gaps
- No HCI study was found that specifically measures how physical exhaustion or cold affects touchscreen error rates. NASA-TLX and fatigue literature were not fetched.

## 7. Validating frictionless UX: methods, sample sizes, metrics, instrumentation, beta

### Takeaway
Combine three layers:
- Realistic lab or simulated-context tests, which are cheap and find most problems.
- Targeted in-situ field sessions plus diary or check-in studies, for context-specific issues and adoption.
- Instrumented TestFlight betas measured with HEART and Goals-Signals-Metrics.

Benchmark task time and errors against the current paper tally workflow. Use SEQ per task and SUS or UMUX-Lite per study, with known averages (SUS 68, SEQ 5.5, UX-Lite about 71).

### Cited Findings
- Kjeldskov et al. (Mobile HCI 2004), "Is it worth the hassle?":
  - The lab found 36 usability problems and the field found 23, out of 37 total. Fourteen were lab-only and only one was field-only.
  - The lab took 34 person-hours and the field 65.
  - They concluded field evaluation added "little added value" over a realistic lab with context and mobility, and that field studies are better for early design insight.
  - Source: [Kjeldskov & Skov 2014 retrospective](https://vbn.aau.dk/ws/files/201676914/Kjeldskov_C80.pdf)
  - Implication for a field crew app: run most iteration in a "simulated cut block" with gloves, a bright lamp or outdoor shade-free test, a spray bottle and post-exercise fatigue. Save scarce real-camp days for things only the field reveals (GPS, offline sync, social use).
- Counterpoint: Nielsen, Overgaard, Pedersen, Stage et al., "It's worth the hassle! The added value of evaluating the usability of mobile systems in the field" (NordiCHI 2006), reported that field evaluation does add value. I could not retrieve the full text — [DOI 10.1145/1182475.1182504](https://www.doi.org/10.1145/1182475.1182504); [Kjeldskov & Skov retrospective "Was it worth the hassle? Ten years of mobile HCI research discussions"](https://vbn.aau.dk/da/publications/was-it-worth-the-hassle-ten-years-of-mobile-hci-research-discussi)
  - Implication for a field crew app: the literature is split, so plan at least one real-block round per major release.
- Sample size: Faulkner (2003), "Beyond the five-user assumption", Behavior Research Methods, argues for larger samples than 5 because problem discovery varies widely between individual 5-user sets. I could not retrieve the abstract figures this session — [PubMed 14587545](https://pubmed.ncbi.nlm.nih.gov/14587545/); [DOI](https://doi.org/10.3758%2fBF03195514)
  - Implication for a field crew app: use 5–8 per iterative round per user segment (rookie or veteran, EN or FR, gloved), and 15–20 or more for any benchmark you want to compare quantitatively against paper.
- Benchmarks:
  - Historical SUS average is 68.
  - SEQ (single ease question, 7-point) averages 5.5 across hundreds of tasks. Above 6.3 is the top 10% and below 4 is bad.
  - UX-Lite (the successor to UMUX-Lite) averages about 71. It runs about 3 points higher than SUS when both are collected, and estimates SUS about 98% accurately.
  - Average task completion is 78%, from 1,189 tasks in 115 tests.
  - Task times are skewed, so transform them (log) before averaging or building confidence intervals.
  - Source: [MeasuringU, "Get comfortable with four UX metrics"](https://measuringu.com/get-comfortable-with-four-ux-metrics/); [MeasuringU UX-Lite grading scales](https://measuringu.com/grading-scales-for-the-ux-lite)
  - Implication for a field crew app: set targets such as SEQ ≥ 6.3 and over 95% success on "log a bag" (pay-critical, so well above the 78% average), with SUS or UX-Lite above 80. Report geometric-mean task times.
- HEART (Rodden, Hutchinson & Fu, CHI 2010) has five categories: Happiness, Engagement, Adoption, Retention and Task success. Its Goals → Signals → Metrics process says to "choose signals that are sensitive and specific to the goal" and normalize raw counts, which "go up as your user base grows", reporting engagement per user — [Rodden et al. 2010 (PDF)](https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/36299.pdf); [Google Research page](https://research.google/pubs/measuring-the-user-experience-on-a-large-scale-user-centered-metrics-for-web-applications/)
  - Implication for a field crew app: example goal "logging a bag is effortless". Signals are entry time and edits or undos after entry. Metrics are median seconds per log and the percentage of logs corrected within 10 minutes, per planter-day.
- An arXiv paper (2026) offers a recent example of a quantitative UX evaluation framework combining standardized metrics — [arXiv 2606.21663](https://arxiv.org/pdf/2606.21663)
  - Implication for a field crew app: this is a minor reference. I did not review it in depth.

### Inferences
[background, not verified this session]
- **Methods:**
  - Contextual inquiry in camp and block before design, to observe the paper tally card and the foreman's checking process.
  - Paper or Figma prototypes tested outdoors on the actual device in sun.
  - Wizard-of-Oz for features like voice entry or automatic bag counting before building them.
  - Diary or experience-sampling studies over a 1–2 week shift, with short in-app prompts at end of day to capture fatigue-time friction.
- **Workload:** NASA-TLX (Hart & Staveland 1988) has six subscales: mental, physical and temporal demand, performance, effort and frustration. The Raw-TLX variant (unweighted) is common. Compare app vs paper workload at end of shift.
- **Friction instrumentation:**
  - Rage taps (3 or more taps in under about 1 s in one region).
  - Dead taps on non-interactive elements.
  - Back-and-forth navigation loops.
  - Flow abandonment (started log with no save).
  - Undo and correction rate.
  - Time from app open to first log.
  - Offline-sync failure and retry counts.
  - VoiceOver and Dynamic Type usage share.
  - Log locally and upload when connected, with privacy-respecting consent.
- **Paper benchmark:** time-and-motion comparison of tally entry, pay-reconciliation error rate (disputed counts per week) and foreman verification time.
- **TestFlight:** up to 10,000 external testers. External builds need Beta App Review, builds expire after 90 days, and in-app screenshot feedback is available. Run cohort-based betas (one crew per build) and ship builds before crews leave connectivity.

### Gaps
- Faulkner's exact percentages were not retrieved. In the paper, 5-user samples found an average of about 85% of problems but as low as about 55% in the worst sets, while 10 users found 95% or more. This is from background knowledge and must be verified.
- NASA-TLX primary literature, rage-tap definitions and TestFlight limits were not fetched this session.
- No published usability study of tree-planting or silviculture tally apps was found (not searched in depth). Forestry field-data apps could be a useful analogue for the report writer to note as missing.
