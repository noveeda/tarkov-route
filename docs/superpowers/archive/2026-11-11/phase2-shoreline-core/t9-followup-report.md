# T9 follow-up report: conditional exits and objective progress across raids

Branch `noveeda/phase2-shoreline-core`. Started from `d07c9b0`.

## Commits
1. `b8b04a1` feat: make Cliff Descent, Climber's Trail and Pier Boat conditional exits
2. `cd453db` feat: carry objective progress across raids and plan from a spawn snapshot
3. `c30ec9a` feat: mark objectives done from the quest tab before spawning

Each commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Commit 2 was checked on its own (tsc, vitest 185/185, oxlint) with the commit 3 files stashed.

## Checks (final tree)
- `npx tsc -b`: clean
- `npm test`: 14 files, 186 tests passed
- `npm run lint` (oxlint): exit 0, no warnings
- `npm run build`: built

## A. Exits
- `src/maps/shoreline.ts` `SHORELINE_EXIT_REQUIREMENTS`:
  - `Alpinist` (Cliff Descent): `레드 레벨 + 파라코드 필요 · 방탄복 착용 불가`
  - `RedRebel_alp` (Climber's Trail): `레드 레벨 + 파라코드 필요 · 방탄복 착용 불가`
  - `Pier Boat`: `확률 개방 (열리면 초록 연막)`
- No change to `scripts/build-quest-data.ts`: any entry in the table already makes the exit `conditional` and sets `conditionReason`.
- Fixture `tests/fixtures/tarkovdev/maps.json`: two PMC extracts were added at the end, `Pier Boat` (e8) and `Tunnel` (e9). Fixture `Alpinist` is now conditional, so a plain exit (`Tunnel`) was needed to keep the "no conditionReason on a plain exit" assertion. Because they are added last, no existing POI id moves.
- `tests/scripts/build-quest-data.test.ts`: the conditional flags (8 exits), the exact reason texts for Alpinist, RedRebel_alp and Pier Boat, and the exitKey/label lists.
- RED: 2 failed (Alpinist reason `undefined`, Pier Boat reason `undefined`). GREEN: 16/16.

### Regen
`npm run build:quests`: 80 quests; 172 objectives (route 82, offRaid 32, onTheWay 58); 242 POIs (spawn 130, objective 100, exit 12).
`npm run build:matrix`: 242×242; 19 points moved, 6 by more than 10 m, 4 could not be snapped (same as before). It was run twice; the second run gave the same output. `public/data/` is gitignored, so the regenerated files are not in any commit.

Exit list after regen (id, key, label, conditional, reason):
```
230 RedRebel_alp               Climber's Trail          true  레드 레벨 + 파라코드 필요 · 방탄복 착용 불가
231 Tunnel                     Tunnel                   false
232 Rock Passage               Rock Passage             false
233 Smugglers_Trail_coop       Smuggler's Path (Co-op)  true  협동 탈출(스캐브 필요)
234 Lighthouse_pass            Path to Lighthouse       false
235 CCP Temporary              CCP Temporary            false
236 Road to Customs            Road to Customs          false
237 Road_at_railbridge         Railway bridge           false
238 Pier Boat                  Pier Boat                true  확률 개방 (열리면 초록 연막)
239 shoreline_secret_heartbeat Mountain Bunker          true  통행료: Note with code word Heartbeat ×1
240 Shorl_V-Ex                 Road to North V-Ex       true  통행료: 20,000 루블
241 Alpinist                   Cliff Descent            true  레드 레벨 + 파라코드 필요 · 방탄복 착용 불가
```

## B. Progress across raids
### State (`src/app/state.ts`)
- New fields `plannedTaskIds: string[] | null` and `plannedDoneIds: string[] | null`. They are set only while a spawn is set.
- `pickSpawn` carries `plannedTaskIds` and `plannedDoneIds` and stores them.
- New helper `withoutSpawn` clears spawn, route, pending request and the snapshot. `resetSpawn`, `endRaid` and selection changes (`toggleTask`, through `withSelection`) all use it. None of them touches `doneObjectiveIds`.
- `markTaskCompleted { taskId, objectiveIds }` also drops those ids from `doneObjectiveIds`. Spawn, route, pending request and snapshot stay. Planner passes all of the quest's objective ids (`index.quests.get(taskId).objectives`).
- `saveState` writes both snapshot fields.
- `loadState` / `parseSaved`:
  - If a snapshot field is missing or null (the old save format, or no spawn), it counts as no snapshot.
  - Any other non-string-array value makes the whole save invalid, so the app starts from the empty state, as for the other ids.
  - Ids are filtered against the current data.
  - The spawn is restored only if the spawn id is valid, `plannedTaskIds` is non-empty after filtering, and `plannedDoneIds` is present.
  - Otherwise spawn and snapshot are both cleared, and selection, done and completed ids are kept.
- **Addition not in the ruling: `doneInRaid(s, taskOf)`.** Once `markTaskCompleted` drops a quest's done ids mid-raid, that quest's stops on the still-shown route would lose their strike-through, and `nextStopIndex` would point back at them. That would break the existing mid-raid behaviour.
  - `doneInRaid` counts a route objective as done if it is in `doneObjectiveIds`, or if its quest is in `completedTaskIds` but not in `selectedTaskIds`. While a route exists, recording completion is the only way a quest leaves the selection; any other selection change clears the route.
  - A completed quest that the player re-selects is not auto-done.
  - It is used by `nextStopIndex`, `RouteList` and the `MapView` stop markers.

### View (`src/app/view.ts`)
- `planRequest(requestId, spawnPoiId, plannedTaskIds, plannedDoneIds)` sends the snapshot as `taskIds` / `doneObjectiveIds`.
- `needsReplan` also requires both snapshot fields to be non-null.
- New `objectiveProgress(quest, doneIds)` returns `{done, total}` over the route and on-the-way objectives (optional ones included), for "완료 N/M".

### Wiring
- `Planner.tsx`: `plan(poiId, taskIds, doneIds)` dispatches `pickSpawn` with the snapshot and posts the same snapshot to the worker. A spawn click uses the current selection and done ids. The restore effect re-plans from the stored snapshot. Marking objectives done mid-raid does not re-plan.
- `MapView.tsx`:
  - Stop markers use `doneInRaid`.
  - 레이드 종료 is disabled when there is no spawn; it can no longer clear anything else.
  - Confirm text: `레이드를 끝낼까요? 스폰과 루트를 지웁니다. 완료 표시는 다음 레이드로 넘어갑니다.`
- `RouteList.tsx`: the done set comes from `doneInRaid`. The toggles work as before.
- `QuestPanel.tsx` + `app.css`:
  - Each selected quest shows `완료 N/M` (amber, 11px) above its groups.
  - Route and 가는 길에 objectives are `[ ]` / `[x]` buttons that dispatch `toggleObjectiveDone`. Done rows are dim, with line-through on the text only.
  - 레이드 밖 rows are unchanged.
  - Styling follows the existing PDA look: no radius, shadow or gradient.

### Tests and RED/GREEN
- `tests/app/state.test.ts`: RED was 32 failing; GREEN is 48/48. Covered:
  - `toggleTask` clears the snapshot and keeps done ids.
  - `pickSpawn` stores the snapshot, and a later done toggle does not change it.
  - `resetSpawn` clears the snapshot and keeps done ids.
  - `markTaskCompleted` keeps spawn, route, pending request and snapshot, and drops only that quest's done ids.
  - `endRaid` keeps done ids and clears the snapshot.
  - `nextStopIndex` skips the stops of a quest recorded complete mid-raid.
  - `doneInRaid`: three cases (plain done; finished quest including on-the-way; re-selected completed quest).
  - Save includes the snapshot; the save/load round trip keeps the snapshot.
  - Unknown snapshot ids are filtered.
  - Five "no usable snapshot → spawn cleared, rest kept" cases: old format, null, all unknown, empty, `plannedDoneIds` null.
  - Unknown spawn → snapshot dropped.
  - Two malformed snapshot types → empty state.
- `tests/app/view.test.ts`: RED was 3 failing; GREEN is 29/29. Covered:
  - `needsReplan` needs the snapshot.
  - No re-plan after `markTaskCompleted` or mid-raid done toggles.
  - `planRequest` sends the snapshot.
  - A request built from state after a mid-raid toggle still uses the spawn-time done ids.
  - `objectiveProgress`.

## Smoke (headless Chrome over CDP)
Vite ran on port 5241 and Chrome on CDP port 9347, both from this checkout. Both were stopped afterwards: nothing listens on 5241 or 9347, and 5173 still answers 200. Script: `C:/Users/User/AppData/Local/Temp/claude/C--Users-User-orca-projects-tarkov-route/1c95f1c7-568f-4f3a-8b49-ab08443350c1/scratchpad/t9-smoke.mjs`. Output and screenshots are in `.../scratchpad/t9-out/` (`t9-report.json`, `t9-1-quest-tab-ticked.png` … `t9-5-all-exits.png`). No console errors.

1. **Select and tick:** selected 낚시 장비 and The Cult (`선택 2`). Before ticking, 낚시 장비 showed `완료 0/3` with 3 `[ ]` rows, and The Cult `완료 0/2` (route + 가는 길에). Ticking "해안선(Shoreline)에서 방파제 옆에 숨겨둔 보트 찾기" changed it to `[x]` and `완료 1/3`.
2. **Spawn:** clicked spawn 0. The route had 3 stops (낚시 장비 ×2, The Cult ×1), 가는 길에 "살아서 탈출하기", exit Tunnel, 1968 m. The ticked objective was not in the route. The save had matching `plannedTaskIds` and `plannedDoneIds` = [ticked id].
3. **Mid-raid done:** marked stop 01 done. It was struck through, and the route (stops, exit, meters) stayed the same.
4. **Reload:** the route was identical: the same 3 stops with 01 still struck through, Tunnel, 1968 m.
5. **레이드 종료 (confirm accepted):** the new confirm text appeared. The app went to the 퀘스트 tab with 130 spawn pins, and 레이드 종료 was disabled. 낚시 장비 showed `완료 2/3`: the pre-spawn tick and the mid-raid stop were both still `[x]`. Saved spawn and snapshot were null; done ids were kept.
6. **Conditional exits:** 6 gray pins (dim border); tooltips on hover:
   - Climber's Trail · 레드 레벨 + 파라코드 필요 · 방탄복 착용 불가
   - Smuggler's Path (Co-op) · 협동 탈출(스캐브 필요)
   - Pier Boat · 확률 개방 (열리면 초록 연막)
   - Mountain Bunker · 통행료: Note with code word Heartbeat ×1
   - Road to North V-Ex · 통행료: 20,000 루블
   - Cliff Descent · 레드 레벨 + 파라코드 필요 · 방탄복 착용 불가

   6 plain pins. In the route view with 모든 탈출구 on: 6 conditional, 1 chosen, 5 plain.
7. **Exit across spawns:** spawns 0, 17, 33, 50, 66, 83, 100, 117 and 129 all chose Tunnel. None chose Pier Boat, Cliff Descent or Climber's Trail.
8. **Extra engine sweep** (`.../scratchpad/t9-exits.mts`): every quest with route objectives (42) × every 10th spawn (13) = 546 single-quest plans, none exit-restricted.
   - Now: Rock Passage 286, Tunnel 117, CCP Temporary 68, Lighthouse_pass 39, Road to Customs 36. The three exits are never chosen.
   - Same data with Pier Boat and Alpinist marked unconditional again: Pier Boat would have been chosen 105 times. This confirms the change matters.

## Concerns
- **`doneInRaid` was added beyond the ruling,** to keep the mid-raid strike-through and next-stop behaviour after `markTaskCompleted` drops done ids (see above). Without it, recording a quest complete mid-raid would un-strike its stops.
- **Old saves:** a save from before this change that has a spawn but no snapshot loads with the spawn cleared, so the player picks the spawn again. Selection and done ids are kept.
- **`endRaid` and `resetSpawn` now do the same thing to state.** Only the button label and the confirm prompt differ.
- **Possible effect on the 5173 server:** starting the smoke Vite on 5241 printed "Re-optimizing dependencies because vite config has changed", and both servers share `node_modules/.vite`. The 5173 server kept answering 200, but a browser open on 5173 may have done one dependency reload.
- **Git mistake, recovered:** a failed `git apply --cached` was followed by `git stash --keep-index` with nothing staged, which stashed the uncommitted work for a few seconds before `git stash pop` restored it. During that window the 5173 server served HEAD files. Nothing was lost.

## Files
- `src/maps/shoreline.ts`
- `src/app/state.ts`, `src/app/view.ts`, `src/app/Planner.tsx`, `src/app/QuestPanel.tsx`, `src/app/RouteList.tsx`, `src/app/MapView.tsx`, `src/app/app.css`
- `tests/app/state.test.ts`, `tests/app/view.test.ts`, `tests/scripts/build-quest-data.test.ts`, `tests/fixtures/tarkovdev/maps.json`
- Regenerated (gitignored): `public/data/shoreline/quests.json`, `distance-matrix.json`, `distance-matrix.bin`
