# Friction audit: planter and crew boss

2026-12-05. Walked the web build with the Cedar 07 demo plan at 390×844. Web uses the picture map,
not MapLibre, and none of this is verified on an iPhone yet. Tap counts exclude typing.

| Task | Before | Now |
| --- | --- | --- |
| Planter: log a bag-up (first of day) | scroll, then 1 | 1, no scroll |
| Planter: flag wasps where standing | 5 (Plan, Crew pins, Pin here, kind, Drop pin) | 2 (Flag, kind); 3 if GPS is rough or old |
| Planter: void a mistake after the undo toast | tap row, type a reason, confirm | tap row, tap a reason |
| Planter: confirm today's plan | open Plan, scroll to bottom, 1 | open Plan, 1 |
| Planter: first run after import | Pick my name, tap name | 0 when the typed name matches the roster |
| Boss: put 4 planters on a piece | Crew tab, scroll 4 cards, 4 chips | select piece, Planters, 4 chips |
| Boss: add a second cache | tool, map, fill sheet, Add | tool, map |
| Boss: add a second piece | draw, kind, fill sheet, Save | draw, kind |
| Boss: set up the crew on a new block | type every name again | 1 (copy crew) |
| Boss: publish and send | Review, Publish, alert, Share plan, Share/AirDrop | Review, Publish and send |
| Boss: start tomorrow's plan in the evening | 3 (Plan, date, Tomorrow) | 1 (Plan tomorrow) |
| Boss: read the block screen | 9-button menu | status and tiles; a big button only while editing (or before the first plan) |

Mid-day changes now go through the plan editor and the review screen. The separate quick-change
screen appears only while a different day is drafted. Tap count is the same as before.

Still slow, not yet addressed:

- On a 375×667 phone the four amounts sit below "Same as last" after the first bag-up and need a
  scroll. At 390×844 they fit. The browser has no safe-area insets, so check both on hardware.
- A new block starts with default species and no prices, even when the last block had them.
- Drawing and map taps are only checked on the web picture map; MapLibre on iPhone is unverified.
- Without radios, the plan still travels as a file that has to be AirDropped to the crew.

Not changed here: anything that needs the mesh work in
`docs/superpowers/specs/2026-12-05-mesh-sync-design.md`.
