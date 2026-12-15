# Test maps

Realistic maps for looking at the map view in a browser or on a phone. Nothing here is a real client block.

## Source maps (committed)

All three are USGS US Topo GeoPDFs. USGS topographic maps are public domain; the USGS asks to be credited
as the source ("U.S. Geological Survey"). A few US Topo elements (some commercial road data, some Alaska
and Hawaii imagery) carry third-party copyright, named in each map's credit legend.
https://www.usgs.gov/faqs/are-usgs-topographic-maps-copyrighted

| File and URL | Where | Size | Page (pt), shape w:h | What it shows |
| --- | --- | --- | --- | --- |
| `WA_Abercrombie_Mountain_OE_N_20170313_TM_geo.pdf` https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/USTopo/PDF/WA/WA_Abercrombie_Mountain_OE_N_20170313_TM_geo.pdf | NE Washington, on the BC border | 6.5 MB | 1638 x 2088, 0.78 | Forested slopes above a reservoir. The northern half is Canada with no imagery: blank white grid. |
| `OR_Acty_Mountain_20170313_TM_geo.pdf` https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/USTopo/PDF/OR/OR_Acty_Mountain_20170313_TM_geo.pdf | S Oregon, near the Nevada line | 11.0 MB | 1638 x 2088, 0.78 | Dry rangeland orthophoto with faint topo lines: low contrast. |
| `MT_Abbott_Lake_20170504_TM_geo.pdf` https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/USTopo/PDF/MT/MT_Abbott_Lake_20170504_TM_geo.pdf | N Montana plains | 8.9 MB | 1638 x 2088, 0.78 | Eroded coulees on pale shaded relief: a bright map. |

All three are the same US Topo sheet shape (portrait quad). The aspect-ratio mix below comes from cropping them,
not from different sources: real long-thin or landscape block maps were not found openly licensed.
Directory listing for a state: `https://prd-tnm.s3.amazonaws.com/?list-type=2&prefix=StagedProducts/Maps/USTopo/PDF/WA/`
(most quads are 18 to 60 MB; these are the smaller editions).

The reader returned page-sized georeference frames (collar and legend included) for the WA, OR and MT files
but a cropped frame for the AK file. Whether page-sized is what these PDFs intend is an open question for
whoever owns the import; the app places what the reader returns.

## Not committed

- `_nogit/AK_Afognak_B-3_NW_20210803_TM_geo.pdf` (9.4 MB, mostly open water with a forested island), from
  https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/USTopo/PDF/AK/AK_Afognak_B-3_NW_20210803_TM_geo.pdf.
  Alaska US Topo can include commercially licensed orthoimagery, so it is kept out of git (the folder is gitignored).
- NRCan CanMatrix 1:50,000 sheets, for example `093a01_0100_canmatrix_geotiff.zip` (29.5 MB) under
  https://www.download-telecharger.services.geo.ca/pub/nrcan_rncan/raster/topographic/50k/093/a/01/ .
  Open Government Licence - Canada, real BC (Cariboo) terrain, but every sheet is over 15 MB and a plain request got
  403. Skipped. CanMatrix is a legacy product.
- BC cutblock or forest-district GeoPDFs: no openly licensed, directly downloadable example was found.
  Licensee block maps are private; the app's gitignored `samples/` folder is the place for them.

## Plan files (`plans/`)

"Open a map or file" with a PDF does nothing in the web build (expo-file-system is not supported on web), and
the picture map only gets its picture from a plan file. So `plans/*.cachelog` are plan files built from the PDFs:
the picture is a crop of the PDF page rendered at 72 dpi (zoomed views blur because of this test data, not the
app), the corners are interpolated from the PDF's georeference, and a six-piece block with caches, a point hazard
and an area hazard sits on the map.

| File | Picture w:h | Block | Tests |
| --- | --- | --- | --- |
| `wa-portrait.cachelog` | 0.78, whole page | 1.5 x 0.9 km | tall page, small block, big white areas |
| `mt-landscape.cachelog` | 1.96 | 2.2 x 1.1 km | wide picture on a tall phone, bright map |
| `or-long-thin.cachelog` | 6.0 | 1.8 x 0.4 km | long strip: must fill the width |
| `mt-tall-thin.cachelog` | 0.21 | 0.5 x 1.7 km | tall strip: must fit by height |

`tools/make-plans.py` and `tools/frames.json` regenerate them (and the gitignored Alaska one) when the source maps
change. Importing them in a web build needs a local-only patch to `src/ui/planFileImages.ts` that keeps the
image inline as a data URI; it is not part of the app.

`shots/` holds before and after screenshots (boss plan map and planter map, 390x844 and 375x667).
