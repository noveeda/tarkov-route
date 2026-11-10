# Task 2 report: point-to-point distance matrix

Status: DONE_WITH_CONCERNS
Commit: 97fc9d1 `feat: precompute Shoreline point-to-point distance matrix`

## What was done
- `scripts/build-distance-matrix.ts`: exports `MatrixMeta` and `buildDistanceMatrix(grid, pois)`.
  - Snap: `svgToCell` then `snapToWalkable(grid, col, row, 10 / cellSize, idx => labels[idx] === largest)`, the same rule phase-1 `route.ts` used.
  - `dist` is a Float32Array of n*n (row-major) filled with Infinity. The diagonal is 0 for every snapped POI. Dijkstra runs only from snapped objective/exit POIs. Each pair is read once and written to both `[i][j]` and `[j][i]`, so the matrix is exactly symmetric. Spawn rows and columns come from the objective/exit runs, and spawn-to-spawn pairs stay Infinity. An unsnapped POI's row and column (diagonal included) stay Infinity. Each `DistanceField` is local to one loop iteration and is dropped after its row is read.
  - `main()` reads `cost-grid.json/.bin` and `quests.json`, then writes `distance-matrix.bin` (`Buffer.from(dist.buffer)`, LE Float32) and `distance-matrix.json` (`MatrixMeta`). It prints n, the number of moved POIs and the largest move, each unsnappable POI with its label, and the elapsed time.
- `package.json`: `build:matrix` and `build:data` (grid → quests → matrix).
- `tests/scripts/build-distance-matrix.test.ts`: 6 tests covering the brief's 5 cases plus n and size. They use the brief's 5x5 grid. The out-of-radius case is a 1-row grid with 15 blocked cells and then one open cell: point 0 cannot snap, so its row and column are Infinity including the diagonal, while point 1 snaps and has a 0 diagonal.
- `src/engine/components.ts`, `src/engine/dijkstra.ts`: added `.ts` extensions to the relative imports. Without them `tsc -p tsconfig.node.json` fails under nodenext once a script imports these files. This follows the precedent of commit aa66cdb, which did the same for grid.ts.

## Verification
- The new test file failed first because the module was missing. After implementation it passes 6/6, and the full suite passes 74/74 across 10 files.
- `tsc -p tsconfig.node.json --noEmit` OK, `tsc -b` OK, `oxlint` clean with exit 0.
- Step 5 `npm run build:matrix` on real data:
  - n = 242 (matching the POI count), matrix 242×242, `.bin` = 234,256 bytes = 242²·4.
  - **Total 10.2 s** (target is under 3 min).
  - 13 POIs moved (max 7.9 m); **10 could not be snapped**:
    - #141 Nothing Fishy About This · q14_11_jeep (expected)
    - #145, #146, #148, #149, #152, #156, #157 Serious Allegations · "Locate and obtain the hard drive at the old house on Shoreline"
    - #201 예의상 방문 · huntsman_024_2
    - #217 Small Business - Part 3 · unkown_mark_2
  - Sanity checks:
    - Spawn #0 (1402,616) → nearest exit #237 Railway bridge (1529,713): cost 173.8 against a straight-line 159.8 m.
    - Spawn #1 → Road to Customs: 126.8 against 119.7 m.
    - Spawn #2 → Tunnel: 157.5 against 149.4 m.
    - The real matrix is exactly symmetric.
    - No Infinity appears between two snapped POIs, as expected since everything is in one component.

## Concerns
1. **9 more unsnappable POIs than the expected 1.** Except for the jeep, they sit inside buildings: either the cell itself is a building cell (cost 20) or there is a walkable cell within 10 m. Those cells belong to small sealed components of 73 to 139 cells, and the largest component is 11 to 43 m away. In other words, the cost grid has buildings whose interiors are fully enclosed, with no door gap. The result for objectives:
   - Serious Allegations still has 6 of its 13 candidates reachable.
   - 예의상 방문 (huntsman_024_2) and Small Business - Part 3 (unkown_mark_2) each have a single candidate, so they become entirely "도달 불가", like the jeep.

   I did not change the controller's binding snap rule. Possible fixes are door gaps in the grid build, or a wider radius / "nearest largest-component cell" rule for points inside buildings. That is a controller/user decision.
2. Interface note: `cellToSvg` is used only for the move-distance printout.
3. I did not post an Orca worktree comment, to avoid overwriting the controller's status on the shared worktree.

---

## Fix report: controller ruling on unsnappable POIs

Commit: d13510a `feat: widen objective snap radius to 30 m and record snap distance`

### Changes
- Objective POIs that fail the 10 m snap now retry with a 30 m radius (`30 / cellSize` cells) into the largest component. Spawns and exits still use only 10 m.
- `MatrixMeta.snapMeters: Array<number | null>` is new. It holds the Euclidean distance from the POI's original (sx, sy) to the centre of its snapped cell, and is null when the POI could not be snapped.
- The build output now lists every POI moved more than 10 m (with its distance) and every unsnapped POI.

### Tests
- The "beyond radius" test now uses 35 blocked cells, which is beyond 30 for an objective. It also asserts `snapMeters` is null.
- The new pocket grid is `'.' + 15×'#' + '.....'`, giving a 1-cell pocket at col 0 with the largest area at cols 16 to 20:
  - Objective at col 0: snaps to (16,0) with snapMeters 16 (> 10). Its distance to the exit is 4 (finite) and its diagonal is 0.
  - Spawn at col 0: stays null, its snapMeters is null, and its whole row and column are Infinity.
  - The exit was never moved, so its snapMeters is 0.
- Against the previous implementation 4 tests fail. With the new one 9/9 pass, and the full suite passes 77/77. `tsc` (node and `-b`) and `oxlint` are clean.

### Real data (`npm run build:matrix`)
- n = 242. 19 POIs moved, **6 snapped with snapMeters > 10**, **4 unsnapped**. **Total 10.9 s.**
- Snapped with snapMeters > 10 ("근사 위치"):
  - 22.2 m #141 Nothing Fishy About This · q14_11_jeep
  - 17.4 m #146 Serious Allegations · hard drive at the old house
  - 10.8 m #148 Serious Allegations · hard drive at the old house
  - 26.7 m #157 Serious Allegations · hard drive at the old house
  - 26.8 m #201 예의상 방문 · huntsman_024_2
  - 25.1 m #217 Small Business - Part 3 · unkown_mark_2
- Still unsnapped: #145, #149, #152 and #156 Serious Allegations · hard drive at the old house. Their nearest main-area cells are about 37 to 43 m away. The objective still has 9 of 13 candidates reachable, so no objective is now entirely unreachable.

### Concern
- q14_11_jeep (#141) now snaps at 22.2 m. The plan's Review Focus 3 and the brief's Step 5 used it as the example of an unreachable target. Later tasks (5 and up) should not assume the jeep is unreachable on real data. The unreachable path still needs unit-test coverage with synthetic data.
