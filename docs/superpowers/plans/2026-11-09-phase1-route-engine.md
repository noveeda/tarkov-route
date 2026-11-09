# 1단계: 쇼어라인 경로 엔진과 시험 화면 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 쇼어라인 SVG 레이어로 이동 비용 격자를 만들고, 그 위에서 "시작점 → 목표 여러 개 → 탈출구 하나"의 최단 순서와 실제 경로를 계산하는 엔진을 만든다. 지도에서 점을 찍어 결과를 눈으로 검증하는 시험 화면도 함께 만든다.

**Architecture:** 비용 격자는 Node 빌드 스크립트가 SVG를 레이어별로 래스터화해 미리 만들어 둔다(`public/data/shoreline/cost-grid.bin`). 브라우저는 그 격자를 받아 Web Worker에서 지점별 다익스트라와 방문 순서 최적화를 돌린다. 시험 화면은 React + Leaflet(CRS.Simple, SVG 좌표계)이다.

**Tech Stack:** Vite, React, TypeScript, Vitest, Leaflet, `@resvg/resvg-js`(빌드 스크립트 전용), `tsx`

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (6.1, 6.2, 9장 1단계)

## 이 계획의 범위

설계 문서의 9장 1단계에 해당한다. 설계 문서에는 1단계가 "버리는 코드"로 적혀 있지만, 이 계획은 **엔진(좌표, 격자, 다익스트라, 순서 최적화)을 테스트가 붙은 재사용 코드로** 만든다. 2단계 이후에도 그대로 쓰기 때문이다. 버리는 것은 시험 화면(`src/spike/`)뿐이다. 레이어 분류와 비용 값(6.1)은 실험값이고, 마지막 작업에서 사용자와 함께 확인한 뒤 바꾼다.

2~7단계 계획은 이 계획의 검증 결과(작업 7)를 보고 따로 쓴다.

## Global Constraints

- 게임 클라이언트 파일, 그리고 그런 파일에서 나온 데이터는 읽지도 쓰지도 않는다. (설계 6.5)
- 지도 SVG 출처: `https://assets.tarkov.dev/maps/svg/Shoreline.svg` (CC BY-NC-SA 4.0). 내려받은 원본은 `data/raw/`에 두고 git에 넣지 않는다.
- 쇼어라인 맵 설정 값(설계 5.2, tarkov-dev `maps.json`): `bounds = [[504, -415], [-1056, 618]]`, `coordinateRotation = 180`, `transform = [0.16, 83.2, 0.16, 111.1]`, SVG viewBox `0 0 1559.5717 1032.4935`
- 게임 좌표 `(x, z)`를 SVG 좌표로 바꾸는 식(rotation 180 기준): `svgX = bounds[0][0] − x`, `svgY = z − bounds[0][1]`. 즉 쇼어라인은 `svgX = 504 − x`, `svgY = z + 415`이고, SVG 1단위는 1m로 본다.
- 비용 인코딩(`Uint8`): `0` = 통과 불가, `10` = 보통(비용 1), `15` = 숲(비용 1.5), `20` = 건물(비용 2)
- 격자 해상도 기본값: 1칸 = 1m (`cellSize = 1`)
- 8방향 이동. 대각선으로 갈 때 양옆 두 칸 중 하나라도 막혀 있으면 갈 수 없다(모서리 뚫기 금지).
- 방문 순서: 목표 12개 이하면 정확한 해(Held-Karp), 13개 이상이면 근사 해(최근접 이웃 + 2-opt)
- 층은 무시하고 지상 평면만 계산한다. (설계 6.1)
- UI 문구는 한국어. 시험 화면도 A안 "군용 PDA" 색(`#121110` 바탕, `#c9c2a6` 글자, `#e0a526` 강조, 탈출구 `#8fb573`)과 고정폭 글꼴(IBM Plex Mono)을 쓴다. (설계 7장)
- 작업 방식(저장소 `CLAUDE.md`): 개발 서버는 Orca 터미널에서 띄우고, 화면 확인은 Orca 내장 브라우저로 하고, 단계마다 Orca 워크트리 코멘트를 갱신한다.
- 의존성은 `npm install --save-exact`로 설치 시점의 정확한 버전을 고정한다.

## Review Focus

1. **시작점이나 목표가 막힌 칸 위에 있음**: 스폰이 바위나 담장 위에 찍히거나, 목표가 잠긴 방 안에 있는 경우다. 반경 10m 안의 가장 가까운 통과 가능 칸으로 옮겨 계산해야 한다. 그런 칸이 없으면 그 점은 "도달 불가"로 표시하고 나머지로 계속 계산한다. 멈추거나 무한 대기하면 안 된다. → 작업 4 `snapToWalkable` 테스트
2. **도달할 수 없는 목표**: 물이나 경계로 완전히 둘러싸인 목표다. 루트에서 빼고 `unreachable` 목록에 넣고, 나머지 목표로 루트를 만들어야 한다. → 작업 5 `solveOrder` 테스트
3. **도달할 수 있는 탈출구가 없음**: 마지막 목표에서 루트를 끝내고 `exit = null`로 표시해야 한다. → 작업 5 테스트
4. **얇은 담장 틈으로 새는 경로**: 1m 격자보다 얇은 담장이 래스터화에서 끊기면 경로가 담장을 뚫는다. 담장과 경계 레이어는 선 두께를 더해 그리고, 대각선 모서리 뚫기를 막는다. → 작업 2(선 두께), 작업 3(모서리 테스트)
5. **목표가 많을 때 화면이 멈춤**: 목표 13개 이상이면 근사 해를 쓰고, 계산은 Worker에서 해서 화면이 멈추지 않아야 한다. 목표 12개 기준 3초 안에 끝나야 한다. → 작업 5(근사 해 테스트), 작업 6(시간 측정 표시)

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | 프로젝트 설정 |
| `src/maps/shoreline.ts` | 쇼어라인 맵 설정 값과 레이어 칠하기 순서(비용 표) |
| `src/engine/coords.ts` | 게임 좌표 ↔ SVG 좌표 ↔ 격자 칸 변환 |
| `src/engine/grid.ts` | `CostGrid` 타입, 파일 읽기, 칸 조회 |
| `src/engine/heap.ts` | 최소 힙 |
| `src/engine/dijkstra.ts` | 한 점에서 모든 칸까지 거리, 경로 복원, 통과 가능 칸 찾기 |
| `src/engine/order.ts` | 거리 행렬로 방문 순서와 탈출구 고르기 |
| `src/engine/route.ts` | 위를 묶은 `planRoute` |
| `src/engine/route.worker.ts` | `planRoute`를 Worker에서 실행 |
| `scripts/build-cost-grid.ts` | SVG 다운로드, 레이어 래스터화, 격자 파일 생성 |
| `src/spike/SpikeApp.tsx`, `src/spike/spike.css`, `src/main.tsx` | 시험 화면 (버리는 코드) |
| `tests/engine/*.test.ts`, `tests/scripts/*.test.ts`, `tests/fixtures/mini.svg` | 테스트 |

---

### 작업 1: 프로젝트 뼈대와 좌표 변환

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/maps/shoreline.ts`, `src/engine/coords.ts`
- Modify: `.gitignore` (`data/raw/`, `public/data/` 추가)
- Test: `tests/engine/coords.test.ts`

**Interfaces:**
- Produces:
  - `type MapConfig = { id: string; svgUrl: string; bounds: [[number, number], [number, number]]; rotation: 180; viewBox: { width: number; height: number } }`
  - `type LayerRule = { ids: string[]; cost: 0 | 10 | 15 | 20; strokeWidth?: number }`
  - `SHORELINE: MapConfig`, `SHORELINE_PAINT_ORDER: LayerRule[]` (`src/maps/shoreline.ts`)
  - `gameToSvg(map: MapConfig, x: number, z: number): { sx: number; sy: number }`
  - `svgToGame(map: MapConfig, sx: number, sy: number): { x: number; z: number }`
  - `svgToCell(sx: number, sy: number, cellSize: number): { col: number; row: number }` (내림)
  - `cellToSvg(col: number, row: number, cellSize: number): { sx: number; sy: number }` (칸 중심)

- [ ] **Step 1: Vite React TS 프로젝트를 만들고 의존성을 설치한다**

저장소 루트에서 `npm create vite@latest . -- --template react-ts`를 실행한다(기존 파일은 유지). 그다음 `npm install --save-exact leaflet` 그리고 `npm install --save-exact -D vitest tsx @resvg/resvg-js @types/leaflet @types/node`를 실행한다. `package.json` scripts에 `"test": "vitest run"`, `"build:grid": "tsx scripts/build-cost-grid.ts"`를 추가한다. `.gitignore`에 `data/raw/`와 `public/data/`를 추가한다. Vite 템플릿의 예제 컴포넌트와 CSS는 지운다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```ts
// tests/engine/coords.test.ts
import { SHORELINE } from '../../src/maps/shoreline';
import { gameToSvg, svgToGame, svgToCell, cellToSvg } from '../../src/engine/coords';

test('bounds 첫 모서리는 SVG 원점', () => {
  expect(gameToSvg(SHORELINE, 504, -415)).toEqual({ sx: 0, sy: 0 });
});
test('bounds 반대 모서리는 SVG 오른쪽 아래', () => {
  expect(gameToSvg(SHORELINE, -1056, 618)).toEqual({ sx: 1560, sy: 1033 });
});
test('왕복 변환', () => {
  const { sx, sy } = gameToSvg(SHORELINE, -200.5, 87.25);
  expect(svgToGame(SHORELINE, sx, sy)).toEqual({ x: -200.5, z: 87.25 });
});
test('칸 변환', () => {
  expect(svgToCell(10.9, 3.2, 1)).toEqual({ col: 10, row: 3 });
  expect(cellToSvg(10, 3, 1)).toEqual({ sx: 10.5, sy: 3.5 });
  expect(svgToCell(10.9, 3.2, 2)).toEqual({ col: 5, row: 1 });
});
```

- [ ] **Step 3: 테스트가 실패하는지 확인한다**

Run: `npx vitest run tests/engine/coords.test.ts`
Expected: FAIL (모듈 없음)

- [ ] **Step 4: `src/maps/shoreline.ts`와 `src/engine/coords.ts`를 구현한다**

`SHORELINE`은 Global Constraints의 값으로 채운다(`svgUrl`은 `/data/shoreline/map.svg`, `viewBox`는 `{ width: 1559.5717, height: 1032.4935 }`). `SHORELINE_PAINT_ORDER`는 **뒤에 오는 규칙이 앞의 규칙을 덮어쓰는** 칠하기 순서다. 아래 표를 이 순서 그대로 옮긴다. 이 표에 없는 칸은 `0`(통과 불가)이다.

| 순서 | ids | cost | strokeWidth |
|---|---|---|---|
| 1 | `Base_Terrain` | 10 | |
| 2 | `Forest` | 15 | |
| 3 | `Rocks` | 0 | |
| 4 | `Water` | 0 | |
| 5 | `Roads`, `Roads_Unpaved`, `Roads_Small`, `Roads_Medium`, `Path`, `Pavement`, `Pavement_over_Rocks`, `Docks`, `Railroad` | 10 | |
| 6 | `Small_Buildings`, `Medium_Buildings`, `Large_Buildings`, `Terminal` | 20 | |
| 7 | `Floors-Locked-1`, `Powerline_Towers`, `Mines` | 0 | |
| 8 | `Fences`, `Limit` | 0 | 1.5 |

`gameToSvg`는 `sx = bounds[0][0] − x`, `sy = z − bounds[0][1]`이다. `rotation`이 180이 아니면 예외를 던진다(다른 맵은 6단계에서 다룬다).

- [ ] **Step 5: 테스트가 통과하는지 확인한다**

Run: `npx vitest run tests/engine/coords.test.ts`
Expected: PASS (4개)

- [ ] **Step 6: 커밋한다**

```bash
git add -A
git commit -m "feat: scaffold app and add Shoreline coordinate transforms"
```

---

### 작업 2: 이동 비용 격자 빌드 스크립트

**Files:**
- Create: `src/engine/grid.ts`, `scripts/build-cost-grid.ts`, `tests/fixtures/mini.svg`
- Test: `tests/scripts/build-cost-grid.test.ts`

**Interfaces:**
- Consumes: `MapConfig`, `LayerRule`, `SHORELINE`, `SHORELINE_PAINT_ORDER` (작업 1)
- Produces:
  - `type CostGrid = { width: number; height: number; cellSize: number; costs: Uint8Array }` (행 우선, 인덱스 = `row * width + col`)
  - `type CostGridMeta = { mapId: string; width: number; height: number; cellSize: number; builtAt: string; paintOrder: LayerRule[] }`
  - `costAt(grid: CostGrid, col: number, row: number): number` (격자 밖은 `0`)
  - `parseCostGrid(meta: CostGridMeta, buf: ArrayBuffer): CostGrid` (`grid.ts`)
  - `buildCostGrid(svgText: string, viewBox: { width: number; height: number }, rules: LayerRule[], cellSize: number): CostGrid` (`scripts/build-cost-grid.ts`에서 export)
  - 실행 결과 파일: `public/data/shoreline/cost-grid.bin`, `public/data/shoreline/cost-grid.json`(`CostGridMeta`), `public/data/shoreline/map.svg`

- [ ] **Step 1: 테스트용 작은 SVG를 만든다**

`tests/fixtures/mini.svg`: viewBox `0 0 10 10`. 최상위 `<g>` 아래에 id가 있는 `<g>`를 둔다.
- `Base_Terrain`: 전체(0,0)~(10,10) 사각형
- `Forest`: (0,0)~(5,5)
- `Water`: (5,0)~(10,5)
- `Docks`: (6,1)~(8,3), 물 위의 부두
- `Large_Buildings`: (0,6)~(3,9)
- `Fences`: (5,5)~(5,10)의 세로선 path (`fill="none"`, `stroke` 없음)

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```ts
// tests/scripts/build-cost-grid.test.ts
import { readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { costAt } from '../../src/engine/grid';
import { SHORELINE_PAINT_ORDER } from '../../src/maps/shoreline';

const svg = readFileSync('tests/fixtures/mini.svg', 'utf8');
const grid = buildCostGrid(svg, { width: 10, height: 10 }, SHORELINE_PAINT_ORDER, 1);

test('크기', () => { expect([grid.width, grid.height]).toEqual([10, 10]); });
test('숲은 15', () => { expect(costAt(grid, 2, 2)).toBe(15); });
test('물은 막힘', () => { expect(costAt(grid, 9, 4)).toBe(0); });
test('물 위 부두는 덮어써서 10', () => { expect(costAt(grid, 7, 2)).toBe(10); });
test('건물은 20', () => { expect(costAt(grid, 1, 7)).toBe(20); });
test('fill 없는 담장 선도 strokeWidth로 막힘', () => { expect(costAt(grid, 5, 7)).toBe(0); });
test('그 밖의 지형은 10', () => { expect(costAt(grid, 8, 8)).toBe(10); });
test('격자 밖은 0', () => { expect(costAt(grid, -1, 0)).toBe(0); });
```

- [ ] **Step 3: 테스트가 실패하는지 확인한다**

Run: `npx vitest run tests/scripts/build-cost-grid.test.ts`
Expected: FAIL (모듈 없음)

- [ ] **Step 4: `grid.ts`와 `buildCostGrid`를 구현한다**

`buildCostGrid`는 규칙마다 다음을 한다.
1. 원본 SVG에서 `ids`에 해당하는 `<g id>` 요소만 남긴 SVG 문서를 만든다. 남긴 요소에는 `fill:#000; fill-opacity:1`을 강제하고, `strokeWidth`가 있으면 `stroke:#000; stroke-width:<값>`도 강제한다. 원본 `<style>`은 지운다.
2. `@resvg/resvg-js`로 너비 `ceil(viewBox.width / cellSize)` 픽셀로 렌더링한다(`fitTo: { mode: 'width', value }`, 배경 투명).
3. 알파가 128 이상인 픽셀 칸에 그 규칙의 `cost`를 쓴다. 칠하기 순서대로 덮어쓴다.

중첩된 `<g>`를 뽑을 때는 조상 요소들의 `transform` 속성을 같은 순서로 감싸서 유지한다. 그러지 않으면 위치가 어긋난다. 요소 추출은 문자열 처리 대신 XML 파서를 쓴다. 의존성을 하나 더 들이기보다 `@resvg/resvg-js`와 함께 쓰기 쉬운 `fast-xml-parser`를 `--save-exact -D`로 추가해도 된다. id가 중첩 `<g>` 안에 있어도(예: `Buildings` 안의 `Large_Buildings`) 찾아야 한다.

스크립트를 직접 실행하면(`import.meta.url`이 실행 파일일 때) 다음을 한다. `SHORELINE` 원본 SVG를 `https://assets.tarkov.dev/maps/svg/Shoreline.svg`에서 받아 `data/raw/Shoreline.svg`에 저장한다(이미 있으면 다시 받지 않음). 격자를 만들어 `public/data/shoreline/cost-grid.bin`(원시 `Uint8Array`)과 `cost-grid.json`을 쓰고, 원본 SVG를 `public/data/shoreline/map.svg`로 복사한다. 마지막에 비용 값별 칸 수와 소요 시간을 출력한다.

- [ ] **Step 5: 테스트가 통과하는지 확인한다**

Run: `npx vitest run tests/scripts/build-cost-grid.test.ts`
Expected: PASS (8개)

- [ ] **Step 6: 실제 쇼어라인으로 실행한다**

Run: `npm run build:grid`
Expected: `public/data/shoreline/cost-grid.bin` 크기가 `1560 × 1033 = 1,611,480` 바이트이고, 출력에 비용 0, 10, 15, 20이 모두 0보다 큰 칸 수로 나온다.

- [ ] **Step 7: 커밋한다**

```bash
git add -A
git commit -m "feat: build Shoreline cost grid from SVG layers"
```

---

### 작업 3: 최소 힙과 다익스트라

**Files:**
- Create: `src/engine/heap.ts`, `src/engine/dijkstra.ts`
- Test: `tests/engine/heap.test.ts`, `tests/engine/dijkstra.test.ts`

**Interfaces:**
- Consumes: `CostGrid`, `costAt` (작업 2)
- Produces:
  - `class MinHeap { push(id: number, priority: number): void; pop(): number; get size(): number }` (`pop`은 우선순위가 가장 작은 id. 같은 id를 여러 번 넣는 방식(lazy deletion)을 허용한다)
  - `type DistanceField = { dist: Float32Array; prev: Int32Array }` (도달 불가는 `Infinity`, 시작 칸의 `prev`는 `-1`)
  - `distancesFrom(grid: CostGrid, startCol: number, startRow: number): DistanceField`
  - `pathTo(field: DistanceField, grid: CostGrid, col: number, row: number): Array<{ col: number; row: number }>` (시작 칸부터 그 칸까지. 도달 불가면 빈 배열)

이동 비용: 직선 이동 `cellSize`, 대각선 `cellSize × √2`에 `(출발 칸 cost + 도착 칸 cost) / 20`을 곱한다. 비용 `0`인 칸으로는 들어갈 수 없다. 대각선 이동은 양옆 직선 이웃 두 칸이 모두 통과 가능할 때만 허용한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/engine/heap.test.ts`: `[5, 1, 4, 1, 3]` 우선순위로 넣고 꺼내면 우선순위 순서(1, 1, 3, 4, 5)대로 나오고 `size`가 0이 된다.

`tests/engine/dijkstra.test.ts`는 문자열로 만든 작은 격자를 쓴다(`.` = 10, `#` = 0, `f` = 15). 테스트 안에 `gridFrom(rows: string[]): CostGrid` 도우미를 둔다.
```ts
test('빈 격자에서 직선 거리', () => {
  const g = gridFrom(['.....']);
  expect(distancesFrom(g, 0, 0).dist[4]).toBeCloseTo(4);
});
test('벽을 돌아가면 직선보다 멀다', () => {
  const g = gridFrom(['..#..', '..#..', '.....']);
  const d = distancesFrom(g, 0, 0).dist[4];          // (4,0)
  expect(d).toBeGreaterThan(4);
  // (0,0)→(1,1)→(1,2)→(2,2)→(3,2)→(4,1)→(4,0): 벽 옆 대각선은 모서리 규칙으로 막혀 직선 4번 + 대각선 2번
  expect(d).toBeCloseTo(4 + 2 * Math.SQRT2);
});
test('대각선 모서리 뚫기 금지', () => {
  const g = gridFrom(['.#', '#.']);
  expect(distancesFrom(g, 0, 0).dist[3]).toBe(Infinity);
});
test('숲은 1.5배', () => {
  const g = gridFrom(['.ff']);
  expect(distancesFrom(g, 0, 0).dist[2]).toBeCloseTo(1.25 + 1.5);
});
test('경로 복원', () => {
  const g = gridFrom(['...']);
  const f = distancesFrom(g, 0, 0);
  expect(pathTo(f, g, 2, 0)).toEqual([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }]);
});
test('도달 불가면 빈 경로', () => {
  const g = gridFrom(['.#.']);
  expect(pathTo(distancesFrom(g, 0, 0), g, 2, 0)).toEqual([]);
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

Run: `npx vitest run tests/engine/heap.test.ts tests/engine/dijkstra.test.ts`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: `heap.ts`와 `dijkstra.ts`를 구현한다**

힙은 `Int32Array`/`Float64Array` 기반 이진 힙이다. 다익스트라는 타입 배열(`Float32Array`, `Int32Array`)만 쓰고 객체를 칸마다 만들지 않는다. 쇼어라인 격자(160만 칸)에서 한 번 실행이 수백 ms 안에 끝나야 작업 6의 시간 기준을 맞출 수 있다.

- [ ] **Step 4: 테스트가 통과하는지 확인한다**

Run: `npx vitest run tests/engine/heap.test.ts tests/engine/dijkstra.test.ts`
Expected: PASS (7개)

- [ ] **Step 5: 커밋한다**

```bash
git add -A
git commit -m "feat: add grid Dijkstra with no corner cutting"
```

---

### 작업 4: 통과 가능한 칸으로 옮기기

**Files:**
- Modify: `src/engine/dijkstra.ts`
- Test: `tests/engine/snap.test.ts`

**Interfaces:**
- Consumes: `CostGrid`, `costAt`
- Produces: `snapToWalkable(grid: CostGrid, col: number, row: number, maxRadiusCells: number): { col: number; row: number } | null` (자기 칸이 통과 가능하면 그대로. 아니면 반경 안에서 유클리드 거리가 가장 가까운 통과 가능 칸. 거리가 같으면 row가 작은 쪽, 그다음 col이 작은 쪽. 없으면 `null`)

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```ts
test('통과 가능하면 그대로', () => {
  expect(snapToWalkable(gridFrom(['...']), 1, 0, 10)).toEqual({ col: 1, row: 0 });
});
test('막힌 칸이면 가장 가까운 칸', () => {
  expect(snapToWalkable(gridFrom(['###', '##.']), 0, 0, 10)).toEqual({ col: 2, row: 1 });
});
test('반경 밖이면 null', () => {
  expect(snapToWalkable(gridFrom(['####.']), 0, 0, 3)).toBeNull();
});
test('격자 밖 좌표도 null 또는 안쪽 칸', () => {
  expect(snapToWalkable(gridFrom(['...']), -5, 0, 2)).toBeNull();
});
```
`gridFrom`은 작업 3의 도우미를 `tests/engine/helpers.ts`로 옮겨 함께 쓴다.

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

Run: `npx vitest run tests/engine/snap.test.ts`
Expected: FAIL

- [ ] **Step 3: `snapToWalkable`을 구현한다**

- [ ] **Step 4: 테스트가 통과하는지 확인한다**

Run: `npx vitest run tests/engine`
Expected: PASS (전체)

- [ ] **Step 5: 커밋한다**

```bash
git add -A
git commit -m "feat: snap blocked points to nearest walkable cell"
```

---

### 작업 5: 방문 순서와 탈출구 고르기, `planRoute`

**Files:**
- Create: `src/engine/order.ts`, `src/engine/route.ts`
- Test: `tests/engine/order.test.ts`, `tests/engine/route.test.ts`

**Interfaces:**
- Consumes: `distancesFrom`, `pathTo`, `snapToWalkable`, `gameToSvg`, `svgToCell`, `cellToSvg`, `CostGrid`, `MapConfig`
- Produces:
  - `type OrderInput = { dist: number[][]; start: number; targets: number[]; exits: number[] }` (`dist[i][j]`는 노드 i→j 거리, 도달 불가는 `Infinity`)
  - `type OrderResult = { order: number[]; exit: number | null; total: number; unreachable: number[] }` (`order`는 도달 가능한 목표의 방문 순서, `total`은 시작부터 탈출구까지의 거리이며 탈출구가 없으면 마지막 목표까지)
  - `solveOrder(input: OrderInput): OrderResult`
  - `type RoutePoint = { x: number; z: number }` (게임 좌표)
  - `type PlannedRoute = { order: number[]; exit: number | null; totalCost: number; totalMeters: number; legs: Array<Array<{ sx: number; sy: number }>>; unreachableTargets: number[]; unreachableExits: number[]; snapped: number[] }`
    - `totalCost`는 순서를 고를 때 쓴 환산 거리(비용 가중치 포함)이고, `totalMeters`는 `legs` 점들을 이은 실제 길이(가중치 없음)다.
    - `order`, `exit`, `unreachableTargets`, `unreachableExits`의 숫자는 **입력 배열 안의 인덱스**다. `snapped`에는 옮긴 점이 `start`이면 `-1`, 목표이면 그 목표 인덱스가 들어간다.
    - `legs`는 구간별 SVG 좌표 점 목록이다(시작→첫 목표, …, 마지막 목표→탈출구).
  - `planRoute(map: MapConfig, grid: CostGrid, start: RoutePoint, targets: RoutePoint[], exits: RoutePoint[]): PlannedRoute`

`solveOrder` 규칙:
1. `dist[start][t]`가 `Infinity`인 목표는 `unreachable`로 뺀다.
2. 남은 목표가 12개 이하면 Held-Karp로 "시작 → 모든 목표 → 탈출구 하나" 총합이 최소인 순서와 탈출구를 함께 구한다. 탈출구 후보는 마지막 목표에서 도달 가능한 것만 쓴다.
3. 13개 이상이면 최근접 이웃으로 순서를 만들고 2-opt로 개선한다. 그 뒤 마지막 목표에서 가장 가까운 탈출구를 고른다.
4. 도달 가능한 탈출구가 없으면 `exit = null`이다.

`planRoute` 규칙: 모든 점을 게임 좌표 → SVG → 칸으로 바꾸고 `snapToWalkable(…, 10 / cellSize)`로 옮긴다. 옮길 수 없는 목표는 `unreachableTargets`에, 탈출구는 `unreachableExits`에 넣는다. 시작점을 옮길 수 없으면 `order = []`, `exit = null`이고 모든 목표가 `unreachableTargets`인 결과를 돌려준다. 다익스트라는 시작점과 각 목표에서 한 번씩 돌린다(탈출구에서는 돌리지 않는다. 무방향 그래프라 거리가 대칭이다). 경로 복원은 각 구간의 출발점 필드로 한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/engine/order.test.ts`:
```ts
test('Held-Karp는 완전 탐색과 같은 총합', () => {
  // 시드 고정 난수(mulberry32, 시드 1~20)로 평면 위 점 8개(시작 0, 목표 1~5, 탈출구 6~7)를 만들고
  // 유클리드 거리 행렬을 쓴다. 목표 순열 120개 × 탈출구 2개를 모두 따진 최소 총합과
  // solveOrder().total이 1e-9 이내로 같아야 한다.
});
test('도달 불가 목표는 빼고 나머지로 계산', () => {
  const I = Infinity;
  const dist = [[0, 1, I, 5], [1, 0, I, 4], [I, I, 0, I], [5, 4, I, 0]];
  expect(solveOrder({ dist, start: 0, targets: [1, 2], exits: [3] }))
    .toEqual({ order: [1], exit: 3, total: 5, unreachable: [2] });
});
test('탈출구에 못 가면 exit null', () => {
  const I = Infinity;
  const dist = [[0, 2, I], [2, 0, I], [I, I, 0]];
  expect(solveOrder({ dist, start: 0, targets: [1], exits: [2] }))
    .toEqual({ order: [1], exit: null, total: 2, unreachable: [] });
});
test('탈출구는 끝 지점 포함 총합으로 고른다', () => {
  // 0→1→2 뒤에는 가까운 탈출구가 없지만(10), 0→2→1 뒤에는 탈출구 4가 1m
  const dist = [
    [0, 1, 1, 9, 9],
    [1, 0, 1, 10, 1],
    [1, 1, 0, 10, 10],
    [9, 10, 10, 0, 5],
    [9, 1, 10, 5, 0],
  ];
  expect(solveOrder({ dist, start: 0, targets: [1, 2], exits: [3, 4] }))
    .toEqual({ order: [2, 1], exit: 4, total: 3, unreachable: [] });
});
test('목표 20개는 근사 해로 1초 안에 끝나고 모든 목표를 방문', () => {
  // 평면 위 무작위 점 21개 + 탈출구 3개의 유클리드 거리 행렬
  // 기대: order가 목표 20개의 순열, 실행 시간 < 1000ms
});
```

`tests/engine/route.test.ts`는 `SHORELINE`과 같은 회전 규칙을 쓰는 테스트 전용 `MapConfig`인 `TEST_MAP`(`bounds: [[0, 0], [-20, 20]]`, 그러면 `sx = −x`, `sy = z`)와 작은 격자를 쓴다.
이 설정에서 칸 `(col, row)`의 중심은 게임 좌표 `at(col, row) = { x: -(col + 0.5), z: row + 0.5 }`이다. 테스트 안에 `at` 도우미를 둔다.
```ts
test('벽 너머 목표를 돌아서 방문하고 탈출', () => {
  const g = gridFrom(['..#..', '..#..', '.....']);
  const r = planRoute(TEST_MAP, g, at(0, 0), [at(4, 0)], [at(4, 2)]);
  expect(r.order).toEqual([0]);
  expect(r.exit).toBe(0);
  expect(r.legs).toHaveLength(2);
  expect(r.legs[1][0]).toEqual(r.legs[0][r.legs[0].length - 1]);
  expect(r.totalMeters).toBeCloseTo(4 + 2 * Math.SQRT2 + 2);
  expect(r.totalCost).toBeCloseTo(4 + 2 * Math.SQRT2 + 2);   // 전부 비용 10이라 같음
});
test('숲을 지나면 환산 거리만 늘고 실제 길이는 그대로', () => {
  const r = planRoute(TEST_MAP, gridFrom(['.ff']), at(0, 0), [at(2, 0)], []);
  expect(r.totalMeters).toBeCloseTo(2);
  expect(r.totalCost).toBeCloseTo(2.75);
});
test('막힌 칸에 찍힌 시작점은 옮기고 snapped에 -1', () => {
  const r = planRoute(TEST_MAP, gridFrom(['#....']), at(0, 0), [at(4, 0)], []);
  expect(r.snapped).toEqual([-1]);
  expect(r.legs[0][0]).toEqual({ sx: 1.5, sy: 0.5 });
  expect(r.exit).toBeNull();
});
test('둘러싸인 목표는 unreachableTargets', () => {
  const g = gridFrom(['.....', '.###.', '.#.#.', '.###.']);
  const r = planRoute(TEST_MAP, g, at(0, 0), [at(2, 2), at(4, 3)], []);
  expect(r.unreachableTargets).toEqual([0]);
  expect(r.order).toEqual([1]);
});
test('시작점을 옮길 수 없으면 빈 루트', () => {
  const r = planRoute(TEST_MAP, gridFrom(['###############']), at(0, 0), [at(14, 0)], []);
  expect(r).toMatchObject({ order: [], exit: null, unreachableTargets: [0], legs: [] });
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인한다**

Run: `npx vitest run tests/engine/order.test.ts tests/engine/route.test.ts`
Expected: FAIL

- [ ] **Step 3: `order.ts`와 `route.ts`를 구현한다**

- [ ] **Step 4: 테스트가 통과하는지 확인한다**

Run: `npx vitest run`
Expected: PASS (전체)

- [ ] **Step 5: 커밋한다**

```bash
git add -A
git commit -m "feat: solve visit order and exit, add planRoute"
```

---

### 작업 6: Worker와 시험 화면

**Files:**
- Create: `src/engine/route.worker.ts`, `src/spike/SpikeApp.tsx`, `src/spike/spike.css`
- Modify: `src/main.tsx`, `index.html`

**Interfaces:**
- Consumes: `planRoute`, `parseCostGrid`, `CostGridMeta`, `SHORELINE`, `gameToSvg`, `svgToGame`
- Produces:
  - Worker 메시지: 요청 `{ type: 'plan'; start: RoutePoint; targets: RoutePoint[]; exits: RoutePoint[] }`, 응답 `{ type: 'result'; route: PlannedRoute; ms: number }` 또는 `{ type: 'error'; message: string }`. Worker는 시작할 때 `/data/shoreline/cost-grid.json`과 `.bin`을 한 번 받아 둔다.

시험 화면 요구사항:
- Leaflet `CRS.Simple`에 `map.svg`를 이미지 오버레이로 깐다. SVG 좌표 `(sx, sy)` ↔ Leaflet `[lat, lng] = [viewBox.height − sy, sx]`.
- 지도 SVG는 설계 7장처럼 `grayscale(1) sepia(.35) brightness(.55) contrast(1.15)` 필터로 어둡게 깐다.
- 상단 도구 막대에서 모드를 고른다: `시작점`(하나만), `목표`(여러 개), `탈출구`(여러 개), `지우기`. 지도를 클릭하면 그 모드의 점이 생긴다. 점은 게임 좌표로 저장한다.
- `계산` 버튼을 누르면 Worker에 보낸다. 결과 경로는 구간마다 앰버 실선으로 그리고, 목표에 방문 순서 번호를 붙이고, 고른 탈출구를 녹색으로 강조한다. 도달 불가 점은 빨간 테두리로, 옮겨진 점은 원래 위치에서 옮긴 위치로 점선을 긋는다.
- 계산 시간(ms), 실제 이동 거리(`totalMeters`, m), 환산 거리(`totalCost`)를 표시한다.
- `비용 격자 보기` 토글: 격자를 캔버스로 그려 반투명 오버레이로 겹친다(0 = 빨강, 10 = 투명, 15 = 초록, 20 = 파랑). 레이어 분류 문제를 눈으로 찾기 위한 것이다.
- 점 배치를 `localStorage`에 저장하고 다시 불러온다(새로고침 후에도 같은 시나리오를 다시 계산할 수 있게).

- [ ] **Step 1: Worker와 화면을 구현한다**

- [ ] **Step 2: 타입 검사와 테스트를 실행한다**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 오류 없음, 테스트 PASS

- [ ] **Step 3: Orca 터미널에서 개발 서버를 띄운다**

Run: `orca terminal create --worktree active --title "dev" --command "npm run dev" --json`, 이어서 `orca ports --json`으로 포트를 확인한다.
Expected: Vite 서버가 떠 있고 포트가 보인다.

- [ ] **Step 4: Orca 내장 브라우저로 동작을 확인한다**

`orca tab create --url http://localhost:<포트> --json`으로 연다. 시작점 1개, 목표 12개, 탈출구 3개를 쇼어라인 곳곳에 찍고 계산한다.
Expected: 12개 기준 계산 시간이 3000ms 미만이고, 계산 중에도 지도를 움직일 수 있다. 경로가 물을 건너지 않는다. `orca screenshot`으로 결과를 저장한다.

- [ ] **Step 5: 커밋하고 Orca 코멘트를 갱신한다**

```bash
git add -A
git commit -m "feat: add route worker and spike viewer"
orca worktree set --worktree active --comment "1단계 시험 화면 완료; 사용자 검증 대기" --json
```

---

### 작업 7: 사용자 검증과 결과 기록

**Files:**
- Create: `docs/superpowers/specs/2026-11-09-phase1-spike-results.md`
- Modify: `src/maps/shoreline.ts` (검증 결과에 따라 칠하기 순서와 비용 값만)

이 작업은 사용자와 함께 한다. 사용자가 시험 화면에서 실제 게임 경험과 비교한다.

- [ ] **Step 1: 사용자에게 시나리오 3개 이상을 확인받는다**

사용자가 평소 다니는 쇼어라인 루트(예: 스폰 → 리조트 → 탈출)를 시험 화면에 찍게 하고, 계산된 경로가 실제와 비슷한지 묻는다. 어긋난 곳마다 `비용 격자 보기`로 원인 레이어를 찾는다.

- [ ] **Step 2: 원인이 레이어 분류나 비용이면 `SHORELINE_PAINT_ORDER`를 고치고 다시 만든다**

Run: `npm run build:grid && npx vitest run`
Expected: 테스트 PASS. 같은 시나리오를 다시 계산해 사용자에게 확인받는다.

- [ ] **Step 3: 결과 문서를 쓴다**

`2026-11-09-phase1-spike-results.md`에 다음을 적는다: 확인한 시나리오와 사용자 판단, 바꾼 칠하기 순서와 비용 값, 남은 문제(예: 건물 내부, 층, 열쇠 문), 그리고 **결론** 중 하나("SVG 자동 계산으로 2단계 진행" / "보완 후 진행: 무엇을" / "접근 재검토"). 결론은 사용자의 말로 적는다.

- [ ] **Step 4: 커밋하고 Orca 코멘트를 갱신한다**

```bash
git add -A
git commit -m "docs: record phase 1 spike results"
orca worktree set --worktree active --comment "1단계 완료: <결론 한 줄>" --json
```
