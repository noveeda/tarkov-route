# 2단계: 쇼어라인 기본 기능 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 쇼어라인에서 퀘스트를 체크하고, 스폰 포인트를 클릭하면 실제 이동 경로 기준 최단 루트, 준비물, "가는 길에" 목록, 탈출구가 나오고, 레이드 중 목표를 하나씩 완료 처리하며 따라갈 수 있는 화면을 만든다.

**Architecture:** 빌드 시점에 tarkov.dev 정적 JSON을 받아 쇼어라인 퀘스트, 스폰, 탈출구를 한국어로 정리한 `quests.json`을 만든다. 모든 고정 지점(스폰, 목표 후보 위치, 탈출구) 사이의 이동 거리 행렬도 미리 계산해 둔다. 브라우저 Worker는 이 행렬로 방문 순서를 즉시 풀고, 실제 경로선은 연속한 두 지점 사이만 A*로 그린다. 화면은 1단계 시험 화면을 대체하는 A안 "군용 PDA" 3단 구성이다.

**Tech Stack:** 1단계와 같다(Vite, React, TypeScript, Vitest, Leaflet, tsx). 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (2장 사용 흐름, 3장, 6.2, 6.3, 7장, 9장 2단계). 1단계 결과: `docs/superpowers/specs/2026-11-09-phase1-spike-results.md`

## 이 계획의 범위

- **포함**: 퀘스트 선택, 준비물, 스폰 클릭, 자동 루트, 탈출구, 레이드 중 진행 표시, 1단계에서 미룬 속도 개선, 진행 상황의 브라우저 저장.
- **제외**:
  - 3단계 위키 호버 카드: 이번에는 마커에 목표 설명만 툴팁으로 띄운다.
  - 4단계 로그인과 "받을 수 있는 퀘스트" 필터
  - 5단계 경로 수정
  - 다른 맵
  - PvE 데이터
  - 스캐브

## 1단계 결과에서 이어받는 사실

- `src/engine/`에 좌표 변환, 비용 격자, 다익스트라, 연결 지역(`walkableComponents`), 막힌 점 보정(`snapToWalkable` + 예측 함수), 방문 순서(`solveOrder`)가 있다.
- 비용 격자 빌드는 `npm run build:grid`다.
- 실데이터 검증(2026-11-10): `gameToSvg`로 바꾼 PMC 플레이어 스폰 130개 중 124개가 통과 가능 칸 위에 있고, 나머지 6개도 10m 안에 통과 가능 칸이 있다. 탈출구 12개는 모두 10m 안에 있다. 목표 위치 122개 중 2개(`q14_11_jeep`, 같은 지점 2번)만 10m 안에 통과 가능 칸이 없다.
- 1단계 루트 계산은 목표마다 격자 전체 다익스트라를 돌린다. 브라우저에서 목표 12개에 2.4~2.7초가 걸리고, 목표 20개면 6~7초로 추정된다. 이 계획은 그 구조를 미리 계산한 거리 행렬로 바꾼다.

## Global Constraints

- **데이터 출처**: `https://json.tarkov.dev/regular/{tasks,tasks_ko,maps,maps_ko,items,items_ko,traders,traders_ko}`. 2026-11-10 기준 GraphQL API(`api.tarkov.dev/graphql`)는 장애라 쓰지 않는다.
  - 원본은 `data/raw/json/`에 저장하고 git에 넣지 않는다. 이미 있으면 다시 받지 않고, `--refresh` 인자가 있으면 다시 받는다.
  - 원본 JSON의 문자열 필드(이름, 설명, 탈출구 이름 등)는 번역 키다. `<name>_ko.json`의 `data` 사전에서 한국어를 찾고, 없으면 `<name>.json`의 키를 그대로 쓰지 않고 영어 사전 `<name>_en.json`에서 찾는다(이것도 내려받는다). 둘 다 없으면 키 문자열을 쓴다.
- **쇼어라인 식별**: `maps` 안에서 `normalizedName === 'shoreline'`인 맵이고, 그 `id`는 `5704e554d2720bac5b8b456e`다.
- **퀘스트 목록에 넣는 기준** **[판단]**: `task.map`이 쇼어라인이거나, 목표 중 하나라도 `maps`에 쇼어라인이 들어 있는 퀘스트다. 2026-11-10 데이터 기준 80개다.
- **PMC 스폰**: `sides`에 `pmc` 또는 `all`이 있고 `categories`에 `player`가 있는 스폰이다. 2026-11-10 기준 130개다.
- **탈출구 후보**: `faction`이 `pmc` 또는 `shared`인 탈출구는 지도에 표시한다. 그중 `switches`가 비어 있고 `transferItem`이 없는 것만 기본 후보로 쓴다(설계 6.2.3).
- **좌표**: 1단계의 `gameToSvg(SHORELINE, x, z)`를 쓴다. 층 표시는 `y`로 정한다. `y ≥ 2`이면 `3층`, `-1 ≤ y < 2`이면 `2층`, `y ≤ -5`이면 `지하`, 그 밖은 `지상`이다(tarkov.dev `maps.json`의 쇼어라인 층 레이어 높이값).
- **막힌 점 보정**: 모든 지점은 빌드 시점에 1단계 규칙대로 옮긴다. 반경 10m 안에서, 가장 큰 연결 지역의 가장 가까운 통과 가능 칸으로 옮긴다. 옮길 수 없는 지점은 `reachable: false`로 표시한다.
- **목표 분류** **[판단]**:
  - `route`: 쇼어라인 좌표(`zones` 또는 `possibleLocations`)가 하나 이상 있는 목표(종류 무관)
  - `onTheWay`: 좌표가 없고 레이드 안에서 하는 목표(`shoot`, `extract`, `findItem`, `useItem`)
  - `offRaid`: 그 밖(`giveItem`, `giveQuestItem`, `experience`, `skill`, `traderLevel`, `traderStanding`, `playerLevel`, `taskStatus`, `buildWeapon` 등)
  - `optional === true`인 목표도 분류는 같게 하고, 화면에 "선택"이라고 표시한다.
- **후보 위치** **[판단, 설계 6.3]**: 한 목표의 좌표가 여러 개면 "그중 하나만 가면 된다"로 본다. 같은 `zone.id` 또는 1m 안의 중복은 하나로 합친다. 루트는 후보 중 하나를 골라 방문한다.
- **방문 순서**:
  - `route` 목표가 12개 이하면 정확한 해를 쓴다. 후보 선택을 포함한 Held-Karp다.
  - 13개 이상이면 근사 해를 쓴다. 최근접 이웃 + 2-opt이고, 순서마다 후보 선택과 탈출구를 동적 계획으로 정확히 고른다.
  - 탈출구는 목적함수에 포함한다(1단계 규칙 유지).
- **탈출 목표의 지정 탈출구** **[판단]**: 선택한 퀘스트에 `exitName`이 있는 `extract` 목표가 있으면, 그 이름(번역 전 키)과 `name`이 같은 탈출구만 후보로 쓴다. 같은 이름의 탈출구가 없으면 제한하지 않고 화면에 경고를 띄운다.
- **성능 목표**:
  - 스폰 클릭부터 루트 표시까지, 목표 12개는 500ms 미만, 목표 25개는 1500ms 미만이어야 한다(Orca 브라우저 기준).
  - 거리 행렬 빌드는 3분 미만이어야 한다.
- **UI**: 설계 7장 A안을 따른다.
  - 색: 바탕 `#121110`, 글자 `#c9c2a6`, 강조 `#e0a526`, 탈출구 `#8fb573`, 경고 `#d9534f`
  - 글꼴: IBM Plex Mono, 한글은 IBM Plex Sans KR
  - 모서리는 각지게 하고, 그림자·그라데이션·이모지는 쓰지 않는다.
  - 지도 필터: `grayscale(1) sepia(.35) brightness(.55) contrast(1.15)`
  - 시안: `docs/design/2026-11-09-layout-directions.html`의 A
- **저장**: 로그인 전이므로 브라우저 `localStorage`에 저장한다. 모든 읽기와 쓰기를 try/catch로 감싸고, 저장소가 없어도 화면은 동작해야 한다. 키 접두사는 `tarkov-route.v1.`이다.
- **출처 표시**: 지도 오른쪽 아래에 `지도·데이터: tarkov.dev (CC BY-NC-SA 4.0)`를 표시한다.
- **작업 방식(저장소 `CLAUDE.md`)**: 개발 서버는 Orca 터미널에서 띄우고, 화면 확인은 Orca 내장 브라우저로 한다. 진행 상황은 Orca 워크트리 코멘트로 남긴다.
- **기타**: 의존성은 `--save-exact`로 설치한다. 게임 클라이언트 파일은 쓰지 않는다. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 붙인다.

## Review Focus

1. **퀘스트 선택이 바뀌었는데 이전 루트가 남는 경우**: 퀘스트 체크를 바꾸면 루트를 지우고 스폰을 다시 고르게 해야 한다. 바뀌기 전 계산 결과가 늦게 도착해도 덮어쓰면 안 된다. → 작업 7 리듀서 테스트, 작업 8
2. **선택한 퀘스트에 루트로 갈 목표가 하나도 없는 경우**(전부 `onTheWay`나 `offRaid`): 스폰에서 가장 가까운 탈출구로 바로 가는 루트를 보여 주고, 목록에는 "가는 길에"만 채운다. → 작업 5 테스트
3. **목표가 막혀서 갈 수 없는 경우**(`q14_11_jeep` 같은 지점): 루트에서 빼고 "도달 불가"로 따로 표시한다. 나머지 루트는 계산한다. → 작업 2, 작업 5 테스트
4. **레이드 도중 새로고침**: 선택한 퀘스트, 고른 스폰, 완료한 목표가 그대로 복원되고 같은 루트가 다시 그려져야 한다. 저장된 값이 깨져 있으면 빈 상태로 시작해야 한다. → 작업 7 테스트
5. **데이터 갱신 뒤 사라진 퀘스트**: 저장된 퀘스트 id가 새 `quests.json`에 없으면 조용히 버린다. 오류를 내거나 빈 화면이 되면 안 된다. → 작업 7 테스트

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/data/types.ts` | 빌드 결과(`MapData`)와 루트 결과 타입 |
| `scripts/build-quest-data.ts` | 정적 JSON 다운로드, 쇼어라인 퀘스트·스폰·탈출구 정리, `public/data/shoreline/quests.json` 생성 |
| `scripts/build-distance-matrix.ts` | 지점 보정, 지점 간 거리 행렬 계산, `distance-matrix.bin` 생성 |
| `src/engine/order.ts` | 후보 선택을 포함한 방문 순서(`solveGroupedOrder`). 1단계 `solveOrder`를 대체한다 |
| `src/engine/astar.ts` | 두 칸 사이 A* 경로 |
| `src/engine/questRoute.ts` | 선택 퀘스트 → 루트(`planQuestRoute`), 준비물(`buildKit`) |
| `src/engine/quest.worker.ts` | 데이터 로드와 `planQuestRoute` 실행 |
| `src/app/state.ts` | 화면 상태 리듀서와 저장·복원 |
| `src/app/App.tsx`, `src/app/QuestPanel.tsx`, `src/app/MapView.tsx`, `src/app/RaidPanel.tsx`, `src/app/app.css` | 화면 |
| 삭제: `src/spike/`, `src/engine/route.ts`, `src/engine/route.worker.ts`, 관련 테스트 | 1단계 시험 화면과 런타임 전체 다익스트라 방식 |

---

### 작업 1: 공용 타입과 퀘스트 데이터 빌드

**Files:**
- Create: `src/data/types.ts`, `scripts/build-quest-data.ts`, `tests/fixtures/tarkovdev/` (작은 가짜 JSON들)
- Modify: `package.json` (scripts에 `"build:quests": "tsx scripts/build-quest-data.ts"`), `.gitignore`(이미 `data/raw/`가 있으면 그대로)
- Test: `tests/scripts/build-quest-data.test.ts`

**Interfaces:**
- Consumes: `SHORELINE`, `gameToSvg` (1단계)
- Produces (`src/data/types.ts`):
  ```ts
  export type Floor = '지상' | '2층' | '3층' | '지하';
  export type PoiKind = 'spawn' | 'objective' | 'exit';
  export type Poi = { id: number; kind: PoiKind; sx: number; sy: number; floor: Floor; label: string; conditional?: boolean; exitKey?: string };
  export type ObjectiveKind = 'route' | 'onTheWay' | 'offRaid';
  export type ItemRef = { id: string; name: string; count: number };
  export type FindItemRef = ItemRef & { fir: boolean };
  export type Objective = {
    id: string; taskId: string; type: string; kind: ObjectiveKind; description: string; optional: boolean;
    candidates: number[];          // Poi id 목록 (kind 'route'일 때만 비어 있지 않음)
    keys: string[][];              // 바깥 AND, 안쪽 OR. 아이템 한국어 이름
    markerItem?: ItemRef; plantItems?: ItemRef[]; findItems?: FindItemRef[];
    shoot?: { targets: string[]; count: number; weapons: string[]; wearing: string[][]; zoneNames: string[] };
    exitKey?: string;              // extract 목표의 exitName (번역 전 키)
  };
  export type Quest = { id: string; name: string; trader: string; minPlayerLevel: number; kappa: boolean; wikiLink: string; objectives: Objective[] };
  export type MapData = { mapId: 'shoreline'; builtAt: string; source: string; quests: Quest[]; pois: Poi[] };
  ```
- Produces (`scripts/build-quest-data.ts`): `buildMapData(raw: RawBundle): MapData` (export). `RawBundle`은 내려받은 JSON 8개(+ `_en` 3개)를 이름으로 담은 객체다.
- 산출 파일: `public/data/shoreline/quests.json` (`MapData`)

`buildMapData` 규칙:
- **지점 번호**: `pois`는 스폰, 목표 후보, 탈출구 순으로 0부터 번호를 매긴다.
- **목표 후보**: `zones`의 `position`과 `possibleLocations[].positions[]` 중 쇼어라인 것만 쓰고, Global Constraints의 중복 규칙으로 합친다.
- **좌표**: `sx, sy`는 `gameToSvg`로 바꾼 값을 소수 둘째 자리까지 저장한다. 보정은 하지 않고(작업 2가 한다) 원래 좌표를 저장한다.
- **탈출구**: `conditional`은 `switches.length > 0 || transferItem` 여부다. `exitKey`는 원본 `name` 키, `label`은 한국어 이름이다.
- **아이템 이름**: `items_ko`에서 찾는다. `shoot.targets`는 번역 사전에서 찾되, 없으면 `Savage → 스캐브`, `AnyPmc → PMC`, `Usec → USEC`, `Bear → BEAR`, `Marksman → 저격 스캐브`, `assaultGroup → 레이더`로 바꾸고, 그래도 없으면 원문을 쓴다.
- **상인 이름**: `traders_ko`에서 찾는다.

- [ ] **Step 1: 가짜 원본 JSON을 만든다**

`tests/fixtures/tarkovdev/`에 실제 형식(최상위 `data`, 번역 파일은 `data` 사전)을 그대로 따른 작은 파일을 둔다. 맵 2개(쇼어라인, 다른 맵)와 퀘스트 5개를 넣는다.
- A: 쇼어라인. `visit` 목표 1개, 같은 id의 `zones` 2개가 중복된 경우
- B: 쇼어라인. `findQuestItem` 목표 1개(`possibleLocations` 위치 2개, `requiredKeys: [["k1","k2"]]`)와 `giveQuestItem` 목표 1개
- C: `task.map`은 다른 맵이지만 `mark` 목표의 `maps`에 쇼어라인이 있는 경우
- D: `task.map: null`, `shoot` 목표의 `maps: []`만 있는 경우 (목록 제외 대상)
- E: 쇼어라인. `extract` 목표 1개(`exitName: "Alpinist"`)와 `giveItem` FIR 목표 1개

스폰 4개(그중 PMC 플레이어 2개)와 탈출구 3개(pmc 무조건 1개, scav 1개, `switches`가 있는 shared 1개)도 넣는다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```ts
const data = buildMapData(loadFixtureBundle());
test('쇼어라인 관련 퀘스트만', () => {
  expect(data.quests.map(q => q.id).sort()).toEqual(['A', 'B', 'C', 'E']);
});
test('PMC 플레이어 스폰 2개, PMC/shared 탈출구 2개', () => {
  expect(data.pois.filter(p => p.kind === 'spawn')).toHaveLength(2);
  expect(data.pois.filter(p => p.kind === 'exit').map(p => p.conditional)).toEqual([false, true]);
});
test('지점 번호는 스폰 → 목표 후보 → 탈출구 순서로 0부터', () => {
  expect(data.pois.map(p => p.id)).toEqual(data.pois.map((_, i) => i));
  const kinds = data.pois.map(p => p.kind);
  expect(kinds.indexOf('objective')).toBeGreaterThan(kinds.lastIndexOf('spawn'));
  expect(kinds.indexOf('exit')).toBeGreaterThan(kinds.lastIndexOf('objective'));
});
test('중복 zone은 후보 1개로 합친다', () => { /* A의 visit 목표 candidates 길이 1 */ });
test('possibleLocations는 후보 2개, 열쇠는 한국어 이름의 OR 묶음', () => { /* B의 findQuestItem: candidates 2, keys [["열쇠1","열쇠2"]] */ });
test('목표 분류', () => { /* A visit=route, B giveQuestItem=offRaid, E extract=onTheWay(exitKey "Alpinist"), E giveItem=offRaid이며 findItems[0].fir === true */ });
test('한국어 번역과 영어 대체', () => { /* 퀘스트 이름은 ko 사전 값, ko에 없는 키는 en 사전 값 */ });
test('층 표시', () => { /* y = 3 → 3층, y = 0 → 2층, y = -10 → 지하, y = -3 → 지상 */ });
```
주석으로 적은 테스트는 Step 1 가짜 데이터의 값으로 채운다. 기대값은 주석에 적힌 그대로다.

- [ ] **Step 3: 테스트가 실패하는지 확인한다** — Run: `npx vitest run tests/scripts/build-quest-data.test.ts` / Expected: FAIL (모듈 없음)

- [ ] **Step 4: `types.ts`와 `buildMapData`, 다운로드·저장 `main`을 구현한다**

`main`은 다음 순서로 동작한다.
1. 원본 11개를 받거나 캐시를 쓴다.
2. `buildMapData`를 실행한다.
3. `quests.json`을 쓴다.
4. 퀘스트 수, 종류별 목표 수, 지점 수, 소요 시간을 출력한다.

`source`에는 `json.tarkov.dev/regular`를, `builtAt`에는 ISO 시각을 넣는다.

- [ ] **Step 5: 테스트가 통과하는지 확인한다** — Run: `npx vitest run tests/scripts/build-quest-data.test.ts` / Expected: PASS

- [ ] **Step 6: 실제 데이터로 실행한다**

Run: `npm run build:quests`
Expected: 퀘스트 80개 안팎, PMC 스폰 130개, 탈출구 12개가 출력된다. 숫자가 크게 다르면 원인을 보고서에 적는다.

- [ ] **Step 7: 커밋한다** — `git commit -m "feat: build Shoreline quest data from tarkov.dev static JSON"`

---

### 작업 2: 지점 간 거리 행렬 빌드

**Files:**
- Create: `scripts/build-distance-matrix.ts`
- Modify: `package.json` (`"build:matrix": "tsx scripts/build-distance-matrix.ts"`, `"build:data": "npm run build:grid && npm run build:quests && npm run build:matrix"`)
- Test: `tests/scripts/build-distance-matrix.test.ts`

**Interfaces:**
- Consumes: `CostGrid`, `distancesFrom`, `walkableComponents`, `snapToWalkable`(예측 함수 인자 포함), `svgToCell`, `cellToSvg` (1단계), `MapData`, `Poi` (작업 1)
- Produces:
  - `type MatrixMeta = { n: number; builtAt: string; snapped: Array<{ col: number; row: number } | null> }` (`snapped[i]`는 지점 i를 보정한 칸, 보정 불가면 `null`)
  - `buildDistanceMatrix(grid: CostGrid, pois: Poi[]): { meta: MatrixMeta; dist: Float32Array }` (export). `dist`는 `n × n` 행 우선이고, 도달 불가와 보정 불가는 `Infinity`, 대각선은 0이다.
  - 산출 파일: `public/data/shoreline/distance-matrix.bin`, `distance-matrix.json` (`MatrixMeta`)

규칙:
- 모든 지점을 Global Constraints의 보정 규칙대로 옮긴다.
- 다익스트라는 `objective`와 `exit` 지점에서만 돌린다. 스폰 행과 열은 대칭(`dist[s][x] = dist[x][s]`)으로 채우고, 스폰끼리는 `Infinity`다.
- 실행 시간과 보정 결과를 출력한다. 보정 불가인 지점은 label과 함께 출력한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`gridFrom` 도우미 사용, `cellSize` 1, 지점 좌표는 칸 중심 `sx = col + 0.5`, `sy = row + 0.5`)
```ts
// 격자: ['.....', '.###.', '.#.#.', '.###.', '.....']
// 지점: 0 스폰 (0,0), 1 목표 (4,0), 2 목표 (2,2) 둘러싸임, 3 탈출구 (4,4), 4 스폰 (0,4)
test('대칭이고 대각선 0', () => { /* dist[i][j] === dist[j][i], dist[i][i] === 0 (보정된 지점) */ });
test('둘러싸인 목표는 보정 불가가 아니라 가장 큰 지역으로 옮겨진다', () => { /* (2,2)는 반경 10 안에 큰 지역 칸이 있으므로 snapped[2] !== null 이고 (2,2)가 아니다 */ });
test('스폰끼리는 Infinity', () => { expect(dist[0 * 5 + 4]).toBe(Infinity); });
test('거리 값', () => { expect(dist[0 * 5 + 1]).toBeCloseTo(4); expect(dist[1 * 5 + 3]).toBeCloseTo(4); });
test('반경 밖이면 null과 Infinity', () => { /* 15칸 폭 전부 막힌 격자에서 지점 하나: snapped[0] === null, 행 전체 Infinity(대각선 포함) */ });
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

- [ ] **Step 3: 구현한다** — 다익스트라 결과(`DistanceField`)는 행을 읽은 뒤 바로 버려서 메모리를 쌓지 않는다.

- [ ] **Step 4: 테스트가 통과하는지 확인한다**

- [ ] **Step 5: 실제 데이터로 실행한다**

Run: `npm run build:matrix`
Expected: 3분 미만에 끝난다. `n`은 지점 수와 같고, 보정 불가 지점(`q14_11_jeep` 예상)이 출력된다.

- [ ] **Step 6: 커밋한다** — `git commit -m "feat: precompute Shoreline point-to-point distance matrix"`

---

### 작업 3: 후보 선택을 포함한 방문 순서

**Files:**
- Modify: `src/engine/order.ts` (`solveOrder`를 `solveGroupedOrder`로 대체)
- Modify: `tests/engine/order.test.ts` (기존 테스트를 그룹 1개짜리로 옮기고 새 테스트 추가)

**Interfaces:**
- Produces:
  ```ts
  export type GroupedOrderInput = { dist: (i: number, j: number) => number; start: number; groups: number[][]; exits: number[] };
  export type GroupedOrderResult = { visits: Array<{ group: number; node: number }>; exit: number | null; total: number; unreachableGroups: number[] };
  export function solveGroupedOrder(input: GroupedOrderInput): GroupedOrderResult;
  ```
  - `dist`는 함수다. 행렬을 복사하지 않고 `Float32Array`를 감싸 넘긴다.
  - `group`은 `groups`의 인덱스, `node`는 그 그룹에서 고른 후보다.
  - 후보가 하나도 도달 가능하지 않은 그룹은 `unreachableGroups`로 빠진다.

규칙:
- **12개 이하**: 도달 가능한 그룹이 12개 이하이면 Held-Karp를 쓴다. 상태는 `(방문한 그룹 집합, 마지막 후보 노드)`이고, 목적함수는 "시작 → 각 그룹의 후보 하나씩 → 탈출구 하나"의 총합이다.
- **13개 이상**:
  1. 그룹 순서를 최근접 이웃으로 만든다(각 그룹까지의 거리 = 그 그룹 후보 중 최솟값).
  2. 2-opt로 개선한다. 순서 하나의 비용은 "고정된 그룹 순서에서 후보와 탈출구를 동적 계획(층마다 후보)으로 고른 최소 총합"이다.
- **도달 가능한 그룹이 0개**: `visits = []`, `exit`는 시작에서 가장 가까운 도달 가능 탈출구, `total`은 그 거리다. 그런 탈출구가 없으면 `exit = null`, `total = 0`이다.
- **탈출구 없이 끝나는 경우**: 마지막 그룹에서 도달 가능한 탈출구가 없으면 `exit = null`이고, 총합은 마지막 방문까지다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 1단계 `order.test.ts`의 모든 테스트를 각 목표가 후보 1개짜리 그룹인 형태로 옮긴다. 기대 총합은 바꾸지 않는다(무작위 20개 시드 완전 탐색 비교, 도달 불가 제외, 탈출구 없음, 탈출구 동시 최적화, 13개 직선 배치 22.5, 14개 중 2개 도달 불가 → 26, 20개 1초 미만).
  - 새 테스트를 추가한다.
    - **후보 완전 탐색 비교**: 시드 1~20, 평면 위 점으로 그룹 4개, 각 그룹 후보 1~3개, 탈출구 2개를 만든다. 순열 × 후보 조합 × 탈출구 완전 탐색의 최솟값과 `total`이 1e-9 안에서 같아야 한다.
    - **후보 선택의 의미**: 한 직선 위에서 시작 0, 그룹 A 후보 {−10, 2}, 그룹 B 후보 {3}, 탈출구 {4}이면 `total = 4`이고 A의 node는 2를 가리키는 노드여야 한다.
    - **근사 해에서도 후보 선택**: 13개 그룹, 각 후보 2개(하나는 직선 위, 하나는 멀리 떨어진 점)이면 모든 `visits.node`가 직선 위 후보여야 한다.
    - **도달 가능한 그룹 0개**: `visits` 빈 배열, 가장 가까운 탈출구, 총합

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

- [ ] **Step 3: 구현한다** — 도달 가능한 그룹 수(전체 그룹 수가 아님)로 정확 해와 근사 해를 나눈다.

- [ ] **Step 4: 테스트가 통과하는지 확인한다** — Run: `npx vitest run tests/engine/order.test.ts`

- [ ] **Step 5: 커밋한다** — `git commit -m "feat: grouped visit-order solver with candidate choice"`

> 이 작업 뒤 `src/engine/route.ts`(`solveOrder` 사용)는 타입 오류가 난다. 작업 8에서 지우기 전까지 `route.ts`와 `route.worker.ts`, `src/spike/`, `tests/engine/route.test.ts`를 이 작업에서 바로 지운다. `main.tsx`는 작업 8 전까지 "준비 중" 자리표시만 렌더링한다.

---

### 작업 4: 두 칸 사이 A* 경로

**Files:**
- Create: `src/engine/astar.ts`
- Test: `tests/engine/astar.test.ts`

**Interfaces:**
- Consumes: `CostGrid`, 1단계 다익스트라와 같은 이동 규칙(8방향, 모서리 뚫기 금지, 비용 = 거리 × (출발 칸 + 도착 칸) ÷ 20)
- Produces: `astarPath(grid: CostGrid, from: { col: number; row: number }, to: { col: number; row: number }): { cost: number; cells: Array<{ col: number; row: number }> } | null` (도달 불가면 `null`, `from`이 `to`와 같으면 `{ cost: 0, cells: [from] }`)

휴리스틱은 옥타일 거리 × `cellSize`다(최소 칸 비용이 10이므로 허용 가능). 타입 배열만 쓰고, 탐색 공간 배열은 호출마다 새로 만들지 않고 격자 크기별로 재사용해도 된다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 1단계 다익스트라 테스트의 격자들(벽 우회 `4 + 2√2`, 숲 `1.25 + 1.5`, 모서리 금지 → `null`)에서 `cost`가 같아야 한다.
  - 무작위 격자 20개(시드 고정, 9×7, `.`/`#`/`f`)에서 모든 칸 쌍 중 무작위 30쌍의 `cost`가 `distancesFrom` 값과 1e-4 안에서 같아야 한다.
  - `cells`는 `from`에서 `to`까지 이어진 칸이고, 인접 칸끼리 한 칸씩 움직여야 한다.

- [ ] **Step 2~4: 실패 확인 → 구현 → 통과 확인** — Run: `npx vitest run tests/engine/astar.test.ts`

- [ ] **Step 5: 실제 격자에서 시간을 잰다** (커밋하지 않는 임시 스크립트) — 쇼어라인 대각선 끝에서 끝까지 한 번 걸리는 시간을 보고서에 적는다.

- [ ] **Step 6: 커밋한다** — `git commit -m "feat: add grid A* path with Dijkstra-equivalent costs"`

---

### 작업 5: 퀘스트 루트와 준비물 계산

**Files:**
- Create: `src/engine/questRoute.ts`
- Test: `tests/engine/questRoute.test.ts`

**Interfaces:**
- Consumes: `MapData`, `Objective`, `Poi` (작업 1), `MatrixMeta` (작업 2), `solveGroupedOrder` (작업 3), `astarPath` (작업 4), `cellToSvg`
- Produces:
  ```ts
  export type RouteStop = { objectiveId: string; taskId: string; poiId: number };
  export type QuestRoute = {
    spawnPoiId: number; stops: RouteStop[]; exitPoiId: number | null; exitRestricted: boolean; exitRestrictionMissing: boolean;
    legs: Array<Array<{ sx: number; sy: number }>>; totalMeters: number;
    onTheWay: string[]; offRaid: string[]; unreachable: string[];   // objective id
  };
  export function planQuestRoute(data: MapData, meta: MatrixMeta, dist: Float32Array, grid: CostGrid,
    spawnPoiId: number, taskIds: string[], doneObjectiveIds: string[]): QuestRoute;
  export type Kit = { keys: string[][]; markers: ItemRef[]; plants: ItemRef[]; firItems: ItemRef[]; shootRules: Array<{ taskId: string; text: string }> };
  export function buildKit(data: MapData, taskIds: string[]): Kit;
  ```

규칙:
- **루트 대상**: 선택한 퀘스트의 `route` 목표 중 `doneObjectiveIds`에 없는 것을 그룹으로 넘긴다. 그룹 하나가 목표 하나이고, 후보는 `candidates`다. 후보 중 `meta.snapped`가 `null`인 것은 뺀다.
- **탈출구**: 후보는 `conditional`이 아닌 탈출구다. 선택한 퀘스트의 `extract` 목표 중 완료하지 않은 것에 `exitKey`가 있으면, `exitKey`가 같은 탈출구만 후보로 쓰고 `exitRestricted = true`로 둔다. 같은 탈출구가 없으면 제한하지 않고 `exitRestrictionMissing = true`로 둔다.
- **경로선(`legs`)**: 스폰 → 각 정류장 → 탈출구 순서로, 연속한 두 지점의 보정 칸 사이를 `astarPath`로 구해 칸 중심의 SVG 좌표로 바꾼다. `totalMeters`는 경로선 길이의 합이다.
- **나머지 목록**: 선택한 퀘스트의 `onTheWay`, `offRaid` 목표 중 완료하지 않은 것을 각 목록에 넣는다. `unreachable`은 `unreachableGroups`에 해당하는 목표다.
- **스폰을 보정할 수 없는 경우**: `stops`는 비우고 모든 `route` 목표를 `unreachable`에 넣는다.
- **`buildKit`**: 선택한 퀘스트 전체(완료 여부와 무관)의 열쇠(중복 제거), 마커 아이템(같은 아이템은 개수 합산), 설치 아이템(합산), FIR 획득 아이템(`fir === true`인 `findItems`, 합산), 사격 조건 문장을 모은다. 사격 조건 문장은 대상, 수, 무기, 착용을 한국어 한 줄로 만든다. 예: `"스캐브 10명 · 무기: AKM, AK-74 · 착용: 6B43"`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 작은 격자와 손으로 만든 `MapData`와 거리 행렬을 쓴다(행렬은 `buildDistanceMatrix`로 만들어도 된다).
  - 테스트 항목:
    1. 루트 순서와 경로선 연결(각 leg의 첫 점 = 앞 leg의 끝 점)
    2. 완료한 목표는 루트에서 빠짐
    3. 후보 2개 중 가까운 쪽을 고름
    4. 루트로 갈 목표가 0개면 스폰에서 가장 가까운 탈출구로 감(Review Focus 2)
    5. 막힌 목표(`snapped` null 후보만 있음)는 `unreachable`(Review Focus 3)
    6. `exitKey`가 있으면 그 탈출구로 감
    7. `exitKey`에 맞는 탈출구가 없으면 `exitRestrictionMissing`
    8. `buildKit`의 합산과 중복 제거, 사격 조건 문장

- [ ] **Step 2~4: 실패 확인 → 구현 → 통과 확인** — Run: `npx vitest run tests/engine/questRoute.test.ts`

- [ ] **Step 5: 커밋한다** — `git commit -m "feat: plan quest route and build kit from precomputed matrix"`

---

### 작업 6: 데이터 로드 Worker

**Files:**
- Create: `src/engine/quest.worker.ts`
- Test: `tests/engine/quest.worker.test.ts` (메시지 처리 함수를 분리해 Worker 없이 테스트)

**Interfaces:**
- Produces:
  - 요청: `{ type: 'plan'; requestId: number; spawnPoiId: number; taskIds: string[]; doneObjectiveIds: string[] }`
  - 응답: `{ type: 'ready'; data: MapData }`(로드가 끝나면 한 번 보냄), `{ type: 'result'; requestId: number; route: QuestRoute; ms: number }`, `{ type: 'error'; requestId?: number; message: string }`
  - `handlePlan(state: LoadedData, req): QuestRoute` (export, 테스트용). `LoadedData = { data: MapData; meta: MatrixMeta; dist: Float32Array; grid: CostGrid }`

Worker는 시작하면 `quests.json`, `distance-matrix.json`/`.bin`, `cost-grid.json`/`.bin`을 한 번 받는다. 받기에 실패하면(`res.ok`가 거짓) `error`를 보낸다.

- [ ] **Step 1~4: 테스트 → 실패 확인 → 구현 → 통과 확인** — `handlePlan`이 `planQuestRoute`를 그대로 부르고, `requestId`를 응답에 되돌려 주는지 확인한다.
- [ ] **Step 5: 커밋한다** — `git commit -m "feat: quest route worker with one-time data load"`

---

### 작업 7: 화면 상태 리듀서와 저장

**Files:**
- Create: `src/app/state.ts`
- Test: `tests/app/state.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type AppState = {
    selectedTaskIds: string[]; spawnPoiId: number | null; doneObjectiveIds: string[]; completedTaskIds: string[];
    route: QuestRoute | null; pendingRequestId: number | null; search: string;
  };
  export type Action =
    | { type: 'toggleTask'; taskId: string } | { type: 'setSearch'; text: string }
    | { type: 'pickSpawn'; poiId: number; requestId: number } | { type: 'routeResult'; requestId: number; route: QuestRoute }
    | { type: 'resetSpawn' } | { type: 'toggleObjectiveDone'; objectiveId: string }
    | { type: 'markTaskCompleted'; taskId: string } | { type: 'endRaid' };
  export function reducer(s: AppState, a: Action): AppState;
  export function loadState(storage: Pick<Storage, 'getItem'> | null, validTaskIds: Set<string>, validObjectiveIds: Set<string>, validSpawnIds: Set<number>): AppState;
  export function saveState(storage: Pick<Storage, 'setItem'> | null, s: AppState): void;
  export function nextStopIndex(s: AppState): number | null;  // route.stops 중 완료 안 된 첫 정류장, 없으면 null
  ```

규칙:
- **`toggleTask`**: 선택을 바꾸고 `route`, `spawnPoiId`, `pendingRequestId`를 비운다(Review Focus 1). 레이드 진행 중에도 같다.
- **`pickSpawn`**: `spawnPoiId`와 `pendingRequestId`를 정하고, 기존 `route`는 비운다.
- **`routeResult`**: `requestId`가 `pendingRequestId`와 같을 때만 반영하고 `pendingRequestId`를 비운다. 다르면 무시한다.
- **`toggleObjectiveDone`**: 목표 완료를 켜고 끈다. 루트를 다시 계산하지 않는다(설계 2장: 완료하면 다음 목표 강조).
- **`markTaskCompleted`**: 퀘스트를 `completedTaskIds`에 넣고 선택에서 뺀다.
- **`endRaid`**: `spawnPoiId`, `route`, `doneObjectiveIds`를 비우고, 선택은 유지한다.
- **저장**: `saveState`는 `selectedTaskIds`, `spawnPoiId`, `doneObjectiveIds`, `completedTaskIds`만 `tarkov-route.v1.state` 키에 JSON으로 저장한다. `route`는 저장하지 않는다(복원 후 다시 계산).
- **복원**: `loadState`는 없는 id를 조용히 버리고(Review Focus 5), JSON이 깨졌거나 형식이 다르면 빈 상태를 돌려준다(Review Focus 4). `storage`가 `null`이거나 예외를 던져도 빈 상태다.

- [ ] **Step 1~4: 테스트 → 실패 확인 → 구현 → 통과 확인** — 위 규칙마다 테스트 하나씩. 특히 "늦게 도착한 이전 요청 결과는 무시", "선택 변경 시 루트 삭제", "깨진 JSON → 빈 상태", "사라진 id 버림"을 테스트한다.
- [ ] **Step 5: 커밋한다** — `git commit -m "feat: app state reducer with localStorage persistence"`

---

### 작업 8: 화면

**Files:**
- Create: `src/app/App.tsx`, `src/app/QuestPanel.tsx`, `src/app/MapView.tsx`, `src/app/RaidPanel.tsx`, `src/app/app.css`
- Modify: `src/main.tsx`, `index.html`(제목 `쇼어라인 루트`)

**Interfaces:**
- Consumes: 작업 6 Worker 메시지, 작업 7 `reducer`/`loadState`/`saveState`/`nextStopIndex`, 작업 5 `QuestRoute`/`buildKit`, `MapData`

화면 요구사항(A안 3단):
- **왼쪽(300px)**: 두 가지 화면을 오간다.
  - **퀘스트 화면**: 머리글 `SHORELINE · PMC`, 검색 입력(이름 부분 일치), 퀘스트 목록이 있다. 목록 각 행은 체크박스, 이름, 상인, 최소 레벨, 카파 표시, 목표 수로 구성한다. 완료 기록한 퀘스트는 목록 아래쪽에 흐리게 둔다. 맨 위에 선택한 수를 보여 준다.
  - **루트 화면(스폰을 고른 뒤)**: 번호, 퀘스트명, 목표 설명, 층 표시로 된 정류장 목록이다. 완료한 정류장은 줄을 긋고, 다음 정류장은 강조한다. 끝에 탈출구가 온다. 이어서 "가는 길에"(`onTheWay`)와 "도달 불가"(`unreachable`, 경고색) 목록이 있다.
  - 위쪽 탭(`퀘스트 | 루트`)으로 오간다.
- **가운데 지도**: `CRS.Simple`에 `map.svg`, 1단계와 같은 좌표 매핑을 쓴다.
  - **스폰 선택 전**: PMC 스폰을 작은 클릭 가능 점으로 보여 주고, 선택한 퀘스트의 `route` 목표 후보를 번호 없는 앰버 테두리 마커로 보여 준다. 탈출구는 비조건부를 녹색 테두리로, 조건부를 회색으로 표시한다. 상단 안내 문구는 "스폰한 위치를 클릭하세요"다.
  - **스폰 선택 후**: 스폰 점은 숨기고, 번호 붙은 정류장 마커와 경로선을 보여 준다. 지나온 구간은 어둡게, 지금 구간은 앰버 실선으로, 남은 구간은 앰버 점선으로 그린다. 다음 정류장 마커는 앰버로 채우고 크게 한다. 고른 탈출구는 녹색으로 채운다. 마커에 마우스를 올리면 목표 설명이 툴팁으로 나온다.
  - **버튼**: `스폰 다시 선택`(`resetSpawn`), `레이드 종료`(`endRaid`)
  - **경고**: `exitRestrictionMissing`이면 지도 위쪽에 경고 띠를 띄운다.
- **오른쪽(360px)**:
  - **준비물 체크리스트**(`buildKit`): 열쇠, 마커, 설치 아이템, FIR 획득, 사격 조건. 체크 상태는 화면 안에서만 유지하고 저장하지 않는다.
  - **다음 목표**: 큰 글씨로 보여 준다. 정류장 번호, 목표 설명, 층, 다음 정류장까지 거리(m, 해당 leg 길이)를 표시한다.
  - **`완료` 버튼**: `toggleObjectiveDone`
  - **완료 기록 버튼**: 한 퀘스트의 `route`·`onTheWay` 목표가 모두 완료되면 그 퀘스트에 `퀘스트 완료로 기록` 버튼이 나온다(`markTaskCompleted`).
  - **계산 정보**: 계산 시간(ms)과 총 거리(m)를 작게 표시한다.
- **시작과 새로고침**: Worker의 `ready`를 받으면 `loadState`로 복원한다. 저장된 스폰이 있으면 바로 다시 계산한다(Review Focus 4). 상태가 바뀔 때마다 `saveState`를 부른다.
- **출처 표시**: 지도 오른쪽 아래에 표시한다.

- [ ] **Step 1: 구현한다**
- [ ] **Step 2: 타입 검사, 테스트, 빌드를 실행한다** — Run: `npx tsc -b && npm test && npm run lint && npm run build` / Expected: 모두 깨끗함
- [ ] **Step 3: 커밋한다** — `git commit -m "feat: Shoreline quest route app (PDA layout)"`

(Orca 개발 서버와 브라우저 확인은 작업 9에서 한다.)

---

### 작업 9: 사용자 검증과 결과 기록

**Files:**
- Create: `docs/superpowers/specs/2026-11-10-phase2-results.md`

이 작업은 사용자와 함께 한다.

- [ ] **Step 1: 데이터를 만들고 Orca 터미널에서 개발 서버를 띄운다**

Run: `npm run build:data` 그다음 `orca terminal create --worktree active --title "dev" --command "npm run dev" --json`. 포트는 `orca ports --json`으로 확인한다.

- [ ] **Step 2: Orca 내장 브라우저에서 성능을 잰다**

퀘스트를 골라 목표 12개, 25개 시나리오로 스폰을 클릭하고, 계산 시간이 500ms·1500ms 미만인지 확인한다. 화면 캡처는 `orca screenshot`으로 남긴다.

- [ ] **Step 3: 사용자가 실제로 받아 둔 쇼어라인 퀘스트로 확인한다**

다음을 묻는다.
- 준비물이 맞는가
- 목표 위치와 설명이 맞는가
- 루트 순서와 탈출구가 납득되는가
- 레이드 중에 흘끗 봐도 읽히는가

- [ ] **Step 4: 결과 문서를 쓴다**

시나리오, 측정값, 사용자 판단, 고친 것, 남은 문제, 결론("3단계 진행" / "보완 후 진행: 무엇을")을 적는다. 결론은 사용자의 말로 쓴다.

- [ ] **Step 5: 커밋하고 Orca 코멘트를 갱신한다** — `git commit -m "docs: record phase 2 results"`
