# Offline maps: where things stand (Dec 17)

## Already offline
- **The block map itself.** An imported GeoPDF or GeoTIFF is rendered to a picture on the phone and embedded in the plan file, so planters get it with the plan. No signal needed.
- **Full builds (MapLibre):** Map layers > Download for offline saves a basemap pack around the block, zoom 10 to 16 (lower for large areas, see OpenFreeMap download limits below).
- **Picture map:** every basemap tile seen once is kept on the phone.

## Added on this branch
- **Download for offline now works in the picture map** (Expo Go and any build without MapLibre). It fills the same tile cache the map reads, zoom 10 to 16 around the block plus 1 km, and refuses an area over 3000 tiles. Before, the button only showed an error there.

## Canadian basemap (Dec 17)
- **Blocks in Canada now use Natural Resources Canada's Canada Base Map, Transportation (CBMT)** in the picture map, and Download for offline saves that one. Blocks elsewhere keep USGS US Topo. The choice is made from the middle of the block with a coarse border outline (`inCanada` in `src/map/style.ts`).
- **Why this one:** it is free, needs no key or account, and is under the Open Government Licence – Canada, which allows copying and commercial use with attribution. Saving tiles on the phone is copying under that licence. It is in Web Mercator, so it drops into the existing tile code. It shows roads including resource roads, water and built-up areas.
- **Detail:** cached to about 1:18,000 (zoom 15), three levels finer than USGS gives in Canada. Closer views stretch zoom 15. It has no contours or imagery.
- **Looked at and passed over:** Alberta's provincial basemaps (open licence, finer detail) are only tiled in the Alberta 10TM projection, which the tile code can't draw. OpenStreetMap's own tile servers forbid bulk offline downloads. Imagery providers need a key and a paid plan.
- **Full builds** still use OpenFreeMap (OpenStreetMap data) for their MapLibre basemap.
- **Not tested live:** my cloud computer's network can't reach the NRCan tile server, so the tile address comes from the official dataset page and hasn't been loaded on a phone yet.

## OpenFreeMap download limits (Dec 20)
Full builds save their offline basemap from OpenFreeMap. Its terms (https://openfreemap.org/tos/, checked Dec 20) allow an offline download of **at most 3,000 tiles and at most 50 MB**, made with MapLibre's built-in offline download at its default settings, and sent with a **unique User-Agent** naming the app. Bigger areas may be split into separate downloads, each started by a person. Download for offline now keeps to this:

- **Tile count, before anything downloads.** The app counts the map tiles the area needs, zoom 10 up to 16, the same slippy-map grid MapLibre uses (`planOfflineZoom` in `src/map/offlineLimits.ts`). Over 3,000, it lowers the top zoom one level at a time until the area fits, and the "Offline map ready" message says so in plain words ("close-up detail was saved to zoom 14 instead of 16"). It never goes below zoom 13 (about 1:70,000, minor roads and water): an area that doesn't fit even there is refused with a message that names the tile count and asks to remove any map layer reaching far beyond the block.
  - Rough sizes, around latitude 50, counting the 1 km margin: up to about 17 km across keeps zoom 16; about 25 to 30 km gets zoom 15; about 40 to 55 km gets zoom 14; about 60 to 75 km gets zoom 13; larger is refused.
  - The count treats every zoom level as fetched. OpenFreeMap's own data stops at zoom 14 and MapLibre stretches it closer, so levels 15 and 16 cost nothing in reality. That makes the count cautious, and dropping 16 to 14 loses no detail.
- **50 MB, while downloading.** MapLibre reports bytes saved so far (`completedResourceSize`). Past 50 MB (counted as 50,000,000 bytes) the app pauses the pack and stops. What was saved stays on the phone; the message says the download stopped at the limit and some spots may be blank without signal. A new Download for offline replaces that pack. Rural blocks rarely get near this: at 3,000 tiles it is an average of 16 KB a tile.
- **User-Agent.** Every MapLibre request to `tiles.openfreemap.org` (the map view and offline packs, on both phones) carries `User-Agent: CrewOps/<app version> (+https://github.com/MaxZischka1/cachelog)`, with the version from `expo.version` in app.json. It is set once, when the map module loads, through maplibre-react-native's `TransformRequestManager.addHeader` (`src/map/openFreeMapAgent.ts`). No native code was changed: on iOS the library sets it in MapLibre's network delegate, on Android in an OkHttp interceptor that keeps MapLibre's own request limits.
- **Parallel requests:** the app uses MapLibre's offline download without changing its settings, as the terms ask.
- **Not checked on a phone yet:** that the User-Agent replaces MapLibre's own on iOS (the library sets it after MapLibre builds the request, so it should) and on Android, and that the 50 MB stop triggers. To check, set `LogManager.setLogLevel("debug")` and watch for `Header [openfreemap-user-agent] ... APPLIED`, or watch the requests in a proxy.
- **Picture map (Expo Go) is unaffected:** it downloads from NRCan or USGS, not OpenFreeMap, and keeps its own 3,000-tile cap.
