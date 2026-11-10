# Spawn clustering + distinct markers — report

Branch `noveeda/phase2-shoreline-core`, base `c30ec9a`.

## Commits
- `6c667dc` feat: merge co-located PMC spawns into one point per 20 m cluster
- `0dcedbc` feat: give spawn, objective, stop and exit markers distinct shapes with a legend

## Checks (after the final commit)
`npx tsc -b` clean · `npm test` 14 files / 193 tests passed · `npm run lint` (oxlint) exit 0, no output · `npm run build` ok.

## Change 1 — spawn clustering (TDD)
Tests were written first and failed (5 in build-quest-data, 1 in build-distance-matrix), then passed after the implementation.

- `scripts/build-quest-data.ts`
  - New export `clusterPoints(points, meters)`: single-link clustering with union-find on horizontal (x, z) distance `<= meters`. Clusters come back ordered by their first member, and members keep their original order.
  - `SPAWN_CLUSTER_METERS = 20`. The PMC player spawn filter is unchanged. Each cluster becomes one `spawn` POI at the mean x/y/z of its members, with sx/sy from `gameToSvg` of the centroid (rounded to 2 decimals). Clusters are sorted by centroid sy, then sx, and labelled `스폰 N` (1-based).
  - floor = the most common member floor. On a tie, the first member's floor wins (`majorityFloor`).
  - Extra fields: `members` (count) and `memberPoints` (each member's SVG `{sx, sy}`, in member order).
- `src/data/types.ts`: `Poi` gains optional `members?: number; memberPoints?: Array<{ sx: number; sy: number }>` (spawn POIs only).
- `scripts/build-distance-matrix.ts`
  - Snap order is now: the POI position at 10 m; for an objective, 30 m as before; for a spawn whose centroid fails, the `memberPoints` sorted by distance to the centroid, each tried at 10 m, first success wins. Otherwise `null`.
  - `snapMeters` is still measured from the centroid (`p.sx/p.sy`), so a fallback snap shows up in the ">10 m" console list.
  - Chosen option: member positions are stored on the POI (`memberPoints`), not recomputed from raw data.
- Fixture `tests/fixtures/tarkovdev/maps.json`: adds spawn `s5` (-110, -55, 100), 10 m from `s1`. Result: 2 spawn POIs, `스폰 1` = s2 (members 1, sx 304 / sy 215) and `스폰 2` = s1+s5 (members 2, centroid sx 609 / sy 515, memberPoints [604,515], [614,515]).
- New tests:
  - Members and centroid, numbering order, and `clusterPoints` chaining: 15 m + 15 m joins, a 21 m gap splits, and exactly 20 m joins.
  - Matrix: snaps to the nearest snappable member (col 17, not col 20); all members unsnappable gives `null`.
  - Two existing assertions changed because `poi(0)` is now s2: the coordinate test, and the floor test now uses `poi(1)`.

### Regenerated data (`npm run build:quests` + `npm run build:matrix`; public/data is gitignored)
- quests.json: **138 POIs = spawn 26, objective 100, exit 12**; quests 80, objectives 172.
- Clusters: every one has exactly 5 members. Max member-to-member distance in SVG metres is 19.5. Spawn floors are 지상 and 2층.
- Matrix: all 26 spawn centroids snapped directly, 0.0–0.6 m, so the member fallback is never used on real data. Other output: 13 POIs moved, 6 moved >10 m, and 4 unsnappable objectives (Serious Allegations #41/#45/#48/#52). All of these are objectives; ids shifted because there are fewer spawns. Matrix build took about 11.8 s.

## Change 2 — marker shapes + legend
- `src/app/view.ts`: `exitMarkerStyle(p, chosenExitId)` → `{cls, size, z}`. Chosen exit: `pin-exit is-chosen`, 24 px, z 500, even when conditional. Conditional: `pin-exit is-conditional`, 20 px. Otherwise `pin-exit`, 20 px. Two tests in `tests/app/view.test.ts`.
- `src/app/MapView.tsx`
  - Spawn 16 px, chosen spawn (`pin-start`) 22 px with `S`, candidate 16 px. The other-candidate (10 px) and stop markers are unchanged.
  - Exit icon html is a fixed string: an inline `<svg>` triangle plus `<span class="pin-tag">EX</span>`. No data strings go into html; tooltips still use textContent.
  - Legend: a `<ul class="map-legend">` with the shape and 스폰 / 임무 / 정류장 / 탈출구. It sits in a new `.map-stage` wrapper (position: relative) around `.map-host`.
- `src/app/app.css` (palette tokens only, no radius except the spawn circles, no shadows or gradients)
  - Spawn: hollow khaki circle with a 2 px border, amber border on hover. `pin-start`: filled khaki circle with S in the bg colour.
  - Candidate: amber hollow diamond, drawn on `::before` with rotate(45deg). `.is-other`: opacity 0.45 and a 1.5 px border.
  - Stop: as before.
  - Exit: svg polygon with a bg fill and a 2 px stroke in `--exit-color`, which is green, or `--muted` for conditional exits. Chosen exits get a filled polygon. The `EX` tag is a small bordered box to the right of the triangle, filled green for the chosen exit.
  - Legend: bottom-left, 10 px inset, z-index 1000, `pointer-events: none`, bg with a rule-coloured border, 12 px text.
- **Bug found in smoke and fixed before commit:** my first CSS set `.pin { position: relative }`. That overrode Leaflet's `.leaflet-marker-icon { position: absolute }` (same specificity, app.css loads later), so markers stacked in document flow and drifted vertically. Shapes are now drawn on `::before` or an absolutely positioned svg inside Leaflet's own absolute element, and `.pin` gets no position. A CSS comment records why. After the fix, marker positions match the earlier t9 screenshot.

## Smoke (headless Chrome over CDP, 1600×900)
- Setup: Vite on **5247** and Chrome CDP on **9361**, both from this checkout. Both were stopped afterwards: 5247 no longer answers, no Chrome with 9361 is left, and 5173 still answers 200. The `npx` wrapper outlived the background-task stop, so both node processes (command lines confirmed `--port 5247`) were killed by PID.
- Script and results:
  - Script: `C:/Users/User/AppData/Local/Temp/claude/C--Users-User-orca-projects-tarkov-route/1c95f1c7-568f-4f3a-8b49-ab08443350c1/scratchpad/markers-smoke.mjs`
  - Run 1 (낚시 장비 + The Cult): `C:/Users/User/AppData/Local/Temp/claude/C--Users-User-orca-projects-tarkov-route/1c95f1c7-568f-4f3a-8b49-ab08443350c1/scratchpad/markers-out/`
  - Run 2 (Serious Allegations): `C:/Users/User/AppData/Local/Temp/claude/C--Users-User-orca-projects-tarkov-route/1c95f1c7-568f-4f3a-8b49-ab08443350c1/scratchpad/markers-out2/`
- Pre-route: **26 spawn circles** (16×16, radius 50%, 2 px khaki border); tooltips read `스폰 1`, `스폰 2`, `스폰 3`. 12 exits, all with an svg triangle (6 green, 6 conditional grey). Conditional tooltips keep their reasons, for example "Climber's Trail | 레드 레벨 + 파라코드 필요 · 방탄복 착용 불가".
- Legend: 4 rows (스폰 / 임무 / 정류장 / 탈출구), visible, 10 px from the map's left and bottom edges.
- Quests selected: 4 candidate diamonds (16 px, ::before rotated 45°, 2 px amber border).
- Clicked spawn 0, giving a route of 4 stops, 2114 m. Markers: 1 filled `S` circle (22 px), 2 stop squares (`1·2·3` merged next stop filled amber, and `4`), and the chosen exit Tunnel as a filled green triangle with a filled `EX` tag. 모든 탈출구 shows 12 triangles, 1 of them chosen.
- Run 2 after routing: 12 dim other-candidate diamonds (10 px, opacity 0.45) and 1 stop.
- No console errors in either run.
- Screenshots (m1–m4 plus zoom crops) checked by eye: circle, diamond, square and triangle are distinct by shape alone.

## Concerns
- Spawn POI ids changed (0..129 became 0..25) and every objective/exit id shifted. Saved localStorage `spawnPoiId` is still validated against the current spawn ids, and the route is recomputed. So after this data change, a browser that saved a spawn mid-raid either loses it (old id 26..129) or reopens on a different spawn cluster (old id 0..25). This happens once and selection and done state are unaffected (string ids). Bumping the storage key or storing `builtAt` would avoid it; not done because it was out of scope.
- Exit `EX` tags make the pre-route map busier (12 tags), and a tag can be clipped at the map's right edge for the far-east exit. The tag is a fixed 3 px right of the triangle and can overlap a nearby spawn circle (for example, the exit near the west spawn).
- A conditional (grey) triangle on light terrain has modest contrast. Its dark fill keeps it visible, but it is the weakest of the shapes.
- The legend uses the marker classes directly, so `.pin-spawn` in the legend would show a pointer cursor, except that `pointer-events: none` on the legend suppresses it.
