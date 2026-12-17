# Offline maps: where things stand (Dec 17)

## Already offline
- **The block map itself.** An imported GeoPDF or GeoTIFF is rendered to a picture on the phone and embedded in the plan file, so planters get it with the plan. No signal needed.
- **Full builds (MapLibre):** Map layers > Download for offline saves a basemap pack around the block, zoom 10 to 16.
- **Picture map:** every basemap tile seen once is kept on the phone.

## Added on this branch
- **Download for offline now works in the picture map** (Expo Go and any build without MapLibre). It fills the same tile cache the map reads, zoom 10 to 16 around the block plus 1 km, and refuses an area over 3000 tiles. Before, the button only showed an error there.

## Gap for Max to decide
- **The picture map's basemap is USGS US Topo.** It covers the US. In Canada the server has nothing past zoom 12, so close-up views around an Alberta block stretch a coarse picture. The imported block map is not affected. A Canadian basemap would fix this, for example Natural Resources Canada's topographic tiles, but its terms of use need checking before switching. This is a product decision, so nothing was changed.
