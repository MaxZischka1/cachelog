# Offline maps: where things stand (Dec 17)

## Already offline
- **The block map itself.** An imported GeoPDF or GeoTIFF is rendered to a picture on the phone and embedded in the plan file, so planters get it with the plan. No signal needed.
- **Full builds (MapLibre):** Map layers > Download for offline saves a basemap pack around the block, zoom 10 to 16.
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
