# Task 6 report: quest route worker

Status: DONE
Commit: 2b3ea34 `feat: quest route worker with one-time data load`

## Files
- `src/engine/questWorkerCore.ts` (side-effect free): exports `PlanRequest`, `WorkerResponse`, `LoadedData`, `loadData(fetchFn, baseUrl)`, `handlePlan(state, req)`, `createHandler(post, load)`.
- `src/engine/quest.worker.ts` (thin adapter): `createHandler(msg => self.postMessage(msg), loadData(fetch, `${import.meta.env.BASE_URL}data/shoreline/`))`, `self.onmessage = e => onPlan(e.data)`.
- `tests/engine/quest.worker.test.ts`: imports only the core.

## Behaviour
- `loadData` fetches the 5 files in parallel. Any `!res.ok`, network failure, or JSON parse failure rejects with `"<file> 불러오기 실패: <reason>"` (e.g. `cost-grid.bin 불러오기 실패: HTTP 404`). Matrix byte length != n*n*4 rejects with `distance-matrix.bin 크기 불일치: ...`. Cost-grid size mismatch rejects via the existing `parseCostGrid`.
- `handlePlan` = `planQuestRoute(state.data, state.meta, state.dist, state.grid, req.spawnPoiId, req.taskIds, req.doneObjectiveIds)`.
- `createHandler(post, load)`: on load success posts `{type:'ready', data}` once; on failure posts `{type:'error', message}` (no requestId). Each `plan` request is chained on the same load promise, so requests arriving before load are answered after `ready`, in arrival order (then-callbacks on one promise run in registration order; ready's is registered first). `result` carries `requestId` and `ms` measured around `handlePlan` only. A throw from `handlePlan` becomes `{type:'error', requestId, message}`; after a failed load every request answers `{type:'error', requestId, message:'데이터를 불러오지 못했습니다'}`. Worker never dies.

## Verification
- `npx vitest run`: 12 files, 103 tests pass (8 new: loadData success / 404 names file / broken JSON names file / wrong matrix length; handlePlan pass-through vs direct planQuestRoute; handler queued-before-ready ordering + post-load request, handlePlan throw -> error with requestId (real A* failure via all-blocked grid), load failure -> error without requestId then "데이터를 불러오지 못했습니다").
- `npx tsc -b`, `npm run lint`, `npm run build`: clean.
- Smoke (not committed): `loadData` over the real `public/data/shoreline/` files via a disk-backed fetch -> n=242 = pois.length; `handlePlan` for first spawn + 5 quests -> 7 stops, exit 238, 2666 m, 46 ms in Node.

## Notes / concerns
- The worker is not in the build output yet because nothing references it; Task 8 creates it with `new Worker(new URL('../engine/quest.worker.ts', import.meta.url), { type: 'module' })`.
- Not added (not requested): a check that `meta.n === data.pois.length` at load. A stale matrix vs quests.json would currently surface only as wrong/odd routes or an A* throw per request. One-line addition if wanted.
- Base URL uses `import.meta.env.BASE_URL` (Vite default `/`), so the worker fetches `/data/shoreline/...` as phase 1 did.
