# Task 7 report: app state reducer with localStorage persistence

Status: DONE
Commit: caec770 feat: app state reducer with localStorage persistence

## Files
- `src/app/state.ts` (new): `AppState`, `Action`, `reducer`, `loadState`, `saveState`, `nextStopIndex`, exactly as the brief's interface. Pure module, no React/window; storage injected.
- `tests/app/state.test.ts` (new): 31 tests (incl. an 8-case `test.each` for wrong shapes).

## Behavior
- `toggleTask`: toggles selection; clears `route`, `spawnPoiId`, `pendingRequestId` (Review Focus 1). `doneObjectiveIds` untouched. Works on completed tasks too (just selects).
- `setSearch`: only `search`.
- `pickSpawn`: sets spawn + pending, route null.
- `routeResult`: applied only if `requestId === pendingRequestId` (then pending null); otherwise returns the same state object.
- `resetSpawn`: clears spawn, route, pending; keeps selection.
- `toggleObjectiveDone`: toggles membership; route untouched.
- `markTaskCompleted`: adds to `completedTaskIds` (no duplicates), removes from selection; if it was selected, clears route/spawn/pending like `toggleTask`. `doneObjectiveIds` kept.
- `endRaid`: clears spawn, route, doneObjectiveIds and also `pendingRequestId`; keeps selection and completedTaskIds.
- `nextStopIndex`: first stop whose objectiveId is not done; null if no route or all done.
- `saveState`: writes only `{selectedTaskIds, spawnPoiId, doneObjectiveIds, completedTaskIds}` to `tarkov-route.v1.state`; null storage is a no-op; any setItem exception swallowed.
- `loadState`: null storage / getItem throws / missing key / broken JSON / wrong shape -> empty state. Wrong shape = not a plain object, any of the three id fields missing or not an all-string array, or `spawnPoiId` not null/integer. Well-typed but unknown ids (tasks, objectives, spawn) are silently dropped. `route`/`pendingRequestId` null, `search` ''.

## Tests (key ones)
- late result after selection change is ignored (pickSpawn req 1 -> toggleTask -> routeResult req 1 -> route still null)
- stale result after re-picking spawn ignored, pending kept
- selection change during raid clears route/spawn/pending
- broken JSON -> empty; 8 wrong-shape cases -> empty; null storage / throwing getItem / absent key -> empty
- vanished task/objective/spawn ids dropped
- save -> load round-trip restores selection/spawn/done/completed (refresh, Review Focus 4)
- save writes only the 4 fields under the one key; quota exception and null storage don't throw

## Verification
- `npx vitest run`: 13 files, 134 tests passed (state.test.ts 31). Before implementation, the test file failed on the missing module.
- `npx tsc -b`: clean. `npm run lint` (oxlint): clean.

## Judgment calls / concerns
1. `endRaid` also clears `pendingRequestId` (brief lists spawn/route/done only). Otherwise a result in flight at endRaid would set a route while spawn is null.
2. `markTaskCompleted` on a task that is not selected only adds it to completed and leaves the route alone, because the selection did not change. The caller's note said it clears route/spawn/pending "like toggleTask"; I apply that only when the selection actually changes.
3. Element-type mismatches (e.g. a number inside `selectedTaskIds`) count as wrong shape -> whole state empty, rather than dropping that element. Only well-typed unknown ids are dropped.
4. If the stored spawn is still valid but some selected tasks vanished after a data update, the spawn is kept and Task 8 recomputes from it with the reduced selection (the route is never stored, so nothing stale is shown).
5. For Task 8: no `emptyState` export (not in the interface); `useReducer` initial state before `ready` can be `loadState(null, new Set(), new Set(), new Set())`, or Task 8 can define its own.
