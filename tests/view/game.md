# Forty first moves

The numbers match the tests in [game.test.mjs](game.test.mjs). Each uses the editor, catalogue data, placement checks and house history. The harness supplies pointer events, DOM controls and a projection. Shared actions run with both mouse and touch. [The camera test](scene.test.mjs) uses the real top and dollhouse cameras with a stub renderer.

**yes** worked before this pass. **now** needed a change and passes in the modules. **not yet** would mean the action still fails in the modules. There are 21 yes, 19 now and 0 not yet.

| # | First move | Result |
|---|---|---|
| 01 | Pull an object out of the drawer with the mouse | yes |
| 02 | Lift an object out of the strip with a thumb | yes |
| 03 | Swipe sideways to browse without taking anything | yes |
| 04 | Tap a card and then tap a spot in the room | yes |
| 05 | Start with a chair on an empty plot | yes |
| 06 | Turn a held piece with R before releasing | yes |
| 07 | Roll the wheel to turn the piece in hand | now |
| 08 | Tap a second finger to turn a held piece or card | now |
| 09 | Pinch to zoom without losing the piece | now |
| 10 | Pan with two fingers while carrying | now |
| 11 | Hold Shift to place more copies at the chosen angle | now |
| 12 | Place several copies on a phone using Repeat | now |
| 13 | Drag a placed piece back to the drawer, then undo | now |
| 14 | Return a new card to the drawer without placing it | yes |
| 15 | Double tap a piece to look closer | now |
| 16 | Double click a piece to look closer | now |
| 17 | Tap with two fingers to undo without confusing a pinch for a tap | now |
| 18 | Cancel a move with Escape or touch cancellation | yes |
| 19 | Copy a tinted, turned piece | yes |
| 20 | Drop a different chair from the drawer onto an existing chair | now |
| 21 | Exchange the places of two chairs in one move | now |
| 22 | Set a cup on a table | yes |
| 23 | Set a lamp on a cupboard | yes |
| 24 | Slip a rug under a table | yes |
| 25 | Line up kitchen units, including a rotated run | now |
| 26 | Use Alt or free placement to bypass snapping | yes |
| 27 | See a collision immediately and a tight aisle before letting go | now |
| 28 | Move the table with the cup on it | yes |
| 29 | Drag a door from Build straight onto a wall | now |
| 30 | Drag a window from Build straight onto a wall | now |
| 31 | Widen one end of a window while the other end stays put | yes |
| 32 | Slide a window along a wall | yes |
| 33 | Drag a finish onto a single wall | now |
| 34 | Shift-drag a finish across all walls, including existing overrides | now |
| 35 | Hold a finish to paint all the walls on a phone | now |
| 36 | Enlarge a room by pulling the wall with a cabinet against it | yes |
| 37 | Lift and move a furnished room | yes |
| 38 | Copy a furnished room with its window | yes |
| 39 | Turn a room with its contents | yes |
| 40 | Undo and redo the complete move | yes |

The wheel turns by 45 degrees, or 5 with Alt. A second finger turns by 90 degrees. A quick swipe orbits and resting a finger for 170 ms lifts an unselected piece. A 450 ms hold selects the full room for paint. Replacements require the same catalogue function and mount. Two placed pieces exchange spots when different floor models of the same function meet near their centers. An invalid fit leaves the original plan intact. A red collision is immediate. Clearance advice uses the checker after the pointer rests for 110 ms.

## Browser verification

Run `node --use-bundled-ca tests/view/game-browser.mjs` with local Chrome. It serves requests from disk, checks mouse and 390 × 844 touch with 4× CPU slowdown, and writes game-phone-*.png and game-mouse-*.png to the system temporary directory. The existing drag, drag-hand and drawer browser scripts cover the other established paths.

Browser verification is **not yet** complete. Chrome aborted at launch in the sandbox and the approval request failed. No real phone, browser screenshots or GPU frame times were verified here.
