# Task 5 report — planQuestRoute / buildKit

Status: DONE_WITH_CONCERNS
Commit: 501b593 `feat: plan quest route and build kit from precomputed matrix` (base 81294a2)

## Changes
- `src/data/types.ts`: `MatrixMeta` moved here (ruling 1); `scripts/build-distance-matrix.ts` now imports it. No other script change.
- `src/engine/questRoute.ts` (new): `RouteStop` (+`approx`), `QuestRoute`, `Kit`, `planQuestRoute`, `buildKit`.
- `tests/engine/questRoute.test.ts` (new): 13 tests on a 21×11 open grid, matrix from `buildDistanceMatrix`, unsnapped/unreachable cases made by editing a copy of meta/dist.

## Behaviour
- Selected quests = `data.quests` filtered by the taskIds set (data order; unknown/duplicate ids ignored). Done objectives are dropped before everything (route groups, onTheWay, offRaid, extract exit restriction).
- Route groups: incomplete `route` objectives; candidates with `meta.snapped[id] === null` removed; an objective with none left → `unreachable` without going to the solver (ruling 3). Solver group index → objective via a separate `grouped[]` array; solver `unreachableGroups` mapped through it. `unreachable` is listed in objective order.
- Matrix index = Poi id (build script assigns id = array index; verified on real data).
- Exits: incomplete objectives with `type === 'extract'` and `exitKey` → exits whose `exitKey` is in that set, conditional allowed (ruling 5) → `exitRestricted`. No match → default (non-conditional exits) + `exitRestrictionMissing`. Unsnapped exits fall out naturally (Infinity distance).
- Spawn unsnapped → `stops: []`, `exitPoiId: null`, `legs: []`, `totalMeters: 0`, all incomplete route objectives in `unreachable`; onTheWay/offRaid and exit flags still filled.
- Legs: spawn → stops → exit (exit omitted if the solver found none), `astarPath` between consecutive snapped cells, cells → `cellToSvg`. Consecutive legs share the endpoint by construction. If `astarPath` returns null (matrix and grid from different builds) it throws.
- `totalMeters` = geometric length of the leg polylines (same meaning as phase 1 `totalMeters`), not the weighted A*/matrix cost. No Float32/Float64 equality comparisons anywhere (ruling 4).
- `approx` = `(meta.snapMeters[poiId] ?? 0) > 10`.
- `buildKit`: keys — every OR-group of every objective, de-duplicated by sorted content, first spelling kept; markers and plants summed by item id; shoot text = unique targets joined ", " + ` N명`, ` · 무기: ` unique weapons, ` · 착용: ` groups as `A + B` joined ` 또는 `.

## Judgment calls (please confirm)
1. **FIR count: per-quest max, then sum across quests** (brief says "합산"). Real data has find+give pairs of the same FIR item in one quest (e.g. "Vitamins": findItem 방진 마스크 ×4 FIR and giveItem 방진 마스크 ×4 FIR; "퍼니셔 - 파트 5" the same). A plain sum would show ×8 instead of ×4. Tested (k1: find 4 + give 3 → 4, plus k2 find 1 → 5).
2. Weapons are de-duplicated too (real data repeats short names, e.g. "Mk 16", "AUG A3"), same reason as ruling 6.
3. Wearing format: outer = alternatives ("또는"), inner = worn together ("+"), matching EFT equipmentInclusive and real data (Combat Proven `[[LBCR GE],[CPC GE],[PlateFrame GE]]`; peacekeeping `[[UNTAR, MF-UN]]`).
4. Plant/FIR alternatives (OR lists, e.g. Drip-Out 2's 12 LBT items ×50) appear as separate flat items in the kit — the fixed `ItemRef[]` shape can't express "any one of". UI (T8) may want to show this differently later.

## Tests
- `npx vitest run tests/engine/questRoute.test.ts`: 13/13 pass (initial run failed on missing module).
- Full suite 95/95, `npx tsc -b` clean, `npm run lint` clean.
- Mutation checks (each reverted): no conditional filter, wrong group→objective mapping (unreachable and stops), no snapped-null filter, no done filter, FIR last-wins, approx always false, order-sensitive key dedupe, no target dedupe — every one fails at least one test.
- The brief's 8 items map to: order+continuity, done excluded, nearer candidate, zero route objectives → nearest exit, unsnapped/unreachable (+ spawn unsnapped), exitKey (conditional exit, done extract releases restriction), exitRestrictionMissing (+ conditional not a default candidate), buildKit; plus approx.

## Real-data smoke (not committed; scratchpad script)
- Spawn "스폰 1", first 10 quests with route objectives (15 route objectives): stops 15 (1 approx), exit Tunnel, totalMeters 3476.7, legs 16 (continuous), onTheWay 3, offRaid 3, unreachable 0, **55.8 ms** warm / 80.1 ms cold (first call allocates the A* scratch).
- Same 10 + "정보의 출처" (exitKey Shorl_V-Ex, a conditional exit): exit "Road to North V-Ex", restricted true, 15 stops, 3670.8 m, 80.1 ms cold.
- All 42 quests with route objectives (82 route objectives, approximate solver), spawn "스폰 58": 82 stops (3 approx), exit Tunnel, 6388.9 m, onTheWay 11, offRaid 19, unreachable 0, 86.5 ms.
- Node timings; browser numbers come in T9.

## Concerns
- FIR per-quest max is a deviation from the literal "합산" (see 1).
- Real shoot target translation from T1 gives "아무 지역 4명" (the "Any" target key resolves to a location string) and some untranslated names ("bossStormtrooper", "Kaban Guard"). T1 data issue, not changed here.
- `planQuestRoute` throws if matrix and grid disagree; the T6 worker should catch and report.
