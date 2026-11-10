# Final whole-branch review: fix report

Branch `noveeda/phase2-shoreline-core`. Base was HEAD `b6549d2`. Commits:

| commit | content |
|---|---|
| `11f8d6b` | fix: keep route and exit when recording a quest complete mid-raid (finding 1, Planner comment) |
| `ea9926c` | feat(data): readable objective labels, shoot-target table, toll details (3a, 6, toll minor) |
| `68bde37` | feat: reject a distance matrix built from another quests.json (finding 7) |
| `69e39af` | feat: one kit row per alternative item group (finding 4) |
| `d07c9b0` | feat: dim other candidates, chosen-exit-only map, objective lists (2, 3b, confirm, exit toggle, load-error hint) |

Checks at the end: `npx tsc -b` OK, `npm test` 14 files / 167 tests pass (156 before), `npm run lint` exit 0 with no findings, `npm run build` OK. Working tree clean. Generated data under `public/data/` is gitignored, so it is regenerated but not committed.

---

## 1. Recording a quest complete mid-raid

- **Change** (`src/app/state.ts`): `markTaskCompleted` adds the task to `completedTaskIds` (once) and removes it from `selectedTaskIds`. `spawnPoiId`, `route` and `pendingRequestId` stay as they are, so nothing re-plans. Clearing stays with `endRaid`.
- **Nothing else re-plans**: `needsReplan` needs `route === null && pendingRequestId === null`. Recording leaves both untouched, so the Planner effect does not fire. The stale Planner comment (~line 70) now says the effect only covers a spawn restored after a reload (the route is not saved), and that recording a quest does not re-plan.
- **Tests**:
  - `tests/app/state.test.ts`: "완료 목록에 넣고 선택에서 빼며, 스폰·루트·대기 요청은 그대로 둔다" checks that route (`toBe`), spawn and pendingRequestId 5 are kept. "마지막 선택 퀘스트를 기록해도 스폰·루트·탈출구가 남는다" replaces the old test that expected the route and spawn cleared when the selection empties.
  - `tests/app/view.test.ts`: "does not re-plan after recording a selected quest complete mid-raid" checks that `needsReplan` is false after recording one quest and after recording the last one, and that the route is the same object.
- **RED/GREEN**: RED gave 3 failures (2 reducer, 1 view). GREEN: 53/53 app tests pass.
- **Side effect**: after a page reload the restored spawn re-plans with the remaining selection, because the route is not saved. This was already the case and is not part of this finding.

## 2. Dim candidate pins once a route exists

- **Change**: new pure helper `otherCandidates(route, objectives)` in `src/app/view.ts`. It lists every candidate of each stop's objective except the chosen ones, once per POI, and also skips a spot that another stop chose. `MapView` draws each one as `pin-candidate is-other`: 10 px, 1 px amber border, opacity 0.45, no number, zIndexOffset −200. The tooltip reads `[poi label, '다른 후보 위치']`, and the POI label is now "<quest> · <objective description>" (see 3a).
- **Tests** (`otherCandidates` describe): unchosen candidates in order with dedupe, skipping a POI another stop chose; empty result when there is a single candidate or the objective is unknown.
- **RED/GREEN**: RED gave "otherCandidates is not a function". GREEN: passes.

## 3. Seeing objectives before the raid

### (a) POI labels
- **Change** (`scripts/build-quest-data.ts`): the objective spot label is always `${questName} · ${description}`. Zone ids are still used for dedupe but no longer appear in labels.
- **Test**: `목표 지점 이름은 "퀘스트 이름 · 목표 설명"`. oA1 gives `퀘스트 A · A 지점 방문`, and both oB1 candidates give `퀘스트 B · 의료 기록 찾기`.
- **RED/GREEN**: RED failed (label was `퀘스트 A · zA`). GREEN: passes.

### (b) Objective lists
- **Change**:
  - New pure helper `objectiveGroups(quest)` returns the groups 루트 / 가는 길에 / 레이드 밖 in that order and drops empty groups.
  - `QuestPanel`: each SELECTED quest row expands below its label to list the group titles and objective descriptions, with the `선택` tag on optional objectives. Unselected rows stay compact.
  - `RouteList`: a collapsed `<details class="offraid">` with summary `레이드 밖 N` lists `route.offRaid` (quest name, description, 선택 tag).
  - New CSS: `.quest-objs*` and `.offraid` (no rounded corners, shadows or emoji).
- **Test**: `objectiveGroups` checks group order, dropping empty groups, and a quest with no objectives.
- **RED/GREEN**: RED failed (not a function). GREEN: passes.

## 4. Kit alternatives
- **Change** (`src/engine/questRoute.ts`):
  - New `KitGroup = { items: {id,name}[]; count }`. `Kit.plants` and `Kit.firItems` are now `KitGroup[]`; markers are unchanged.
  - Group identity is the sorted set of item ids (`groupKey`).
  - Plants: counts add up per group.
  - FIR: only `fir` items in an objective form its group. Within a quest the largest count per group wins, then the counts are summed across quests.
- **Display** (`kitSections` in `src/app/view.ts`):
  - A single item shows `name ×N`.
  - Several items show `<first> 외 K종 중 하나 ×N`.
  - Following the existing `countText` style, `×1` is left off for every kit row (markers already did this), so a single-count row reads `Salewa` or `Gas 외 1종 중 하나`. This is a small departure from the literal "×N" in the ruling, made for consistency.
  - Multi-item rows carry `detail`, the full list of names, which `RaidPanel` shows as the row's `title` tooltip.
- **Tests**:
  - `tests/engine/questRoute.test.ts`: the existing kit test was updated to the group shape. New test "대안 목록은 묶음 하나로 세고…" covers a dogtag group of 3 with count 20 for find+give in quest a1 (max 20) plus 5 in a2, which gives 25. A single-id `[d1]` group stays separate (2). A plant group {x,y} listed in the other order merges (1+2 = 3).
  - `tests/app/view.test.ts`: kitSections covers a single item ×3, `BEAR 군번줄 1 외 2종 중 하나 ×20` with detail, and `Gas 외 1종 중 하나`.
- **RED/GREEN**: RED gave 3 failures (`undefined ×3`, etc.). Mid-way, the old fixture with a mixed fir/non-fir giveItem showed that the group must be built from fir items only; this was fixed. GREEN: passes.

## 6. Shoot-target translation
- **Change**: `TARGET_NAMES[name] ?? tTask(name)`, so the target table is checked before the Korean dictionary. `translator` lost its unused fallback parameter.
- **Tests**:
  - Fixture objective oE4 was added, and `tasks_ko` got wrong or English entries so that precedence is visible.
  - Test "사격 대상 이름은 대상 표 → 한국어 사전 → 영어 → 키 순서" expects: Any→아무 적 (dictionary says 아무 지역), AnyPmc→PMC, Usec→USEC, Bear→BEAR, assaultGroup→레이더 (dictionary says 스캐브), bossStormtrooper→스톰트루퍼, bossKnight→나이트 (dictionary has English), followerBully→르샬라 경호원 (not in the dictionary), bossWedge→The Wedge (English kept).
  - The existing oE3 test now expects Marksman→`저격 스캐브`.
- **RED/GREEN**: RED failed. GREEN: passes.

### Every target in the regenerated data (80 Shoreline quests) and its output

| key | output | source |
|---|---|---|
| Marksman | 저격 스캐브 | table (dict: 저격수) |
| Savage | 스캐브 | table |
| assaultGroup | 레이더 | table (dict: 스캐브) |
| sectantPriest | 광신도 사제 | dict |
| sectantWarrior | 광신도 전사 | dict |
| Any | 아무 적 | table (dict: 아무 지역) |
| bossKnight | 나이트 | table (dict: Knight) |
| followerBigPipe | 빅 파이프 | table |
| followerBirdEye | 버드아이 | table |
| AnyPmc | PMC | table (dict: 아무 PMC 대원) |
| bossBoar | 카반 | table |
| bossBully | 르샬라 | dict |
| bossBullyBlackDiv | 블랙 디비전 | dict |
| bossGluhar | 글루하 | dict |
| bossKilla | 킬라 | dict |
| bossKillaAgro | Vengeful Killa | dict (English, no Korean) |
| bossKojaniy | 슈트르만 | dict |
| bossKolontay | 콜론타이 | table |
| bossSanitar | 세니타 | dict |
| bossStormtrooper | 스톰트루퍼 | table (dict: raw key) |
| bossTagilla | 타길라 | dict |
| bossTagillaAgro | Shadow of Tagilla | dict (English) |
| bossWedge | The Wedge | dict (English) |
| bossWedgeLab | The Wedge (Labs) | dict (English) |
| followerBullyBlackDiv | 블랙 디비전 경호원 | dict |
| followerWedgeLab | The Wedge (Labs) 경호원 | table (dict: bare 경호원) |
| infectedTagilla | Infected Tagilla | dict (English) |
| ExUsec | 로그 | dict |
| exUsecFree | 로그 | dict |
| bossZryachiy | 즈리야치 | dict |
| tagillaHelperAgro | Labyrinth Guard | dict (English) |
| Bear | BEAR | table (dict: BEAR 대원) |
| followerBoar | 카반 경호원 | table |
| followerBoarClose1 | Basmach | dict (English) |
| followerBoarClose2 | Gus | dict (English) |
| followerGluharAssault | 글루하 경호원 (Assault) | table |
| followerGluharScout | 글루하 경호원 (Scout) | table |
| followerGluharSecurity | 글루하 경호원 (Security) | table |
| followerGluharSnipe | 글루하 경호원 (Snipe) | dict |
| followerBully | 르샬라 경호원 | table |
| followerKojaniy | 슈트르만 경호원 | table |
| followerKolontayAssault | 콜론타이 경호원 (Assault) | table (dict: 경호원 (Assault)) |
| followerKolontaySecurity | 콜론타이 경호원 (Security) | table |
| followerSanitar | 세니타 경호원 | table |
| bossBoarSniper | 카반 경호원 (Sniper) | table |

`Usec → USEC` is in the table but no Shoreline objective uses it in the current data. Korean names for event or variant bosses and named guards with no established Korean form (Vengeful Killa, Shadow of Tagilla, The Wedge, Infected Tagilla, Labyrinth Guard, Basmach, Gus) keep the in-game English.

## 7. Matrix and quests consistency
- **Change**:
  - `MatrixMeta.questsBuiltAt` was added. `buildDistanceMatrix(grid, pois, questsBuiltAt)`, and `main` passes the quests file's `builtAt`.
  - `loadData` rejects `meta.n !== data.pois.length` with "distance-matrix.json이 quests.json과 맞지 않음: …". It rejects `meta.questsBuiltAt !== data.builtAt` with "distance-matrix.json이 다른 quests.json 빌드에서 나옴: …".
  - The matrix byte-size error and the grid parse error ("cost-grid.bin: 격자 크기 불일치 …") now name their file and append "npm run build:data로 데이터를 다시 만드세요".
- **Tests**:
  - `tests/scripts/build-distance-matrix.test.ts` checks that meta records `questsBuiltAt`.
  - `tests/engine/quest.worker.test.ts` has 3 new tests: n mismatch, builtAt mismatch, and cost-grid.bin size, each matching the file name and `npm run build:data`.
  - Other `buildDistanceMatrix` callers pass the new argument.
- **RED/GREEN**: RED gave 4 failures (for example, the grid error was "격자 크기 불일치: 26 바이트, 기대값 27"). GREEN: 108/108 engine+scripts tests pass.

## Minors
- **Toll exit reason**: currency ids (RUB/USD/EUR) give `통행료: 20,000 루블`; any other item gives `통행료: <item> ×N`. The test fixture gained a rouble item and a "Bunker" exit (`transferItem` i1 ×1). Test "조건부 탈출구의 이유" expects `스위치 필요 · 통행료: 20,000 루블` and `통행료: 가스 분석기 ×1`. Real data gives Shorl_V-Ex `통행료: 20,000 루블` and shoreline_secret_heartbeat `통행료: Note with code word Heartbeat ×1` (that item has no Korean name in items_ko).
- **레이드 종료 confirmation**: `window.confirm('레이드를 끝낼까요? 이번 레이드의 완료 표시가 모두 지워집니다.')`.
- **Chosen exit only**:
  - Pure helper `exitPoisToShow(pois, route, showAll)` returns all exits before a route exists, only the chosen one after (none if there is no exit), and all of them when the toggle is on.
  - The `모든 탈출구` button sits in the map bar only while a route exists. It uses `aria-pressed`, and its pressed style is a green border and text.
  - Covered by 2 tests (RED: not a function, then GREEN).
- **Load error screen**: shows "데이터 파일이 없거나 서로 맞지 않으면 npm run build:data로 다시 만드세요." unless the error text already contains `npm run build:data`.
- **Stale Planner comment**: fixed (see 1).

## Data regeneration
```
npm run build:quests
퀘스트 80개
목표 172개: route 82, offRaid 32, onTheWay 58
지점 242개: spawn 130, objective 100, exit 12

npm run build:matrix
지점 242개, 행렬 242×242
옮긴 지점 19개, 10 m 넘게 옮긴 지점 6개, 보정 불가 4개
  22.2 m: #141 objective Nothing Fishy About This · Locate Ragman's SUV on Shoreline
  17.4 m: #146 / 10.8 m: #148 / 26.7 m: #157 objective Serious Allegations · Locate and obtain the hard drive at the old house on Shoreline
  26.8 m: #201 objective 예의상 방문 · 해안선(Shoreline)의 버려진 마을에서 낚시꾼의 집 찾기
  25.1 m: #217 objective Small Business - Part 3 · Stash a Cultist knife at the sunken village marked circle on Shoreline
  보정 불가: #145 #149 #152 #156 (Serious Allegations candidates)
소요 시간: 10751 ms
```
The matrix `questsBuiltAt` (2026-11-09T22:03:26.202Z) equals the quests `builtAt`. The counts are the same as before; only the labels changed. The new labels also make the matrix build log readable.

## Smoke
Headless Chrome 157 over CDP at 1600×900, with Vite on port 5223 (not 5173 or 5199). Server and Chrome were stopped afterwards and no process is left on 5223 or 9333. Screenshots are in `C:/Users/User/AppData/Local/Temp/claude/C--Users-User-orca-projects-tarkov-route/1c95f1c7-568f-4f3a-8b49-ab08443350c1/scratchpad/smoke-out/` (outside the repo).

- **Start**: 80 quests, 130 spawn pins, 12 exit pins.
- **Selection**: Serious Allegations, 방해, 퍼니셔 - 파트 5 and 낚시 장비 were selected, giving `선택 4`.
- **Expanded rows**: only the 4 selected rows expanded.
  - 낚시 장비: 루트:3
  - Serious Allegations: 루트:1, 레이드 밖:1
  - 퍼니셔 - 파트 5: 가는 길에:5, 레이드 밖:3
  - 방해: 가는 길에:1, 레이드 밖:1
  - No unselected row is expanded.
- **Kit rows**:
  - 설치 아이템: MF-UNTAR 방탄복 / Leatherman 멀티툴
  - FIR 획득: `칼라시니코프 AK-74N 5.45x39 돌격소총 외 4종 중 하나` (5-line tooltip), `Colt M4A1 5.56x45 돌격소총`, `Makarov PM 9x18PM 권총 외 1종 중 하나 ×2`, `Dogtag BEAR 외 22종 중 하나 ×20` (23-line tooltip)
  - The shoot rule reads `레이더, 스캐브, 저격 스캐브 20명`.
- **Before spawn**: 16 candidate pins. Tooltip: "낚시 장비 · 해안선(Shoreline)에서 방파제 옆에 숨겨둔 보트 찾기".
- **After spawn**: route in 31 ms, `정류장 4 · 총 1055 m`, the tab switched to 루트, and stop pins `1` and `2·3·4`.
  - 12 dim pins (opacity 0.45, 1 px amber, radius 0, no shadow, no text), with tooltip "<label>\n다른 후보 위치".
  - Exit pins: 1 (the chosen one). With `모든 탈출구` on: 12 (`aria-pressed=true`); off again: 1.
- **레이드 밖 section**: collapsed by default, `레이드 밖 5`; opening it shows 5 rows (for example "방해 | 레이드에서 발견한 [BEAR PMC 인식표] 건네주기").
- **Recording all four quests**: all 10 stop/on-the-way rows were marked done, which showed 4 "퀘스트 완료로 기록" rows. Each was recorded in turn.
  - After every record: the bar still read `정류장 4 · 총 1055 m`, 5 polylines, the `S` pin present, 0 spawn pins, and the chosen exit present. The selection went 3, 2, 1, 0.
  - Stops were 4 before and 4 after; the exit stayed Pier Boat. 0.5 s later the bar was unchanged, so there was no re-plan.
  - Saved state: `selectedTaskIds: []`, `spawnPoiId: 0`, 4 completed.
- **레이드 종료**: the dialog shows the confirm text. Cancel left the route and the 10 done marks in place. Accept cleared everything (130 spawn pins, 12 exits).
- **Load error**: a `distance-matrix.json` with a fake `questsBuiltAt`, injected through CDP Fetch, showed the error screen "distance-matrix.json이 다른 quests.json 빌드에서 나옴: 2000-01-01…, quests.json은 2026-11-09T22:03:26.202Z. npm run build:data로 데이터를 다시 만드세요".
- **Console**: 0 errors or exceptions.

## Concerns / notes
- Kit rows leave off `×1` (the existing `countText` convention) instead of always writing `×N`.
- Recording quests mid-raid shrinks the kit panel (it follows the selection) while the route stays drawn. This follows from the ruling and seemed fine.
- The hint line for a missing file (404) was not smoke-tested separately; the logic is a one-line `includes` check.
- On Windows the Bash heredoc turned `\\n` inside Python edit scripts into real newlines. It broke two string literals, which were found by tsc and fixed in the same commit. No other file was affected (checked by grep).

## Files changed
- `src/app/state.ts`, `src/app/Planner.tsx`, `src/app/view.ts`, `src/app/MapView.tsx`, `src/app/QuestPanel.tsx`, `src/app/RouteList.tsx`, `src/app/RaidPanel.tsx`, `src/app/App.tsx`, `src/app/app.css`
- `src/engine/questRoute.ts`, `src/engine/questWorkerCore.ts`, `src/data/types.ts`
- `scripts/build-quest-data.ts`, `scripts/build-distance-matrix.ts`
- `tests/app/state.test.ts`, `tests/app/view.test.ts`, `tests/engine/questRoute.test.ts`, `tests/engine/quest.worker.test.ts`, `tests/scripts/build-quest-data.test.ts`, `tests/scripts/build-distance-matrix.test.ts`
- `tests/fixtures/tarkovdev/{tasks,tasks_ko,maps,items,items_ko}.json`
