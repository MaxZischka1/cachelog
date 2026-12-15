# Map Interaction UX and Cartographic Design for a Mobile Tree-Planting Crew App

Scope note: about 20 tool calls (searches plus fetches). Items marked "verified" were read in full or in part. Where only a search-result title backed a claim, it is marked as such or moved to Gaps. Product facts are as of the fetch dates (mostly December 2026).

## 1. Drawing and editing polygons and points on touch screens (precision, fat finger, loupes, crosshair vs tap, vertex drag, snapping, undo, GPS walking)

### Takeaway
Field GIS apps split into two camps. In the crosshair-under-fixed-center camp (Esri Field Maps, QField), you pan the map under a centre crosshair and press "add". It is precise, but users say it is slow and they have campaigned against it. In the tap-to-place-and-drag camp (Gaia GPS, CalTopo mobile), you tap points directly. It is fast but suffers from finger occlusion. HCI research (Shift, CHI 2007) shows that a callout loupe that appears only on small targets removes most fat-finger errors without slowing large-target taps. The best pattern for a crew boss is a hybrid: tap to place, a loupe while dragging, a crosshair mode for precision, snapping to existing pieces, and a one-tap undo of the last vertex.

### Cited Findings
- Unaided finger touch had error rates up to 81% (fingertip) and 63% (fingernail) on 6 px (about 2.6 mm) targets. — [Vogel & Baudisch, Shift, CHI 2007](https://projects.csail.mit.edu/hci-reading/papers/chi2007-vogel.pdf)
  - Implication for a field crew app: never require a direct tap on a vertex handle or cache symbol smaller than about 10 mm. Make hit areas much larger than the drawn symbol, especially with gloves.
- Shift shows a magnified callout of the occluded area only when the target under the finger is small. The callout is a 26 mm circle placed 22 mm above the finger, with a pointer marking the true contact point. The user adjusts and selects on lift. With Shift, error rates on 6–12 px targets fell to about 4–14%. On large targets Shift was as fast as plain touch, while an always-on offset cursor was 1.57× slower (938 vs 597 ms). An earlier design that moved the whole display was rejected because users found it disorienting. — [Vogel & Baudisch 2007](https://projects.csail.mit.edu/hci-reading/papers/chi2007-vogel.pdf)
  - Implication for a field crew app: show a loupe only while a vertex or point is being dragged, or held more than about 300 ms. Place it above the finger and flip it sideways near screen edges. Never shift the whole map under the finger.
- The Shift callout escalates after a dwell time that varies with target size: about 0 ms for tiny targets, about 300 ms near the occlusion threshold, and about 1200 ms for large ones. A high-precision variant used up to 4× zoom and a slowed control-display (CD) ratio. — [Vogel & Baudisch 2007](https://projects.csail.mit.edu/hci-reading/papers/chi2007-vogel.pdf)
  - Implication for a field crew app: offer a "fine adjust" drag where the vertex moves slower than the finger, for placing a piece corner exactly on a road or creek edge in imagery.
- QField places features at a fixed centre crosshair: "Navigate the crosshair in the center of the screen to the desired location," then tap +. A lock-to-position button forces the crosshair onto the GNSS location. The − button removes the last node while drawing. A vertex editor can move, delete and add vertices on existing geometries. Freehand drawing is available only with a stylus or mouse hovering. — [QField docs, Digitize](https://docs.qfield.org/how-to/digitize)
  - Implication for a field crew app: keep three distinct inputs: crosshair "add here", "add at my GPS position", and a remove-last-vertex button that is always visible while drawing.
- QField snapping can target nodes, segments or both. Tolerance is set in pixels or map units, and the docs recommend 20 px. "Snap to common angle" constrains input to 10°, 15°, 30°, 45° or 90°. Snapping and topological rules are configured in the QGIS desktop project, not on the device. — [QField docs, Digitize](https://docs.qfield.org/how-to/digitize); [QField docs, data collection](https://docs.qfield.org/how-to/data-collection/digitize/)
  - Implication for a field crew app: turn on snapping to neighbouring piece boundaries by default, with a pixel tolerance of about 20 pt, so adjacent pieces share edges with no slivers or gaps. Don't hide snapping in a desktop-only setting.
- Esri Field Maps uses crosshair-based vertex entry for lines and polygons. A long-running community idea, "Enable touch to enter vertices", gathers complaints:
  - Crosshair entry "doubled the actions needed" per polygon.
  - It causes large time losses for teams mapping hundreds of features a day.
  - An accidental pan shifts the map and causes errors.
  - Teams under deadline enter fewer vertices and accept lower accuracy.
  - Stylus users find tapping more accurate.

  The idea's status is Open, with no Esri staff reply in the thread. — [Esri Community idea](https://community.esri.com/t5/arcgis-field-maps-ideas/enable-touch-to-enter-vertices/m-p/1054679). Related open ideas exist for sketch support and freehand polygons. — [Esri Community: add sketch support](https://community.esri.com/t5/arcgis-field-maps-ideas/add-sketch-support-for-lines-and-polygon/m-p/1286849); [Esri Community: freehand polygon](https://community.esri.com/t5/arcgis-field-maps-ideas/enable-freehand-polygon-drawing/idc-p/1718882/highlight/true) (titles seen in search; not fetched)
  - Implication for a field crew app: a crosshair-only design would frustrate a crew boss drawing many pieces the night before. Make tap-to-place the default and keep the crosshair as an option.
- Gaia GPS (Android) "Point-to-Point" area mode works like this:
  - Tap to drop green nodes, with at least three needed.
  - Drag a node to move it.
  - Drag the smaller midpoint dots between nodes to insert or reshape.
  - Delete a node through a pencil icon.

  Acreage and perimeter show live at the bottom of the screen. Freehand mode works by holding and dragging, and the shape must be closed. — [Gaia GPS Help, Creating Areas in Android](https://help.gaiagps.com/hc/en-us/articles/360051968994-Creating-Areas-in-Android)
  - Implication for a field crew app: use the main-node plus midpoint "ghost" handle pattern for reshaping. Show live area in hectares while drawing, because crew bosses budget trees by area.
- CalTopo mobile: you tap to add vertices, or "snap to" highlighted features (OSM, USFS roads, hydro, existing lines and polygons, MVUM). Undo sits in the upper left, and each moved point has its own undo. Long-press does not create lines or polygons; you use the Add Object button. On the web, freehand works by holding Shift. — [CalTopo Training, Lines and Polygons](https://training.caltopo.com/all_users/objects/lines-and-polys)
  - Implication for a field crew app: snapping to existing linear features such as roads, streams and previously drawn pieces is an established pattern. Pair it with a persistent per-step undo.
- Fulcrum has a "mobile geometry editor (beta)" for points, lines and polygons. — [Fulcrum Help](https://help.fulcrumapp.com/en/articles/10290011-mobile-geometry-editor-beta) (title only; not fetched)
- Avenza Maps can convert recorded GPS tracks into areas (walking the boundary) and export areas as shapefiles. — [Avenza forestry page](https://store.avenza.com/pages/forestry)
  - Implication for a field crew app: offer "walk the boundary": record a track, then close it into a piece, with a simplify step. Some crew bosses flag pieces on foot rather than drawing them on imagery.

### Inferences
- The Field Maps complaints and Gaia/CalTopo's choices point the same way for a high-volume drawing session the night before: tap-to-place with large drag handles beats crosshair-only. The Shift results suggest a loupe during drag closes the precision gap.
- Gloves effectively widen the contact area, which makes occlusion worse. The loupe and offset-drag matter more for this audience than for typical consumer apps.
- Snapping to shared edges between adjacent pieces is likely the biggest data-quality win, because overlapping or gapped pieces cause planting disputes over who plants which strip.
- QField removes only the last node and Esri complaints mention accidental pans. Both suggest undo must cover the whole drawing session, and that pan and add gestures must be clearly separated. One way to do that: one-finger tap adds a vertex, while one-finger drag pans unless it starts on a handle.

### Gaps
- I did not fetch detailed docs for onX, Felt, Google My Maps, Apple Maps or Mapbox Draw. From general knowledge, Mapbox GL Draw uses click-to-add vertices, midpoint handles and direct vertex selection. This is not verified here.
- I found no published study of GNSS-walked boundaries versus imagery-drawn boundaries for reforestation blocks.
- I found no study on glove-specific touch accuracy on capacitive phones.
- I did not retrieve QField stream digitizing, GNSS averaging specifics or a magnifier feature.

## 2. Bottom sheets plus map layouts (detents, visible map, gesture conflicts)

### Takeaway
Apple's HIG defines resizable sheets with system detents: large (full) and medium (about half). It recommends a grabber and swipe-to-dismiss, and allows nonmodal sheets that let people keep interacting with the parent view. Apple Maps and Find My stack sheets for drill-down over a live map. Apple gives no specific HIG guidance for map-hosting sheets.

### Cited Findings
- iOS sheets can be modal or nonmodal. A nonmodal sheet lets people act on the parent view without dismissing the sheet. — [Apple HIG, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets.md)
  - Implication for a field crew app: the piece and cache detail sheet must be nonmodal, so the map behind it stays pannable while the crew boss edits counts or assignments.
- The system defines two detents: large (fully expanded) and medium (about half). Custom detents are allowed. The HIG says to "consider supporting the medium detent to allow progressive disclosure", to include a grabber (which can be tapped to cycle detents and works with VoiceOver), and to support swipe-to-dismiss, confirming unsaved changes if needed. — [Apple HIG, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets.md)
  - Implication for a field crew app: use three resting heights. A small custom "peek" shows a summary such as "Piece 7 · Jake · 1,800 spruce". Medium shows details. Large shows the full list. Show the grabber, and confirm before discarding edits.
- The HIG says to display only one sheet at a time and to consider alternatives such as full-screen views for complex or prolonged flows. — [Apple HIG, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets.md)
  - Implication for a field crew app: drawing a piece's geometry should be a full-map edit mode with a compact toolbar, not a task inside a sheet. Use the sheet afterwards for attributes such as species, density and assignee.
- Apple Maps and Find My use stacked sheets that slide up from the bottom for hierarchy over a map. An Apple DTS engineer said the HIG has no specific guidance for this and that the choice depends on the app, suggesting a NavigationStack or a TabView/sidebar. — [Apple Developer Forums thread 794346](https://developer.apple.com/forums/thread/794346)
  - Implication for a field crew app: a single sheet containing a NavigationStack (List → Piece → Planter) is acceptable and simpler than stacking sheets.
- On iPadOS, the HIG prefers the page or form sheet styles. — [Apple HIG, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets.md)
  - Implication for a field crew app: on iPad, use a sidebar or inspector next to the map for planning, not a bottom sheet.

### Inferences
- Gesture conflict: vertical drags on the sheet resize it, and drags on the map pan it. Keep the map's interactive area above the sheet's top edge, and offset the map's centre or padding so the selected feature isn't hidden under the sheet. When a sheet opens, re-centre the selected feature in the visible map area.
- With gloves, the sheet's grabber and detent changes should also respond to taps, not only drags.

### Gaps
- I found no published quantitative research on how much map should stay visible above a bottom sheet. Google Maps and Uber layouts were not documented in sources fetched here.

## 3. Map gesture conflicts, follow-me, heading-up vs north-up, compass, distance and bearing to a target

### Takeaway
Research generally finds heading-up (track-up) maps better for immediate navigation and north-up better for situation awareness and building a mental map. A field study at Bath found that physically rotating the device worked best among the rotation methods tested.

### Cited Findings
- A field experiment compared physical device rotation, manual button rotation and automatic compass rotation against a north-up baseline for pedestrian navigation. Physical rotation worked best, especially when the app showed a wider map area. — [Univ. of Bath research portal](https://researchportal.bath.ac.uk/en/publications/comparing-physical-automatic-and-manual-map-rotation-for-pedestri/)
  - Implication for a field crew app: default to north-up with a heading cone on the user dot. Planters can turn their bodies and phones, and the map stays stable for their mental model of the block. Offer heading-up as a single toggle.
- A TNO study compared heading-up and north-up mobile maps for first responders doing search and rescue, and added tactile waypoint cues. It framed north-up as generally better for situation awareness and heading-up as better for navigation. Results were not available in the abstract. — [TNO repository](https://repository.tno.nl/islandora/object/uuid:a9f89882-e8cc-4876-8a16-5bff1f8c1b03)
  - Implication for a field crew app: the crew boss watches the whole crew for situation awareness, so use north-up. A planter heading to a cache needs navigation, so heading-up is optional. Haptic cues ("you're at the cache" or "you left your piece") could reduce how often planters look at the screen.
- Recent work, such as the 2025 "How street–building geometry modulates the effectiveness of smartphone map orientation methods in direction judgment" and Nottingham's research on off-screen landmark persistence, studies orientation effects. — [CMS Conferences open access](https://openaccess.cms-conferences.org/publications/book/979-8-950676-05-5/article/979-8-950676-05-5_8); [Nottingham repository](https://nottingham-repository.worktribe.com/file/7053997/1/Supporting%20spatial%20orientation%20during%20route%20following%20through%20dynamic%20maps%20with%20off%20screen%20landmark%20persistence) (titles only; not fetched)
  - Implication for a field crew app: when the planter's cache or piece is off-screen, show an edge-of-screen arrow with distance, so the off-screen landmark stays visible.

### Inferences
- "Where am I relative to my cache": show a compact chip such as "Cache B · 140 m · NE" with a bearing arrow that rotates with device heading, plus a tap to centre on both the user and the target. A dedicated compass view is useful in dense forest where imagery is ambiguous.
- Follow-me mode should drop out on any manual pan and show a clear "re-centre" button. That is the standard pattern in Apple and Google Maps, though I did not source it here.

### Gaps
- I did not retrieve the full results for the TNO and Bath studies.
- I did not find compass or bearing UI studies specific to forestry.
- I found no sourced research on gesture discoverability, such as rotate or two-finger tilt.

## 4. Cartographic design for sun readability and colorblind-safe symbology

### Takeaway
Use redundant encoding (shape, pattern or label plus colour), colorblind-safe palettes such as ColorBrewer, label halos for contrast against imagery, and a muted base under strong operational symbols.

### Cited Findings
- About 300 million people have colour vision deficiency, including roughly 8% of men. Don't let colour be the only encoding; add shapes, icons, patterns or size. — [Esri ArcGIS Blog, Accessibility essentials](https://www.esri.com/arcgis-blog/products/instant-apps/mapping/accessibility-essentials-for-gis-and-mapping)
  - Implication for a field crew app: planting crews are mostly male, so expect about 1 in 12 planters to have CVD. Identify pieces by label (piece number and planter initials) and hatch pattern, not by fill colour alone. Hazards need a distinct shape, such as a triangle, as well as red.
- The ColorBrewer schemes are colorblind-safe and are the defaults in ArcGIS Pro. Esri advises muted base maps, such as Light Grey Canvas, when symbols carry the meaning, or Enhanced Contrast base maps when detail matters. — [Esri ArcGIS Blog](https://www.esri.com/arcgis-blog/products/instant-apps/mapping/accessibility-essentials-for-gis-and-mapping)
  - Implication for a field crew app: draw the planter-assignment categorical colours from a ColorBrewer qualitative CVD-safe set, which limits you to about 6–8 distinct colours. Beyond that, rely on labels.
- Halos "increase contrast against the underlying basemap or the data". Esri also recommends emphasising the featured area and reducing clutter around it. — [Esri ArcGIS Blog](https://www.esri.com/arcgis-blog/products/instant-apps/mapping/accessibility-essentials-for-gis-and-mapping)
  - Implication for a field crew app: give every label over satellite imagery a thick dark or light halo. Dim pieces not assigned to the current user, and draw "my piece" with a heavy outline.
- Minnesota IT Services and Wisconsin DOT publish map accessibility guides. — [MN.IT map design guide](https://mn.gov/mnit/assets/Accessibility%20-%20map-design-guide%20%28updated%29_tcm38-565153.pdf); [WisDOT map accessibility guidance](https://wisconsindot.gov/Documents/doing-bus/eng-consultants/cnslt-rsrces/tools/pi/map-accessiblity-guidance.pdf) (titles only; not fetched)

### Inferences
- Bright sun washes out mid-tones and saturation. Thick strokes (at least 3 pt piece outlines), dark-cored symbols with white outlines, and high luminance contrast (not just hue contrast) are the safe choices. Satellite imagery is mid-to-dark and busy, so overlays need both a light and a dark edge, a "casing", to read against any patch.
- A light UI chrome with a strong-contrast or "outdoor" theme generally reads better in direct sun than dark mode. Dark mode is mostly useful for pre-dawn starts. I found no sourced study for this.
- Keep layers minimal: my piece, caches, hazards and my position. Neighbouring pieces, other planters and contours can be toggled.

### Gaps
- I did not fetch Brewer's own ColorBrewer site or papers on outdoor display legibility, such as sunlight contrast-ratio studies.
- I have no sourced minimum symbol size in mm for outdoor use.
- I have no sourced evidence comparing dark and light base maps outdoors.

## 5. Showing live and stale positions of people

### Takeaway
Well-established systems mark staleness explicitly. Mapbox's location component has a "stale state timeout" after which the icon renders as stale. ATAK uses Cursor-on-Target "stale" times and a marker refresher. Find My shows "Live" vs last-known locations with timestamps. For LoRa tags that report infrequently, staleness must be a first-class visual state.

### Cited Findings
- Mapbox Maps SDK LocationComponentOptions has `staleStateTimeout`: the delay in milliseconds, counted from the last location update, after which the location icon is considered stale and renders differently. — [Mapbox docs](https://docs.mapbox.com/android/maps/api/10.0.0-beta.12/-mapbox%20-maps%20-android/com.mapbox.maps.plugin.location/-location-component-options/stale-state-timeout.html)
  - Implication for a field crew app: give each planter marker at least three states: fresh (under 1 LoRa interval), aging (1–3 intervals) and stale (over 3 intervals). Show stale as hollow or greyed, with a "12 min ago" label.
- ATAK's API includes a `CotMarkerRefresher` class tied to CoT marker staleness. The ATAK user guide documents stale markers. — [ATAK javadoc](https://toyon.github.io/LearnATAK/atak_resource/v4.5/atak-javadoc/com/atakmap/android/cot/CotMarkerRefresher.html); [ATAK User Guide](https://toyon.github.io/LearnATAK/atak_resource/v4.5/ATAK_User_Guide.pdf) (search results; I did not read the specific stale rendering)
  - Implication for a field crew app: model each position report with an explicit stale-at time, as CoT does, instead of inferring staleness in the UI.
- Apple Community threads discuss Find My's "Live" label and blue accuracy circle, and the accuracy of "last location" when an approximate location is shown. Life360 publishes explainers on accuracy. — [Apple Community: Find My "Live" and blue circle](https://discussions.apple.com/thread/254561109); [Life360 accuracy](https://www.life360.com/learn/life360-accuracy) (titles only; not fetched)
  - Implication for a field crew app: draw an accuracy circle sized to the tag's reported horizontal error. A position with a big circle should look uncertain, not precise.

### Inferences
- Inactivity alerts should be phrased carefully. "No movement 25 min" is different from "no signal 25 min", because LoRa dropouts in gullies would otherwise trigger false alarms. Show both the last-heard time and the last-moved time.
- A short breadcrumb trail, such as the last 30–60 minutes with fading opacity, helps the crew boss see whether a planter is working a piece in lines or sitting still.
- Privacy: planters are employees, often young and paid piece-rate. Make it visible when tracking is active, and show positions only during shift hours. I did not find a source on planter attitudes; general location-sharing apps make sharing status explicit.
- Clustering: with crews of about 10–30, avoid clustering at normal zoom. Use initials badges with collision offsets.

### Gaps
- I did not retrieve Strava Beacon, Garmin inReach MapShare or Zoleo UI specifics.
- I found no research on staleness encodings, such as fade versus timestamp versus hollow, in fleet tracking.
- I found no studies on workplace tracking privacy perceptions specific to reforestation.

## 6. Offline maps and base map choices for forestry; import UX

### Takeaway
Forestry field users depend on georeferenced PDFs and GeoTIFFs (the Avenza model) and shapefile overlays used fully offline. An app for planting contractors needs to accept licensee-provided maps and boundaries, not just its own tiles.

### Cited Findings
- Avenza Maps imports custom georeferenced maps in GeoPDF, GeoTIFF and JPG formats and works "100% offline" with GPS. It adds shapefiles for points, lines and areas, converts GPS tracks into areas, exports areas as shapefiles, and supports custom collection schemas and team sharing. Its forestry page refers to "Avenza Maps Pro". — [Avenza forestry page](https://store.avenza.com/pages/forestry)
  - Implication for a field crew app: licensees (forestry companies) already hand contractors GeoPDF block maps and shapefiles. Supporting GeoPDF and GeoTIFF as a base layer, plus shapefile and KML import for block boundaries, removes a reason for crews to keep Avenza alongside the app.
- US agencies use Avenza for wildland fire and field work, for example the NIFC Great Basin "Avenza Tech Cafe", NPS guides and UConn field guides. — [NIFC GBCC doc](https://gacc.nifc.gov/gbcc/dispatch/wy-tdc/documents/administrative/FLN_Avenza_Tech_CafeJHattersleyNov2016.pdf); [UConn Avenza Field Guide](https://nrca.uconn.edu/wp-content/uploads/sites/3424/2022/07/Avenza-Maps-Field-Guide.pdf) (titles only; not fetched)

### Inferences
- Base map choice: recent satellite imagery is best for drawing pieces, because it shows cutblock edges, roads and slash piles. Topo with contours is best for planters navigating steep ground. Licensee PDFs carry the authoritative block boundaries and treatment units. Offer all three, with a one-tap toggle and a per-layer "downloaded" status.
- Import UX: let the crew boss pick a file in the iOS Files app, auto-detect the coordinate reference system, preview it on the map, and confirm the layer name. Then offer "convert these polygons to pieces".

### Gaps
- I did not verify current offline tile download or licensing UX for Gaia, onX or Field Maps.
- I did not verify current imagery currency or licensing for Apple, Mapbox or Esri imagery for offline use.
- I did not research GeoPDF parsing libraries for iOS.

## 7. Map and list duality

### Takeaway
The sources I found say little directly about this. Apple's own pattern pairs a map with a list or detail in a sheet, which supports a "both, linked" design.

### Cited Findings
- Apple Maps and Find My present lists and drill-down in sheets layered on a live map. — [Apple Developer Forums thread 794346](https://developer.apple.com/forums/thread/794346)
  - Implication for a field crew app: show a "Pieces" and "Planters" list in the sheet. Selecting a row highlights and frames it on the map, and tapping a map feature scrolls the list to it.

### Inferences
- Lists suit tasks about attributes and totals: total trees per species, which planters are unassigned, which caches are low, and sorting planters by last-heard time. Maps suit tasks about space and adjacency: drawing, walking to a cache, and seeing gaps between pieces.
- Inactivity alerts belong in a list sorted by severity and recency, with "show on map".

### Gaps
- I found no sourced HCI study comparing map and list task performance for this domain within the call budget.
