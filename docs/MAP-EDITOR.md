# Map editor: undo, redo and corner editing (Dec 17)

Max asked for "standard editing keys, I want to undo" and for the piece and cache editor to go
from demo to product.

## What good field map editors do

Looked at the editors crews already use on phones and tablets:

- **Fulcrum** (mobile geometry editor): tap to add a vertex, a "+" handle at the middle of each
  edge to add one there, pick a vertex and use the trash button to delete it, Undo and Redo in
  the top bar, live area and length while editing, and a save-or-discard choice on Cancel.
- **Mergin Maps** (QGIS in the field): add corners by tapping or with a crosshair, Undo and
  "remove last vertex" while drawing, and an "Edit geometry" mode to move, add and remove
  vertices of an existing shape, or redraw it.
- **ArcGIS Field Maps / geometry editor samples**: vertex editing with selectable vertices,
  midpoint insert, delete-vertex, undo and redo, and snapping.

What they share, and what the Blockline editor now does:

| Pattern | Blockline |
| --- | --- |
| Undo and Redo for every change | Undo and Redo buttons under the tools, plus a "Deleted Piece 3 · Undo" line after each change |
| No "Are you sure?" before a delete | Delete is immediate and can be undone (planters' assignments come back too) |
| Edit an existing shape's corners | "Corners" on a selected piece or hazard area |
| Move a corner | Tap a corner to pick it up, then tap where it goes |
| Add a corner | Tap the "+" in the middle of an edge |
| Delete a corner | Pick it up, then Delete (never below 3 corners) |
| Undo inside the shape edit | Undo and Redo on the edit bar |
| Live area | Shown in the banner while drawing and reshaping |
| Stop bad shapes | Done is off while two edges cross (a bow-tie can't be measured) |

Corners move by tap, not drag. A drag fights the one-finger pan of the map, and a tap puts the
corner exactly under the finger, which is what Fulcrum's tap mode does too. Drag can come later
if crew bosses ask for it.

## How it is built

- `src/ui/plan/editHistory.ts`: undo and redo over whole plan snapshots, with labels. Plan
  content is small, so snapshots are exact and cheap. 50 steps are kept. Tests in
  `editHistory.test.ts`.
- `src/map/ringEdit.ts`: the corner editor as a pure reducer (pick, move, insert, delete, undo,
  redo), hit-testing for corners and "+" handles, and the crossing check. Tests in
  `ringEdit.test.ts`.
- `src/map/useRingEdit.ts`: the hook both map renderers use, and the banner text.
- New `edit-polygon` map mode in both `ImageMap` (picture map) and `BlockMap` (MapLibre).
- `PlanMapEditor` records every change it makes (add, edit, move, reshape, note, planters,
  delete) and shows Undo and Redo. History is kept per screen and resets for another block.

## Not done yet

- Not run on a phone or simulator. The logic is tested; the taps and layout are not.
- Dragging a corner, snapping to other pieces' edges, and splitting a piece.
- Undo history is lost when the screen closes. The draft itself is saved as before.
