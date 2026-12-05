# Friction audit: planter and crew boss

2026-12-05. Walked the web build with the Cedar 07 demo plan at 390×844. Web uses the picture map,
not MapLibre, and none of this is verified on an iPhone yet. Tap counts exclude typing.

| Task | Before | Now |
| --- | --- | --- |
| Planter: log a bag-up (first of day) | scroll, then 1 | 1, no scroll |
| Planter: flag wasps where standing | 5 (Plan, Crew pins, Pin here, kind, Drop pin) | 2 (Flag, kind) |
| Planter: void a mistake after the undo toast | tap row, type a reason, confirm | tap row, tap a reason |
| Planter: confirm today's plan | open Plan, scroll to bottom, 1 | open Plan, 1 |
| Planter: first run after import | Pick my name, tap name | 0 when the typed name matches the roster |
| Boss: put 4 planters on a piece | Crew tab, scroll 4 cards, 4 chips | select piece, Planters, 4 chips |
| Boss: add a second cache | tool, map, fill sheet, Add | tool, map |
| Boss: add a second piece | draw, kind, fill sheet, Save | draw, kind |
| Boss: set up the crew on a new block | type every name again | 1 (copy crew) |
| Boss: publish and send | Review, Publish, alert, Share plan, Share/AirDrop | Review, Publish and send |
| Boss: know what to do next | read a 9-button menu | one primary button that follows the plan's state |

Mid-day changes now go through the plan editor and the review screen. The separate quick-change
screen appears only while a different day is drafted. Tap count is the same as before.

Still slow, not yet addressed:

- Planning tomorrow means changing the day in the editor header each evening.
- A new block starts with default species and no prices, even when the last block had them.
- Drawing and map taps are only checked on the web picture map; MapLibre on iPhone is unverified.
- Sending the plan is still one share sheet per planter unless the radios are set up.

Not changed here: anything that needs the mesh work in
`docs/superpowers/specs/2026-12-05-mesh-sync-design.md`.
