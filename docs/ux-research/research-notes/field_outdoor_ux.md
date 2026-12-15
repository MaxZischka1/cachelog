# Field / Outdoor Mobile UX for Harsh Conditions (applied to a Canadian tree-planting crew app)

Research date: 2026-12-11. Scope: situational impairments, glanceable surfaces, existing field apps, tree-planting realities in Canada, battery constraints, and minimal-interaction patterns. Each finding ends with an "Implication for a field crew app" line. Coverage note: the tool-call budget ran out before every question could be researched in depth. The Gaps sections say plainly what is missing. Nothing in those gaps has been filled in from memory.

## 1. Situational impairments: walking, cold, gloves, glare, divided attention, fatigue

### Takeaway
Walking measurably degrades touch accuracy and reading. Errors fall sharply as targets grow from about 7 mm to 9.5 mm. Simple large-button screens beat dense ones, and adapting to movement costs nothing. Cold (-10 °C) has a statistically significant but *small* effect on tap speed and offset, much smaller than the effect of walking or target size. Most participants still *feel* less precise in the cold. First-responder research points the same way: avoid soft keyboards, show only primary information, and use multiple alert channels.

### Cited Findings
**Walking**
- Schildbach & Rukzio (MobileHCI 2010) tested targets of 6.74 mm, 8.18 mm (+20%) and 9.50 mm (+40%). Error rate was about 23% standing vs about 30% walking (significant), and total task time was about 40% longer when walking. Users' walking speed dropped about 25% while they used the phone. Moving from small to medium targets cut errors by 29.6%, and from medium to large by a further 23.2% (both significant). Caveat: some of the paper's reported means are internally inconsistent on the direction of selection time. — [Schildbach & Rukzio 2010](https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf)
  - *Implication for a field crew app:* make every primary control well above 9.5 mm (aim for 15–20 mm or more). Error reduction was still improving at the largest size tested.
- In the same study, reading speed while walking fell about 18.6% (about 190 to 155 wpm). Larger text did not raise walking reading speed but greatly increased scrolling (+119% small to medium). — [Schildbach & Rukzio 2010](https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf)
  - *Implication for a field crew app:* fit the key information on one non-scrolling screen (numbers and icons, not paragraphs). Larger text only helps if content is cut to match.
- Kane, Wobbrock & Smith (MobileHCI 2008), "Getting Off the Treadmill": 29 users on an outdoor course. A large-button, 7-item layout was fastest (2,864 ms standing / 3,396 ms walking) and had the fewest errors (0.01 / 0.02 per trial). A small-button, 19-item layout was slowest (3,412 / 3,988 ms) with the most errors (0.07 / 0.09). An adaptive "walking UI" that switched sizes with movement added no time or error penalty. 18 of 29 users preferred the simple large-button layout. Walking was rated harder (3.62 vs 2.43 on a 7-point scale), and the best size varied by individual. — [Kane, Wobbrock & Smith 2008](https://faculty.washington.edu/wobbrock/pubs/mobilehci-08.pdf)
  - *Implication for a field crew app:* ship a single "in-the-block" mode with few huge controls. Optionally switch to it automatically when the accelerometer or GPS shows movement, and let users scale target size.

**Cold**
- Sarsenbayeva et al. (UbiComp 2016) put 24 participants in a -10 °C chamber and a 20 °C room on a Galaxy S5. Cold significantly increased tap time and offset, but effect sizes were tiny: offset d = 0.04, time d = 0.07–0.09. For example, two-handed taps took 603 vs 593 ms with offsets of 42.7 vs 41.3 px, and one-handed 732 vs 709 ms with 49.3 vs 46.5 px. One-handed thumb use was slower and less accurate than two-handed in both conditions. Corners and top/bottom edges were hardest to hit. Error rates in icon search did not differ, but 16 of 24 participants *said* they were less precise in the cold (numb fingers). Text entry was not tested. — [Sarsenbayeva et al. 2016](https://zhannina.github.io/papers/ubicomp16a.pdf)
  - *Implication for a field crew app:* keep primary actions away from screen corners and the top edge (one-handed thumb reach). Do not count on typing in the cold; design for one-thumb taps.
- The same group later sensed cold-induced impairment from the phone's battery temperature (IMWUT 2017). — [Univ. Melbourne record](https://findanexpert.unimelb.edu.au/scholarlywork/1291421-sensing-cold-induced-situational-impairments-in-mobile-interaction-using-battery-temperature); [paper PDF](https://zhannina.github.io/papers/imwut2017d.pdf) (not fetched in detail)
  - *Implication for a field crew app:* device thermal state could trigger an even larger-target "cold mode". This is speculative and worth prototyping.

**General target-size research**
- Fixed-touchscreen studies found 10 mm buttons the least accurate and 30 mm the most, with performance plateauing around 20 mm for non-impaired users (Duff et al. 2010; Chen et al. 2013). Recommendations for users with dexterity impairments are 20 mm buttons with 6.35 mm spacing. These were not phone studies; the summary is W3C's. — [W3C Mobile A11y TF research summary](https://www.w3.org/WAI/GL/mobile-a11y-tf/wiki/Summary_of_Research_on_Touch/Pointer_Target_Size)
  - *Implication for a field crew app:* treat gloved, cold, walking planters like dexterity-impaired users. About 20 mm buttons with generous gaps for primary actions is a defensible target.
- Apple's own baseline minimum hit target is commonly cited as 44×44 pt. Apple's design tips page appeared in search results but was not fetched to verify the wording. — [Apple design tips](https://developer.apple.com/design/tips)
  - *Implication for a field crew app:* 44 pt (about 7 mm) is a floor for office use, not a field target. Field-mode buttons should be several times larger.

**Gloves, glare, alerts, divided attention (first-responder evidence)**
- NIST IR 8340 is based on 193 first responders (fire, EMS, law enforcement, comms) interviewed in 158 sessions. Its recommendations: avoid on-screen soft keyboards as the primary input because of thick gloves. Touch should work with or without gloves, with voice or physical-button fallbacks. Physical controls should be large and distinctly shaped. Show only primary information, with what/where/who visible without scrolling. Too much information raises workload, reaction time and errors. Sun glare affects legibility, so consider lighting, contrast and glare first. Process voice locally, not via the internet, and test it in noise. Use multiple alert cues (sound, visual, vibration) with higher volume. The report has *no* measured glove-accuracy or glare thresholds. — [NIST IR 8340 (2021)](https://nvlpubs.nist.gov/nistpubs/ir/2021/NIST.IR.8340.pdf)
  - *Implication for a field crew app:* no text fields in the planter's daily flow. Every alert (inactivity, cache low) should be redundant: haptic pattern, sound, and a full-screen high-contrast visual.

**Sunlight readability**
- GSMArena's sunlight legibility test measures contrast ratio under strong simulated sunlight. Phones of the early-2010s era scored only about 1.2–3.3:1 under glare, versus hundreds or thousands to one in the dark. The article does not give the lux level or formula. — [GSMArena Labs](https://www.gsmarena.com/gsmarena_labs_announces_sunlit_legibility_display_test-news-4105.php)
  - *Implication for a field crew app:* in direct sun the *effective* contrast collapses to a few to one. Use pure black-on-white or white-on-black for critical numbers, heavy weights and large sizes, and never rely on subtle color differences (for example, piece boundaries in similar hues).
- In Sarsenbayeva 2016, icon color mattered more than temperature: blue icons took longer to find and caused more errors. — [Sarsenbayeva et al. 2016](https://zhannina.github.io/papers/ubicomp16a.pdf)
  - *Implication for a field crew app:* avoid blue as the key-signal color for map icons. Use high-luminance-contrast, shape-coded symbols (cache vs planter vs alert).

**Fatigue / physical load (context for divided attention)**
- Hodges & Kennedy (2011) studied 34 planters in NW BC and NE Alberta. Average heart rate over a ~9 h day was about 115 bpm (about 59% of age-predicted max), and working heart rate about 128 bpm (about 65% of max), sustained about 83% of the day. Heart rate cycled with bag-ups and breaks. — [Hodges & Kennedy 2011, J Occup Med Tox](https://pmc.ncbi.nlm.nih.gov/articles/PMC3149023)
  - *Implication for a field crew app:* users are at sustained aerobic load, out of breath and sweaty. Interactions must be very short and tolerate shaky, imprecise input. Bag-up, the natural pause, is the right moment for any interaction.

### Inferences
- Walking and target size dominate the accuracy effect. Cold alone is a small physical effect, but gloves (often worn *because* of cold) plus wet screens are untested in the sources found and likely much worse. Capacitive touch through non-conductive gloves often fails entirely, which argues for non-touch input paths.
- An adaptive "field mode" is supported by Kane 2008 (no penalty). A *permanent* simple mode for planters is equally justified, since most users preferred static-simple.

### Gaps
- No quantitative glove touch-accuracy study on phones was retrieved. The search surfaced a military "Touch Zone Sizing for Mobile Devices in Military Applications" record that was not fetched: [record](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsair,edsair.doi...........9465c900e5780072de7a168d106fd14d).
- No study on wet or muddy screen touch performance (false touches from water) was found.
- No validated lux-to-contrast requirement for sunlight readability. Modern iPhone peak outdoor brightness figures were not verified.
- Wobbrock's broader situational-impairments framework (e.g., "situationally impaired and disabled", 2006/2019) was not fetched.
- No quantitative data on encumbrance (holding a shovel). Ng et al. (Glasgow PhD thesis, 2016: [link](https://theses.gla.ac.uk/7185/1/2016ngphd.pdf)) and Dobbelstein et al. on encumbrance with smartwatches ([PDF](https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/mitarbeiterbereiche/dobbelstein/The_Effects_of_Encumbrance_Mobility_and_Hand_On_Smartwatch_Interaction.pdf)) are relevant but were not read.

## 2. Glanceable interaction: lock screen, Live Activities, Watch, audio/haptics, voice

### Takeaway
iOS 26's SpeechAnalyzer gives fully on-device, offline transcription (English and French included, which matters for Quebec). That makes voice a plausible fallback for notes, though not for primary logging. NIST guidance supports redundant multimodal alerts. Glanceable-surface details (Live Activities, widgets, Action Button, Watch) were not well sourced in this pass.

### Cited Findings
- SpeechAnalyzer (iOS 26 / WWDC 2025) runs fully on device with no network calls in the transcription path. It handles long-form and distant audio. Models are downloaded and managed by the system. Launch languages include English and French. DictationTranscriber covers other languages with the same on-device support as SFSpeechRecognizer. watchOS does not have it. Community benchmarks claim it is about 2–3x faster than Whisper variants (third-party, not peer-reviewed). The older SFSpeechRecognizer "may make network calls" unless forced on-device and is built for short utterances. — [addpipe blog on SpeechAnalyzer](https://blog.addpipe.com/apple-speechanalyzer-api/); [WWDC25 session 277](https://developer.apple.com/videos/play/wwdc2025/277/?time=321)
  - *Implication for a field crew app:* voice notes ("cache 3 low on spruce") can work with no coverage. Pre-trigger the system model download while in camp with Wi-Fi, before going to the block, and verify downloads in onboarding.
- NIST: process voice locally, test it in noisy conditions, and use voice for notes and reports where safe. Visual content can dominate attention and reduce situational awareness. — [NIST IR 8340](https://nvlpubs.nist.gov/nistpubs/ir/2021/NIST.IR.8340.pdf)
  - *Implication for a field crew app:* helicopter noise, wind and rain hitting a hood will hurt recognition. Make voice optional, always confirm the parsed number visually or by haptic, and never make it the only path.
- NIST: use multiple alert cues (sound, visual, vibration) and allow higher volume. — [NIST IR 8340](https://nvlpubs.nist.gov/nistpubs/ir/2021/NIST.IR.8340.pdf)
  - *Implication for a field crew app:* use distinct haptic patterns for "logged" vs "error" so planters can confirm a bag-up without looking, and loud repeating audio for crew-boss safety alerts.
- Apple developer forums show recurring developer issues with Live Activities: local updates being ignored after push updates, and tracking push-started activities when the app is terminated. — [Apple forum thread 814198](https://developer.apple.com/forums/thread/814198); [thread 792955](https://developer.apple.com/forums/thread/792955)
  - *Implication for a field crew app:* in a no-coverage block, Live Activities can only be updated locally by the running app or background tasks. Prototype early on whether a Live Activity showing today's tally / last bag-up stays current without push.

### Inferences
- A lock-screen Live Activity showing "trees today / $ today / time since bag-up" fits the glance-at-bag-up pattern. It needs on-device validation offline.
- Apple Watch could deliver wrist haptics for crew alerts without pulling out the phone. Phone and Watch sync off-grid via Bluetooth, but this was not sourced here.

### Gaps
- No primary Apple documentation was fetched on Live Activity update limits (frequency/budget, 8–12 h duration limits), widget refresh budgets, the iPhone Action Button, Camera Control, or Lock Screen controls via App Intents (iOS 18+). These need a dedicated lookup.
- No study found on speech recognition accuracy in outdoor noise or with breathless speakers.
- No data on Apple Watch use in forestry or tree planting.

## 3. Established field apps: design and user feedback

### Takeaway
Across Avenza, Gaia and onX, users praise reliable offline GPS position and low battery drain, and complain about map acquisition/download friction, buried export, and update regressions. Esri Field Maps is seen as powerful but heavy to deploy. ATAK-type and first-responder guidance favours minimal primary information and gloved operation.

### Cited Findings
- Avenza Maps reviews (aggregated) praise offline blue-dot location with "zero bars", low battery impact, official/authoritative maps, owning maps without subscription, and responsive support. They complain about hard map-store search, downloads that stop or restart (including when the screen turns off), low-resolution purchased maps, fees for importing one's own maps, track export buried in layers, and update bugs such as pins displaying on the wrong map. Aggregate rating about 4.8/5. — [JustUseApp Avenza reviews](https://justuseapp.com/en/app/388424049/avenza-maps-offline-mapping/reviews)
  - *Implication for a field crew app:* reliability of the offline map and blue dot is the core value. Download block maps resumably in camp (background, survives screen-off), show per-block "ready offline" status, and never regress the map in an update mid-season.
- Avenza markets a forestry-specific Pro tier. Avenza is used for georeferenced PDF maps in forestry, per extension-service guides. — [Avenza forestry](https://avenzamaps.com/pages/forestry); [Oregon State Extension digital mapping tools](https://extension.oregonstate.edu/forests/health-managment/digital-mapping-tools-part-1-basics)
  - *Implication for a field crew app:* import of contractor/licensee georeferenced PDFs and shapefiles (block maps) is likely table stakes, since crews already receive maps in Avenza format.
- Gaia GPS official battery advice: lower brightness, restrict location services to only Gaia while in use, record in Airplane Mode, turn off the compass, or record via an external Garmin device. — [Gaia GPS help](https://help.gaiagps.com/hc/en-us/articles/115003639168-Reduce-Battery-Loss)
  - *Implication for a field crew app:* build an onboarding tip or toggle for Airplane Mode, and let heading/compass be off by default.
- onX founder test (two iPhone 6s units, three days in rural Montana): the airplane-mode phone ended at 69% vs 10% for the phone left searching for cell. He concludes most drain came from cellular searching, not GPS. Anecdotal n=1, older hardware. — [onX blog](https://www.onxmaps.com/hunt/blog/gps-app-battery-life-saving-tips-from-the-founder)
  - *Implication for a field crew app:* in no-coverage blocks Airplane Mode (GPS stays on) is the biggest battery lever. Prompt for it when the app detects no service for N minutes.
- ArcGIS Field Maps on G2: 4.3/5 (52 reviews), about 4 months reported implementation time, top price tier. Vendor claims minimal training. — [G2 Field Maps](https://www.g2.com/products/arcgis-field-maps/reviews)
  - *Implication for a field crew app:* enterprise GIS tools are too heavy and costly for piece-rate crews. A purpose-built, zero-config app has room as long as it exports to the GIS formats licensees use.
- Existing planter-specific apps on the App Store include Planter Pro (2025, by a retired planter: offline bag-up/earnings/trees-per-minute tracking with per-species rates, and it claims it "won't kill your phone battery"), Numbies, Plant Wizard, and Tree Tracker / Tree Tracker Pro. r/treeplanting responses to Planter Pro were positive ("whole crew downloaded it"). Requests included start/quit time logging for minimum-wage verification and block number entry. — [r/treeplanting thread mirror](https://red.127.pp.ua/r/treeplanting/comments/1k1d0nq/new_tree_planting_app_planter_pro); [Planter Pro](https://apps.apple.com/pg/app/planter-pro/id6742592416); [Numbies](https://apps.apple.com/ca/app/numbies/id1453214376); [Plant Wizard](https://apps.apple.com/app/id963882196); [Tree Tracker](https://apps.apple.com/ca/app/tree-tracker/id6764481382)
  - *Implication for a field crew app:* planters already value personal tally/earnings tracking. The differentiators are crew-level features (shared map, caches, crew-boss view, LoRa positions). Include hours logging for minimum-wage top-up, which is a real pain point.

### Inferences
- The common "success" pattern is rock-solid offline position, low battery, and maps that just appear. The common "failure" pattern is friction in getting data in or out and update instability.

### Gaps
- No feedback was retrieved for ATAK/iTAK, CalTopo/SARTopo, QField, Survey123, Fieldwire, Procore, Trimble, John Deere Operations Center or FarmLogs. NIST IR 8216 / 8443 ([8443](https://nvlpubs.nist.gov/nistpubs/ir/2022/NIST.IR.8443.pdf)) and tak.gov were surfaced but not read.
- No direct App Store review scrape of Gaia or onX; the Outdoor Life onX Backcountry review was not read.

## 4. Tree-planting industry realities in Canada

### Takeaway
Planting is high-exertion piece work (about 450 trees/hour, typically 1,000–4,000+ trees/day) with experience-driven productivity gaps. The season is short and concentrated: BC Timber Sales alone planted about 30M seedlings in spring 2026, March 2 to June 21. Quality is policed by plot checks with about a 93% pass standard, and failures cost planters money through replants.

### Cited Findings
- Hodges & Kennedy (2011): about 452 trees/hour on average (SD 174), with experienced planters at about 487/h vs about 230/h for first-season planters. Anecdotal daily production of about 1,000 to 4,000+ trees depending on terrain. Bags typically hold 200–600 seedlings, and earlier research cites loads of about 17 kg carried over about 16 km/day. Planting is paid per seedling. — [Hodges & Kennedy 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3149023)
  - *Implication for a field crew app:* at about 450 trees/h a planter earns roughly one tree every 8 seconds. 10 extra seconds of phone time per bag-up across about 10–20 bag-ups/day is real lost pay. Logging must take about 2 seconds or less. (Bag-ups per day are inferred from bag size and production, not sourced.)
- Pay rate anecdotes from r/treeplanting: $0.13/tree in a first Ontario year, and Alberta "still pays that rate in fast land". — [r/treeplanting thread](https://red.127.pp.ua/r/treeplanting/comments/1k1d0nq/new_tree_planting_app_planter_pro)
  - *Implication for a field crew app:* rates must be configurable per contract and species. Show earnings in dollars, a motivating number that planters already track.
- BC Timber Sales (Aug 2026): about 30M seedlings planted in spring 2026 (March 2 to June 21), a forecast of about 35M for the year, up to 15 species, and summer (from July 1) and fall (from September) programs. Note: this is BCTS only, a fraction of the BC total. — [BCTS blog, Aug 2026](https://blog.gov.bc.ca/bctimbersales/?p=1721)
  - *Implication for a field crew app:* support multiple species per block or piece, and expect peak use in a few spring months with little room for in-season bug fixes.
- Quality and roles, from a former planter's blog (8 seasons; secondary source): plots use an 8-foot plot cord around a shovel, with for example 8 trees per plot at 1.5 m minimum spacing. The foreman/crew boss checks plots on planters' pieces against government or licensee checker specs. About 93% of trees must pass, and failure means a replant (unpaid downtime) or fines spread among planters. The foreman restocks caches, placed for access by the next planter. Planters cut their own piece and work back toward the cache. — [Understanding the specs (blog)](https://islandhoppinginthephilippines.com/treeplanting/understanding-the-specs)
  - *Implication for a field crew app:* the crew boss workflow needs fast plot logging (pass/fail, density) attached to a planter's piece, plus cache-stock status. The planter workflow is piece → cache → bag-up loop.
- A federal (Canada) planting quality inspection guide exists, as an annex in a CanadaBuys tender. — [Annex G Planting Quality Inspection Guide](https://canadabuys.canada.ca/documents/pub/att/2023/02/28/2a1c9b11ae1cb3fad471610ed7e68198/annex_g_planting_quality_inspection_guide.pdf) (not read)
  - *Implication for a field crew app:* plot data fields should mirror official inspection guides so the data is useful to licensees.
- Avenza is a common forestry field map tool. — [Avenza forestry](https://avenzamaps.com/pages/forestry)

### Inferences
- Tally practice is likely a mix of paper tally books, a crew boss's count of boxes/bundles taken from caches, and personal apps (Planter Pro and others). The app should reconcile planter-logged bag-ups with cache draw-downs.

### Gaps
- No WSCA materials were retrieved: crew size norms, safety rules on phones, the SAFE Companies program, or hours/minimum-wage top-up rules.
- No Ontario or Quebec specifics, and no replant.ca forum content.
- No sourced data on camp charging (generators, solar banks), phone-use culture or contractor policies on phones while planting.
- Total Canadian annual planting (for example, about 600M seedlings/year nationally and about 250–300M in BC) was not verified in this pass. BC silviculture statistics exist at [gov.bc.ca](https://www2.gov.bc.ca/gov/content/industry/forestry/managing-our-forest-resources/silviculture/silviculture-statistics) but were not read.

## 5. Battery and device constraints

### Takeaway
Apple rates iPhone operation at 0–35 °C. Below that, battery life shortens temporarily, the device can shut off, and charging pauses ("Charging On Hold"). Spring planting starts in March, so cold mornings and frosty helicopter lifts are within range of these limits. The cellular radio searching for signal, not GPS, is the main avoidable drain in no-coverage areas.

### Cited Findings
- iPhone operating ambient temperature is 0 to 35 °C and storage -20 to 45 °C. Cold can temporarily shorten battery life (it recovers when warm), turn the device off, stop charging ("Charging On Hold") and affect performance. — [Apple Support 118431](https://support.apple.com/118431)
  - *Implication for a field crew app:* save state continuously so nothing is lost on sudden cold shutdown. Advise keeping the phone in an inner pocket. Do not count on charging from power banks in a cold truck or heli pad; the app can warn when the thermal state is cold.
- Airplane-mode vs cell-searching test: 69% vs 10% remaining after three days (onX anecdote). — [onX blog](https://www.onxmaps.com/hunt/blog/gps-app-battery-life-saving-tips-from-the-founder)
  - *Implication for a field crew app:* detect no service and prompt "Switch to Airplane Mode — GPS still works".
- Gaia: lower brightness, limit location permissions, disable the compass, and use an external GPS device. — [Gaia GPS help](https://help.gaiagps.com/hc/en-us/articles/115003639168-Reduce-Battery-Loss)
  - *Implication for a field crew app:* planters do not need continuous high-accuracy tracking. Use low-rate or significant-change location, and only switch to full GPS while the map is open. LoRa tags can carry position duty instead of the phone.
- Avenza users report its battery impact as close to normal phone use. — [JustUseApp Avenza reviews](https://justuseapp.com/en/app/388424049/avenza-maps-offline-mapping/reviews)
  - *Implication for a field crew app:* battery reputation spreads by word of mouth, and Planter Pro markets on it. Publish a measured "% per 10 h day" figure.

### Gaps
- No sourced figures on OLED dark-mode power savings, iOS Low Power Mode effects on background location, or rugged case and waterproof-pouch effects on touch.
- No quantified GPS-on drain rates for modern iPhones.

## 6. Minimal-interaction patterns: big buttons, one-tap logging, physical buttons, shake/undo

### Takeaway
The evidence supports a few-control, large-target, no-keyboard mode. Use multimodal confirmation, and use physical or hands-free inputs where touch fails. Specific iOS physical-input APIs (Action Button, volume buttons) and shake-to-undo risks were not sourced in this pass.

### Cited Findings
- Large-button, few-item layouts were fastest and lowest-error while walking, and users preferred them. — [Kane et al. 2008](https://faculty.washington.edu/wobbrock/pubs/mobilehci-08.pdf)
  - *Implication for a field crew app:* make the planter home screen one giant "Bag-up" button plus today's tally, with everything else secondary.
- Error reduction continued up to the largest size tested (9.5 mm). — [Schildbach & Rukzio 2010](https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf)
  - *Implication for a field crew app:* half-screen buttons are not excessive in the field.
- NIST: avoid soft keyboards, provide voice or physical-button alternatives where touch fails, and use large, distinctly shaped physical controls to reduce inadvertent actuation. — [NIST IR 8340](https://nvlpubs.nist.gov/nistpubs/ir/2021/NIST.IR.8340.pdf)
  - *Implication for a field crew app:* map the iPhone Action Button or a Lock Screen control to "log bag-up" via App Intents (API availability to be verified). Use defaults and steppers (last bag size pre-filled) instead of number entry.
- Accidental actuation is a known risk with physical controls. — [NIST IR 8340](https://nvlpubs.nist.gov/nistpubs/ir/2021/NIST.IR.8340.pdf)
  - *Implication for a field crew app:* pair one-tap logging with a visible, large "Undo (5 s)" and a distinct haptic, not a confirmation dialog. Avoid shake gestures, because constant jolting while planting would trigger them.

### Gaps
- No Apple documentation was retrieved on the Action Button / Camera Control with App Intents, Lock Screen controls (iOS 18), or whether volume-button capture is permitted (historically against App Review guidelines; not verified).
- No study found on shake-to-undo false triggers during physical activity.
- No study found on pocket or false-touch rejection with wet screens.
