# UX patterns: field data entry, draft/publish versioning, alert design, lone-worker and fleet dashboards (for a tree-planting crew app)

Scope note: research done 2026-12-11 under a limit of about 20 tool calls. Primary sources were fetched for: WorkSafeBC G4.21, the Apple HIG on notifications, ISA-18.2/EEMUA benchmarks (Emerson), an ICU alarm study (PMC), NN/g (confirmation dialogs, input steppers), a mobile numeric-entry RCT (JMIR), Blackline Safety docs, high-performance HMI (Automation.com), Google Docs version history, and Figma branch review. Several named products were not fetched; they are listed under Gaps. Every finding has an "Implication" line for the field crew app.

## (a) Fast, error-resistant numeric and event data entry in the field

### Takeaway
For entering exact numbers on a smartphone, a large numeric keypad is fastest and about as accurate as a stepper. A stepper suits values that cluster around one common default. So the best pattern for bag-ups is a pre-filled default ("your usual bag-up") that can be nudged with +/- or retyped. Safeguards should come from undo and an append-only correction log, not from routine "Are you sure?" dialogs, which people learn to click through.

### Cited Findings
- **Randomized crossover trial of six mobile number-entry methods** (Ehrler et al., JMIR Human Factors 2015). 146 hospital caregivers each entered 54 vital-sign values. The numeric keyboard was fastest at a mean of 3.41 s, against 6.02 s for the stepper, 6.9 s for the wheel, 8.6 s for columns and 10.5 s for handwriting recognition. Accuracy was 96.3-99.3% for the keyboard and 97.9-98.4% for the stepper, but only 81.5-86.8% for handwriting. Across all interfaces, error rates ranged from 0.7% to 18.5%. The authors found that deterministic inputs were faster, and that interfaces without immediate feedback or easy correction produced more errors. Caveats: a controlled setting, three value types, and some authors developed the software. — [Ehrler et al., JMIR Hum Factors 2015 (PMC4802909)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4802909)
  - Implication for a field crew app: use a big custom numeric keypad as the main way to enter tally counts, because they vary widely (e.g., 1,850 vs 2,400). Never use sliders or handwriting.
- **NN/g on steppers.** Steppers "work well for fields that have one commonly entered value" with small deviations. They are a poor fit when "there is a lot of variability in the range of values" or when large changes are likely, because "Too much clicking and tapping can be irritating." NN/g recommends setting the default to the most frequent value, showing the step size and unit, showing min/max limits (for example, graying out + at the limit), and using large, horizontally laid-out +/- buttons on mobile. It also suggests combining a stepper with a typeable field and long-press for faster changes. — [NN/g, Input Steppers](https://www.nngroup.com/articles/input-steppers/?lm=modes&pt=article)
  - Implication for a field crew app: show the bag-up as a typeable number pre-filled with that planter's usual amount (e.g., the last value used for that species/cache), with +/- buttons that step by one bundle (say, 20 or 25 trees) rather than one tree.
- **NN/g on confirmation dialogs.** "Do not use confirmation dialogs for routine actions." Overuse makes people stop reading: "if you cry wolf too many times, people will stop paying attention." Generic "Are you sure?" prompts get automatic yeses. NN/g says to "go to great lengths to provide undo" and, where a confirmation is warranted, to restate specifics (item names, counts) and label buttons with their outcome (e.g., "Delete file" / "Keep file") rather than Yes/No. — [NN/g, Confirmation Dialogs](https://www.nngroup.com/articles/confirmation-dialog/)
  - Implication for a field crew app: save a bag-up with one tap and show a toast with "Undo" and the exact values ("Bagged 400 spruce from Cache B"). Keep confirmations for rare, high-stakes actions, such as submitting the day's tally for pay or deleting a piece. Those confirmations should restate the totals.

### Inferences
- Pay disputes are the main risk, so each log entry should be append-only: an edit becomes a new "correction" event that references the original and records who and when, rather than overwriting. This follows from NN/g's preference for recoverability over prevention, and from WorkSafeBC's emphasis on documentation (see section d). I did not find a single UX source on append-only logs in consumer apps.
- The finding that deterministic input with immediate feedback reduces errors (Ehrler) supports echoing the entered value large on screen, and a running daily total, right after each entry.
- Range sanity checks, such as a soft warning when a bag-up is three times the planter's usual or exceeds the cache's remaining stock, apply the NN/g min/max guidance without adding a modal to every entry.

### Gaps
- I did not fetch documentation on how hunting/fishing logs, warehouse picking, inventory scanning or sports-scoring apps handle rapid counting, so there are no cited specifics on tap-to-increment counters, scan confirmation or voice entry.
- I found no peer-reviewed source on error rates for "smart default" pre-fills versus blank fields on mobile; the main risk is accepting a pre-fill without checking it. This remains an open question.
- I found no source on glove use or wet-screen touch targets for outdoor entry.

## (b) Making a git-like draft/review/publish workflow understandable to non-technical users

### Takeaway
Mainstream tools hide git concepts behind a few plain ideas: a version that is live (Shopify uses "live theme"), a private working copy (draft or branch), a review of the changes grouped by item with a whole-change approve or suggest decision (Figma), named versions that can be restored (Google Docs), and a lightweight "changed since you last looked" marker for recipients (the Google Docs blue dot). The crew app should copy these terms rather than invent new ones.

### Cited Findings
- **Google Docs version history.** Hovering over "Last edit" shows who last edited and when. "If there is a blue dot on the Last edit icon, that means someone updated the file since you last viewed it." You can open earlier versions, "Restore this version," "Make a copy," and "Name this version," with a limit of 40 named versions per document (15 in Sheets) and an "Only show named versions" filter. Sheets hides unchanged rows by default, with a "Show unmodified rows" option. — [Google Docs Help, Find what's changed in a file](https://support.google.com/docs/answer/190843)
  - Implication for a field crew app: give planters an unread-change dot on the plan tab when a new version is published, and show only the rows that changed (their piece, cache or count), with "show everything" as an option.
- **Figma branch review.** Changes are listed by component or layer, grouped by page, and each can be viewed "side by side or as an overlay." Reviewers choose "Approve" or "Suggest changes," and the branch gets an "Approved" or "Changes suggested" badge. You cannot approve some changes and reject others. Only users with edit access to the main file can merge, and only once the branch is approved. — [Figma Help, Review branch changes](https://help.figma.com/hc/en-us/articles/5693123873687)
  - Implication for a field crew app: group the crew boss's pre-publish diff by real-world object ("Cache B: 2,000 → 1,600 trees"; "Piece 7: reassigned from Sam to Jo") and make publishing one decision for the whole set, with per-item revert as the escape hatch.
- Figma forum users have asked for it to be "easier to see what was updated in branch review." This is user-reported friction, not research. — [Figma Forum thread](https://forum.figma.com/suggest-a-feature-11/need-to-make-it-easier-to-see-what-was-updated-in-branch-review-17538)
  - Implication for a field crew app: lead the diff with a one-sentence summary ("3 changes: 1 cache count, 2 reassignments") before the detail, because even designers struggle with lists of changed layers.

### Inferences
- Suggested plain-language vocabulary: "Live plan (v12)" for what planters see; "Your draft" or "Unpublished changes" for the crew boss's working copy; "Review changes" and then "Publish v13 to crew." Avoid "commit," "merge" and "branch." Shopify's "live theme" versus draft themes is a well-known precedent for "live" versus "draft" (I saw it in the help-page titles but did not fetch the page).
- Mid-day quick changes: offer a "Quick change" that publishes one edit at once as a new numbered version. It still produces a one-line diff and the planter-side unread dot, so the version history stays complete.
- Recipients need "what changed for you" (only items touching that planter's piece or cache) rather than the full changelog, following the pattern of Sheets hiding unmodified rows.

### Gaps
- I did not fetch or verify: Google Docs suggestion mode, Word Track Changes, Notion page history, Apple Notes collaboration, Abstract (sunset status unknown), Shopify theme publishing details, the WordPress or Contentful draft/publish states, or Airtable record history.
- I found no HCI papers on how well non-programmers understand diff visualizations, or on version control for non-programmers. That evidence base is uncited here.

## (c) Notification and alert design that avoids alarm fatigue

### Takeaway
Both healthcare and process industries show that most alarms are false or not actionable, and that every false alarm erodes trust. The fixes are to annunciate only conditions that need a response, use a few severity tiers with most alerts low priority, cap alert rates, suppress chattering, and make the delivery channel match real urgency. On iOS that means Time Sensitive for "act within the hour" and Critical (an entitlement) only for genuine safety events.

### Cited Findings
- **ICU arrhythmia alarms.** In a 31-day study across 5 adult ICUs (461 patients), 89.5% of 12,671 annotated arrhythmia alarms were false (11,345). Two patients generated about 55% of all alarms, and 73% of false alarms had good signal quality. The paper defines alarm fatigue as sensory overload leading to desensitization and missed alarms, and argues that credibility drops with each false alarm (citing Breznitz). It notes that The Joint Commission made alarm management a National Patient Safety Goal, and recommends tailoring thresholds to the individual, reassessing whether monitoring is needed, and better algorithms. — [Drew et al. / PMC5403122](https://pmc.ncbi.nlm.nih.gov/articles/PMC5403122)
  - Implication for a field crew app: make "inactive too long" thresholds configurable per planter or task (e.g., longer while on a lunch break or at the cache), and track how many alerts the crew boss dismisses as false, so noisy tags or settings can be found and fixed.
- **ISA-18.2 / EEMUA 191 benchmarks.** ISA-18.2 defines an alarm as an indication that an abnormal condition requires a timely operator response. Benchmarks per operator:
  - Rate: under 12 alarms/hour as the target and above 18 as the action limit; 1-2 per 10 minutes as the target and above 3 as the action limit.
  - Flood: more than 10 new alarms in 10 minutes. Target time in flood is under 1%.
  - Priority mix: about 80% low, 15% medium and 5% high.
  - Chattering: 3 or more activations in 1 minute, with a target of zero.
  - Stale: active for more than 24 hours.
  - Source: [Emerson, Alarm Management by the Numbers](https://d1-live.emerson.com/documents/automation/article-alarm-management-by-numbers-deltav-en-38292.pdf)
  - Implication for a field crew app: treat low cache stock as a low-priority, batched, in-app item. Reserve high priority for inactivity or SOS. Debounce or latch inactivity alerts so a planter who moves in and out of the threshold does not "chatter," and budget the crew boss's interruptions to a few per hour.
- **Apple HIG on interruption levels.** There are four:
  - Passive: "view at their leisure."
  - Active: the default.
  - Time Sensitive: "requires their immediate attention." It breaks through Focus and scheduled summaries but not the Ring/Silent switch. Use it only for events "happening now or will happen within an hour."
  - Critical: "urgent information about health and safety." It also overrides the Ring/Silent switch and requires an Apple entitlement. Such notifications "are extremely rare."
  - Apple advises building trust "by accurately representing the urgency," and notes that iOS periodically lets users turn Time Sensitive off for an app.
  - Source: [Apple HIG, Managing notifications](https://developer.apple.com/design/human-interface-guidelines/managing-notifications.md)
  - Implication for a field crew app:
    - Planned mapping: published plan changes are Active, low cache stock is Passive or Active, an unacknowledged inactivity alert is Time Sensitive, and SOS or confirmed no-response escalation is Critical.
    - Apply for the Critical Alerts entitlement early, because without it the crew boss's phone on silent will not ring.
    - Never use Time Sensitive for routine messages, or the crew boss may switch it off.

### Inferences
- Every alert should name the person, place and action ("Jo: no movement for 20 min near Piece 7. Tap to call or mark OK"). That follows ISA-18.2's rule that an alarm must require a response.
- Acknowledgment should be explicit and logged (who acknowledged and when). An unacknowledged high-priority alert should escalate (re-notify, then notify a second contact), following the Blackline pattern in section (d).

### Gaps
- I did not fetch the Joint Commission Sentinel Event Alert #50 or the AAMI alarm summit documents directly; the NPSG claim comes from the PMC paper.
- I did not verify Apple's current criteria for granting the Critical Alerts entitlement, or whether a workplace safety app qualifies. This needs checking against Apple's entitlement request page.
- I did not verify the 72-99% false-alarm range often cited from Sendelbach and Funk.

## (d) Lone-worker safety and IoT/fleet dashboards

### Takeaway
BC law requires a written check-in procedure with risk-based intervals, a designated contact who records results, a missed-check rescue plan, and an end-of-shift check. Electronic devices are acceptable if they record check-ins and trigger a response. Commercial devices (Blackline) use a staged design: detect no-motion, warn the worker with a low-urgency alert they can cancel, escalate to high urgency, then alert responders. Dashboards should follow high-performance HMI practice: muted grays for normal, color only for abnormal, and values shown against their normal range.

### Cited Findings
- **WorkSafeBC Guideline G4.21** (issued February 2008, preliminary revision April 2008):
  - "The employer must develop and implement a written procedure for checking the well-being of a worker."
  - "A person must be designated to establish contact with the worker at predetermined intervals," and that person must record the results.
  - Intervals are set with the worker and the joint committee or H&S representative. "High risk activities require shorter time intervals between checks."
  - The procedure must cover "the procedure to follow in case the worker cannot be contacted, including provisions for emergency rescue."
  - "In addition to checks at regular intervals, a check at the end of the work shift must be done."
  - Electronic or automatic devices (including "person down" and panic alarms) are acceptable if they signal at intervals and trigger a response on a missed signal. The employer must "ensure there is the appropriate documentation of check-ins."
  - Source: [WorkSafeBC G4.21 via BCPSEA PDF](https://bcpsea.bc.ca/wp-content/uploads/documents/Publications-HealthSafetyWellDocs/ohs2008-05-revguideline.pdf); current regulation index: [WorkSafeBC OHS Guidelines Part 4](https://www.worksafebc.com/en/law-policy/occupational-health-safety/searchable-ohs-regulation/ohs-guidelines/guidelines-part-04)
  - Implication for a field crew app: the LoRa safety feature can support a compliant check-in procedure only if it (1) logs each check-in or OK signal with a timestamp, (2) has a configurable interval per risk level, (3) names the designated responder, (4) has a written escalation path, and (5) includes an end-of-shift "everyone out" roll call. It should be positioned as a tool within the employer's written procedure, not as the procedure itself.
- **Blackline Safety G7/G8 no-motion and fall detection.**
  - No-motion uses an accelerometer and gyroscope. After the configured no-motion period, the device "will issue a low-urgency notification."
  - If that is not acknowledged, it escalates to high urgency. If that is not acknowledged either, designated responders are alerted.
  - Admins set the no-motion period and movement sensitivity per configuration profile: sedentary work gets a longer period and lower sensitivity, active work a shorter period and higher sensitivity.
  - Fall detection ignores purely vertical or purely horizontal impacts to reduce false alarms, such as jumping off machinery.
  - The page gives no default values.
  - Source: [Blackline Help, Fall Detection and No Motion Explained](https://help.blacklinesafety.com/en/g7/product-documentation/g7-support-articles/fall-detection-and-no-motion---explained/fall-detection-and-no-motion---explained)
  - Implication for a field crew app: alert the planter first, with a tag buzz or phone prompt ("Are you OK? Tap or move to cancel"), and alert the crew boss only if there is no response. This makes most false inactivity alerts self-cancelling. Tune the period to the work type, because planting involves frequent motion while breaks do not.
- **High-performance HMI principles.**
  - "Bright colors are used to draw attention to abnormal situations, not show normal ones."
  - Use gray, muted backgrounds, and never reuse alarm colors for other meanings (e.g., red for "off").
  - Combine shape, color and text for alarms rather than relying on color alone.
  - Show values against their desirable range, using analog indicators with normal and alarm bands.
  - Use a four-level display hierarchy (Level 1 overview, then unit, detail and diagnostic). A 2009 EPRI simulator test reported "significantly-improved operator performance" (qualitative, no percentages given).
  - Source: [Automation.com / ISA, The High Performance HMI](https://www.automation.com/article/the-high-performance-hmi)
  - Implication for a field crew app:
    - Make the crew boss's map and list neutral gray for planters who are OK. Color only planters with an inactive, low-battery or stale "last seen" status, and caches below threshold.
    - Use an icon and text as well as color, because the screen will be read in sunlight and some users are color-blind.
    - Show cache stock as a bar against its reorder line.

### Inferences
- **Exception-first dashboard:** the top of the crew boss's screen should be a short "Needs attention" list, sorted by severity. Below it, a compact "All OK (14)" collapsed row, then the gray map. This corresponds to Level 1 in the HMI hierarchy.
- **Device health:** "last seen X min ago" is the critical field for LoRa tags, because a dead battery or out-of-range tag looks like an inactive worker. The UI should distinguish "no movement reported" from "no signal," and route them as different alert types and priorities. This is an inference from the Blackline separation of alert types and from ISA's rule that an alarm must be actionable.

### Gaps
- I did not fetch SafetyLine, Ok Alone, Garmin inReach SOS, Zoleo or Apple Emergency SOS via satellite documentation, so there are no cited specifics on check-in timer UX, SOS confirmation countdowns or monitoring-centre escalation for those products.
- I did not fetch the current WorkSafeBC regulation text for sections 4.20.1-4.23, or check for any post-2008 revisions to G4.21. The quoted guideline is the 2008 version hosted by BCPSEA, and it should be checked against the live WorkSafeBC page.
- I found no fleet/IoT dashboard UX source (e.g., Samsara, Geotab) on how they display battery, signal or last-seen status.
- The ASM Consortium's own quantitative study results were not retrieved; the Honeywell-hosted white paper on gray backgrounds was found but not read.
