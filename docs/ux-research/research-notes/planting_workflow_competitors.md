# Canadian Tree-Planting Crew Workflow and Competing Software

Research note (Dec 11, 2026). IMPORTANT CAVEAT FOR THE REPORT WRITER: the shared WebFetch budget for this session ran out after 4 successful page fetches (shared across parallel agents; the proxy refused further fetches and said not to retry in a loop). Full-text findings below come only from: planterpro.app, the Tree Tracker Pro App Store listing, and the BC Government silviculture-workers employment-standards page. Several other sources were found via search (titles/URLs only, contents NOT read) and are listed as "located, not read" so a follow-up pass can fetch them. Training-knowledge items that I could not verify are kept in Gaps and marked "unverified" — do not present them as sourced facts.

Source-type legend: [Primary-official] = government/regulator; [Vendor] = product's own marketing/listing (secondary, self-interested); [First-hand] = planter/crew boss account; [Located, not read] = URL found in search, content not retrieved.

## 1. Crew structure and roles (BC, AB, ON, QC); crew sizes; who does what daily and the night before

### Takeaway
I could not retrieve first-hand role descriptions. The one sourced signal is that a contractor's in-house app (Integrity Reforestation's Tree Tracker Pro) models five distinct roles — supervisor, crew boss, tree deliverer, planter, quality assessor. That is a useful role list for permissions and screens.

### Cited Findings
- Tree Tracker Pro (Integrity Reforestation's official app) has "role-specific dashboards" for supervisors, crew bosses, tree deliverers, planters and quality assessors. — [Vendor: App Store listing](https://apps.apple.com/us/app/tree-tracker-pro/id6745031900)
  - Implication for a field crew app: plan for at least 5 roles. "Tree deliverer" (the person who runs trees to caches) and "quality assessor/checker" each need their own lightweight views, not just planter vs crew boss.
- Planter Pro's paid tiers target "foremen, supervisors and project managers" (Crew Boss tier), and Camp tier offers "unlimited foreman accounts". "Foreman" and "crew boss" are used interchangeably. — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: the UI copy should accept both "crew boss" and "foreman". The hierarchy is planter → crew boss/foreman → supervisor/PM → camp/company.
- Located, not read: Integrity Reforestation FAQ ([link](https://www.integrity-reforestation.com/pages/tree-planting-faq)); "About Planting in Ontario" ([link](https://www.tree-planter.com/about-planting-in-ontario/)); BC Forest Service planting Project Management chapter ([link](https://www.for.gov.bc.ca/hfp/publications/00099/Planting/3-PrjMng-06.htm)); Summit Reforestation planter handbook ([link](https://www.summitplanting.com/uploads/9/9/5/3/9953111/summit_planters_handbook.pdf)); FPAC intern piece "Why are there 690,000 trees in this trailer?" ([link](https://www.fpac.ca/posts/why-are-there-690-000-trees-in-this-trailer-a-tree-plant-101-fpac-2021-green-dream-internship-program)).

### Inferences
- Because a contractor built a dedicated "tree deliverer" role, stock logistics (getting boxes from the reefer to the caches) is probably a recognised job worth tracking. That fits the product's "crew boss plans caches" scope.

### Gaps
- Typical crew sizes per province, and how the crew boss / supervisor / checker split differs between BC, AB, ON and QC: not retrieved. Unverified training knowledge: crews of roughly 8–15 planters per crew boss. BC is often truck-access, with some heli/boat on the coast. Ontario and Quebec often run large camps with high-volume, lower-price land.
- What the crew boss does the night before (reading the block map, planning cache locations, splitting land into pieces, ordering trees): unverified; not retrieved.
- Cook and camp-staff roles: not retrieved.

## 2. Caches, pieces, flagging, box/bundle counts, species, spacing/density, quality plots, and vocabulary

### Takeaway
None of the workflow-mechanics sources could be read. The strongest pointers to fill this are the BC FS 704 Planting Quality Inspection guide, replant.ca's dictionary, the Replant "Section 16: Spacing, Density & Excess" thread, and the 2026 edition of "Step By Step: A Tree Planter's Handbook". Competing apps model "bag-ups" as the main unit you log.

### Cited Findings
- Planter Pro's core interaction is "one-click logging of bag-ups", "designed for speed". — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: the bag-up is the planter's natural logging unit. Logging must be one tap, possibly with a preset bag-up size, and not ask for typed tree counts.
- Tree Tracker Pro records "trees planted, deliveries made, and quality inspections" and captures geolocation to "map planting progress across project sites". — [Vendor: App Store](https://apps.apple.com/us/app/tree-tracker-pro/id6745031900)
  - Implication: deliveries (to caches), plantings, and quality inspections are three linked record types. Deliveries minus planted, minus what is left in the cache, gives the reconciliation figure.
- BC daily records must capture "trees planted ... unit price" for each employee, which means the price per tree depends on the land/piece. — [Primary-official: BC Gov](https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/hiring/silviculture-workers)
  - Implication: every tally line needs a price attached (from the block or piece), not just a count.
- Located, not read: replant.ca Dictionary of Terms ([link](https://www.replant.ca/dictionary.html)); BC "Planting Quality Inspection Guide to Completing the FS 704" ([link](https://www2.gov.bc.ca/assets/gov/farming-natural-resources-and-industry/forestry/silviculture/tree-planting/plantingqualityinspecting.pdf)); Replant "Section 16: Spacing, Density & Excess" ([link](http://www.replant.ca/phpBB3/viewtopic.php?t=66395)); Step By Step handbook chapters on productivity ([link](https://www.canadiantreeplanting.ca/stepbystep/productivity.pdf)) and additional techniques ([link](https://www.canadiantreeplanting.ca/stepbystep/additionaltechniques.pdf)); "Let's talk about stashing" by The Cache ([link](https://www.cachelife.ca/post/let-s-talk-about-stashing)); Summit planter training guide (fetch failed at the site: [link](http://www.summitplanting.com/uploads/9/9/5/3/9953111/planter_training_guide.pdf)).

### Inferences
- The fact that a "stashing" article exists (stashing means hiding or dumping trees instead of planting them) suggests the industry worries about trees going missing between delivery and planting. Box-delivered versus planted reconciliation is therefore a real control need, not a nice-to-have. This is inferred from the title only.

### Gaps
- Exact trees per box/bundle by stock type, quality-plot procedure, pass thresholds, and how plot failures affect pay: not retrieved. Unverified training knowledge, to check against FS 704:
  - BC quality is assessed with fixed-radius plots, where checkers count plantable spots and acceptable trees against the prescription.
  - Stock comes in boxes holding multiple bundles. Count per box varies by stock type, roughly a few hundred.
  - Common vocabulary: cache, bag-up, piece, land, flagging/flag line, screef, microsite, highball (very high one-day count), creamy (easy ground), slash, J-root, plot/checker, stashing, density (stems/ha), inter-tree spacing.

## 3. How tallies are recorded and disputed; pay computation; minimum-wage top-up; camp deductions; dispute causes

### Takeaway
BC rules are concrete and should be built into the reconciliation logic:
- Piece rates must be stated in advance.
- Pay must reach minimum wage for all hours worked, counted camp-to-camp, with no averaging across pay periods.
- Camp-cost deductions are capped at $25/day and need written agreement.
- Daily records of trees, price, hours and camp costs should be signed off by both sides each pay period.
- Over-count adjustments are allowed only with proof, and never group-based.

These rules point straight at app features (sign-off, audit trail, hours capture). Competitors are selling payroll accuracy and catching underpayment.

### Cited Findings (BC — all from [Primary-official: BC Gov silviculture workers page](https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/hiring/silviculture-workers))
- "The piece rate is per tree, block or hectare planted and must be stated in advance."
  - Implication: the crew boss publishes the plan with a price per piece before work starts, and the planter can see it. That gives a timestamped record of "price stated in advance".
- "Wages earned by silviculture workers who are paid a piece rate must equal at least minimum wage for all hours worked." The employer must top up any shortfall, and earnings above minimum in a different pay period cannot offset it.
  - Implication: the earnings view should show "piece earnings vs minimum-wage floor" for each pay period and flag days or periods that need top-up. This needs captured hours.
- "The work day starts when workers leave the camp or pick-up point and ends when they return."
  - Implication: hours worked means truck-out to truck-in, not time in the block. The app should log the crew departure and return times, ideally the crew boss with one tap for everyone.
- Workers must not work more than 5 hours in a row without a 30-minute break. The break is paid if they must stay available.
  - Implication: an optional break reminder or log helps compliance.
- Overtime: over 8 hours/day on piece rate pays the greater of the regular piece rate or 1.5x minimum wage. Over 12 hours pays double the piece rate. Work outside scheduled hours or on a day off pays 1.5x.
  - Implication: the earnings engine needs day length and schedule awareness, not just trees × price.
- Pay at least twice a month, with no pay period over 16 days, and a pay stub each period.
  - Implication: reconciliation should roll up by pay period (≤16 days), not only by day or season.
- Employers must record, for each employee daily: trees planted, unit price, total hours, and daily camp costs. "Each pay period, both the employee and the employer should sign off on the daily records."
  - Implication: a two-party digital sign-off (planter confirms the crew boss's daily tally, both sign each period) maps directly onto the regulation. This is a strong compliance selling point to contractors.
- Camp-cost deduction: up to $25/day (or the actual cost of a motel room) with written employee agreement. GST on these is shown separately. Deductions for business costs or damage are not allowed.
  - Implication: earnings should be "gross piece pay − camp costs (capped at $25/day) + holiday/vacation %". Camp cost is configurable per company, with a validation warning above $25/day in BC.
- Piece-work pay may be adjusted for over-counting only if the employer can prove it, and group-based adjustments are not allowed.
  - Implication: this is the core dispute mechanism. Any reduction of a planter's count must be per individual and backed by evidence (cache/box counts, plots, GPS, photos). The app should keep an immutable audit trail of original versus adjusted counts with a reason, and must not offer "apply X% reduction to whole crew".
- Group (co-op) pay arrangements must be in a written agreement kept by the employer.
  - Implication: support a crew-split or co-op pay mode with an attached agreement flag.
- Holiday pay may be paid as 4.4% of gross, and vacation pay as 4% (6% after 5 consecutive years).
  - Implication: the earnings calculator needs configurable percentage add-ons.

### Cited Findings (competitors and disputes)
- Planter Pro markets the season overview and earnings with "Never worry about payroll mistakes again". A testimonial says the app helped catch an underpayment on a pay stub (one user's claim, unverified). — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: planters keep their own tally to check against the company's. Planter-side personal tallies are a proven hook, and a shared single source of truth could remove the dispute altogether.
- Planter Pro: planters "submit daily tallies to their foreman in one-click", and foremen get "automatic tally collection" and export for "payroll and stock tracking". — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: end-of-day tally submission from planter to crew boss is table stakes. To stand out, the app needs reconciliation against delivered stock and payroll-ready export.

### Located, not read
- replant.ca "Understanding Employment Standards for Tree Planters in Canada" ([link](https://www.replant.ca/employmentstandards.html)); Replant thread "Compliance with BC Employment Standards" ([link](http://www.replant.ca/phpBB3/viewtopic.php?t=65256)); blog "Examining Camp Costs within the BC Tree Planting Industry" (2018) ([link](https://jonathan-scooter-clark.blogspot.com/2018/09/examining-camp-costs-within-bc-tree_24.html)); Tree Workers Industrial Group "Know your rights BC" ([link](https://treeworkersindustrialgroup.work/know-your-rights/know-your-rights-bc/)); Step By Step handbook regulations chapter, 2026 edition ([link](https://www.canadiantreeplanting.ca/stepbystep/regulations.pdf)); Replant "Section 05: Rules & Regulations" ([link](http://www.replant.ca/phpBB3/viewtopic.php?t=66406)); Ontario O. Reg. 285/01 ([link](https://www.ontario.ca/laws/regulation/010285)); Ontario ESA minimum-wage policy manual Part IX ([link](https://www.ontario.ca/document/employment-standard-act-policy-and-interpretation-manual/part-ix-minimum-wage)); Folklore Contracting FAQ ([link](https://www.folklorecontracting.ca/faqs.html)).

### Gaps
- Ontario, Alberta and Quebec specifics (minimum-wage top-up period, room-and-board deduction limits, whether piece-workers are averaged weekly): not retrieved. Unverified: Ontario ESA requires minimum wage per hour worked, assessed per pay period, and limits room-and-board deductions by regulation. Confirm via the Ontario links above.
- First-hand dispute stories (box counts versus claimed counts, lost tally books, crew boss rounding, plot deductions): not retrieved.

## 4. Daily timeline, connectivity, and charging

### Takeaway
I have no first-hand timeline content. The sourced signals are the regulatory day definition (leave camp → return to camp) and competitors' consistent offline-first design that syncs "at camp". Both imply no service in the block and some form of sync at camp.

### Cited Findings
- Planter Pro: bag-up tracking works "without service", and submissions queue offline and sync later "at camp". — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: competitors already assume the block has no signal and camp has some (Wi-Fi/Starlink/cell). An offline-first design with deferred sync is table stakes, not a differentiator.
- BC defines the workday from leaving camp/pick-up to return. — [Primary-official: BC Gov](https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/hiring/silviculture-workers)
  - Implication: the timeline anchors are "trucks out" and "trucks in". Capture both.
- Tree Tracker Pro is "designed for rugged outdoor conditions", is listed as designed for iPad, and is 262.7 MB. — [Vendor: App Store](https://apps.apple.com/us/app/tree-tracker-pro/id6745031900)
  - Implication: at least one contractor equips supervisors with iPads, so a tablet layout for crew boss planning may be expected.
- Located, not read: Caledonia Courier "A day in the life: Tree planting" ([link](https://www.caledoniacourier.com/community/a-day-in-the-life-tree-planting-6083513)); "A Day in the Life of a Tree Planter" blog (first-hand) ([link](https://vandersluys.ca/?p=1043)); "A Forest in a Day" by Caleb Jutzi (first-hand essay) ([link](https://workingdraftmagazine.com/a-forest-in-a-day/)); Fernie Fix "Planting Trees" ([link](https://www.ferniefix.com/article/outdoors/planting-trees?position=64&list=X_vzAJXjiu7KrSs1Ko774aYvwlXff1ECe0hcdoHdTak)). The tree-planter.com "Typical tree planting day" page now redirects to an unrelated domain (dead).

### Gaps
- Actual wake, truck-out and return times, planting hours, and when tallies are taken: not retrieved. Unverified: early wake (about 5–6 am), long drives on forest service roads, roughly 8–10 hours away from camp, tally at the truck or cache at end of day.
- Camp power (generators, solar, power banks) and where phones get signal (camp Starlink, highways): not retrieved. This needs first-hand sources.

## 5. Existing tools and competitive landscape

### Takeaway
As of late 2026 the visible competitors are:
- Planter Pro: freemium; planter tally and earnings plus a $29/month crew-boss tier; iOS and Android; offline-first.
- Tree Tracker Pro: Integrity Reforestation's in-house multi-role app with deliveries, quality inspections, mapping and payroll; iPad; no ratings; frequent releases in 2025.
- Numbies (Android) and Plant Wizard Mobile (iOS): found but not read.
- A replant.ca thread asks for feedback on a "Tree Tally" app.

No source I read covers caches, crew-boss planning or publishing a plan, or worker safety. That looks like the open space.

### Cited Findings
- **Planter Pro** — free Basic tier (track trees/earnings, join crews, submit tallies, stats, season overview, goals); Crew Boss tier at $29/month (create/manage crews, collect submissions, advanced analytics, data export, priority support); Camp tier at a custom seasonal price (camp integration, automatic camp data collection, unlimited foreman accounts, custom analytics). Crews are joined by invitation code. Real-time crew leaderboards can be turned off. On iOS and Android. — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: the price anchor for a crew-boss seat is about $29/month. Joining by invite code is the expected onboarding. Leaderboards are popular but must be optional because of social pressure, which matters for safety and quality.
  - The planterpro.app page does not mention caches or maps. Its FAQ lists questions on multiple blocks with different piece rates and on multiple seasons, but the answers were not in the page text. — [Vendor: planterpro.app](https://planterpro.app/)
  - Implication: the gap a new app can fill is map plus cache plus piece planning tied to tallies.
- **Tree Tracker Pro** (App Store id6745031900): developer listed as Tree Planter Pro, seller Integrity Reforestation Inc. Free. 21 versions from v1.0 (May 1, 2025) to v6.6 (July 14, 2025), i.e. built and iterated during one planting season. Not enough ratings to display. Collects precise location, contact info, photos and identifiers. Requires iOS 15+. — [Vendor: App Store](https://apps.apple.com/us/app/tree-tracker-pro/id6745031900)
  - Implication: large contractors are building their own tools, so a new app competes with in-house builds. It also shows there is demand for one system covering deliveries, quality inspections and payroll. Precise-location collection on planters is already normal at at least one contractor, which matters for the later LoRa/inactivity features (consent and privacy framing still needed).
  - Note: the developer name "Tree Planter Pro" is close to "Planter Pro", but it appears to be a separate product. I did not verify any relationship.
- **Avenza Maps** — search only returned App Store listings and US/agency tutorials, with no planting-specific content read. — [App Store](https://apps.apple.com/dk/app/avenza-maps-offline-mapping/id388424049?uo=2)
  - Implication: Avenza (georeferenced PDF maps used offline) is the probable incumbent for block maps. Importing GeoPDF/KML/shapefile block maps that licensees hand out is likely essential. This is an inference; I could not confirm planting-specific use from sources.
- Located, not read: Numbies on Google Play ([link](https://play.google.com/store/apps/details?id=com.numbies&hl=en_US)); Plant Wizard Mobile on the App Store, Canada ([link](https://apps.apple.com/ca/app/plant-wizard-mobile/id1462090152)); Planter Pro App Store Canada listing ([link](https://apps.apple.com/ca/app/planter-pro/id6742592416)); replant.ca "What's Your Feedback on the Tree Tally App?" (fetch failed at the site: [link](http://www.replant.ca/phpBB3/viewtopic.php?t=66564)); Plant Planet ([link](https://www.plantplanet.ca/)).

### Gaps
- App Store/Play ratings and review text for Planter Pro, Numbies and Plant Wizard; Reddit r/treeplanting opinions; silviculture ERP or contractor back-office tools; licensee GIS deliverables. None retrieved because the fetch budget ran out.
- Whether Plant Wizard is planter-facing or a nursery/licensee tool (its 2019-era ID suggests an older app): unknown.

## 6. Safety requirements and practices

### Takeaway
WorkSafeBC has an incident summary on a bear attack on a tree planter who was working alone without deterrents or a means of communication. This validates the later inactivity/position features and suggests check-in and communication are recognised failure points. Details of WSCA and BC Forest Safety Council programs were not retrieved.

### Cited Findings
- WorkSafeBC incident-investigation summary titled "Bear attacked tree planter who was working alone without deterrents, means of communication". — [Primary-official: WorkSafeBC (title only)](https://www.worksafebc.com/en/resources/health-safety/incident-investigation-report-summaries/bear-attacked-tree-planter-who-was-working-alone-without-deterrents-means-of-communication?lang=en)
  - Implication: working alone without communication is a documented root cause in BC. Planter location awareness, check-in, and "last seen" for the crew boss address a regulator-recognised hazard.
- Located, not read: Step By Step handbook safety chapter, 2026 edition ([link](https://www.canadiantreeplanting.ca/stepbystep/safety.pdf)); WorkSafe Magazine May/Jun 2017 tree-planter cover story ([link](https://www.worksafebc.com/-/media/WorksafeBC/Resources/newsletters/worksafe-magazine-and-whats-wrong-with-this-photo/wsm-may-jun-2017-on-the-cover-pdf-en.ashx)); Replant "Safety Report from 1990" ([link](http://www.replant.ca/phpBB3/viewtopic.php?t=66754)); BC forestry safety compliance guide ([link](https://makesafetyeasy.com/blog/forestry-safety-compliance-bc)).

### Gaps
- WSCA safety program specifics, the SAFE Companies certification requirements for silviculture, BC OHS Regulation working-alone check-in intervals (Part 4.20.1–4.23), Ontario working-alone guidance, VHF radio practice, first-aid attendant ratios, and emergency transport plans: not retrieved. Unverified: BC requires a written check-in procedure for workers alone or in isolation, with check-ins at intervals and an end-of-shift check. Crews typically carry VHF radios in trucks and with crew bosses, and the camp has an emergency response plan. Verify before citing.
