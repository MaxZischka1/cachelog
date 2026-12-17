# Hand-drawn pieces with notes

Max, Dec 16: "A human can draw the map it doesn't need to be the app which may get it wrong."

The crew boss draws each piece and adds a note. The app does not decide what the pieces are.

## What changed

- **Draw piece is the main tool.** The first button on the plan map is now "Draw piece" (it was "Draw area"). Drag a finger around the piece. The chooser that follows lists Piece first, then Piece with its own cache, then Hazard zone. Tapping corners is still under More.
- **A note straight after drawing.** When a new piece saves straight away (it copies the last piece's prescription), a short sheet asks "What should the crew know?". Skip leaves the piece without a note. The first piece of the day still opens the full piece form, and its note field now sits right under the name.
- **Notes on the map panel.** Selecting a piece or cache shows its note, or "Add a note for the crew". Tap it to write or change the note.
- **Planters see the notes.** The planter's Plan screen already showed the plan note and their piece's note. It now also shows their cache's note. Note changes already appear in the crew boss's review list before publishing.
- **Imported shapes are a guide, not pieces.** When a GeoPDF, KML or GeoJSON has shapes, they go on the map as an outline. The prompt now defaults to "Draw them myself". "Add as pieces" is still there for a map whose shapes are right.

## Not changed

- The data model. `Piece.notes` and `Cache.notes` already existed, so plan files stay compatible both ways.
- The GeoPDF layer guess (`bestPlantingLayer`). It still picks which layer to draw as the outline.

## Ideas for later

- Show a small note mark on pieces that have a note, on both map types.
- Snap a hand-drawn edge to the imported outline when it runs close, so tracing is quicker.
