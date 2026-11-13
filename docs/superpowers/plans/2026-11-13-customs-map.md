# 커스텀 맵 루트(6단계 첫 맵) — 구현 계획

> **For agentic workers:** Orca 하위 워크트리 에이전트가 서브에이전트 없이 직접 따라간다(superpowers:executing-plans). 작업 2와 작업 3 끝에서 **사용자 확인을 받으러 멈춘다**. 구현이 끝나면 같은 워크트리에서 `orca orchestration worker-start --worktree current --agent claude`로 검토 워커(보고만 함)를 띄우고, 지적을 고친 뒤 워크트리 코멘트를 갱신한다(저장소 `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 커스텀에서도 쇼어라인처럼 퀘스트를 고르고, 스폰을 찍으면 자동 루트·준비물·탈출구·미션 카드가 나오게 한다. 이번에는 **지상 한 층**으로 계산한다(건물 층은 다음 계획 6-B).

**Architecture:**
- **맵별 설정 하나로 묶기**: 지금 쇼어라인 전용으로 박혀 있는 값(지도 크기, 비용 칠하기 순서, 탈출구 표, 지명, 데이터 폴더)을 `RouteMap` 설정 하나로 모은다. 빌드 스크립트는 `--map <id>`를 받고 `public/data/<id>/`에 쓴다. 앱은 고른 맵의 설정과 데이터 폴더를 쓴다.
- **커스텀은 설정과 표만 추가**: 엔진(격자, 다익스트라, 순서 계산, A*)과 화면은 그대로 쓴다. 커스텀 설정 파일 하나와 데이터만 늘어난다.
- **쇼어라인은 그대로**: 일반화 전후로 쇼어라인 생성 데이터가 바이트 단위로 같아야 한다.

**Tech Stack:** 기존과 같다. 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (6.1~6.3, 9장 6단계, 10-2)

## 전제(2026-11-13 확인)

- `data/raw/Customs.svg`: viewBox 1062.48×535.17(1단위 ≈ 1m). registry의 커스텀 `bounds [[698,-307],[-372,237]]`, `rotation 180`.
- 지상 레이어(`Ground_Level` 안): `Ground`, `Trees`, `River`, `Dirt_Roads`, `Pavement`, `Roads`, `Main_Roads`, `High_Roads`, `Railway`, `Fence`, `Buildings`(`Garages-2`, `Big_Buildings-2`, `Small_Buildings-2`), `Limit`, `Rocks`, `Sniper`, `Powerline_Towers`, `Powerlines`. `<use>` 65개(기존 `<use>` 펼치기가 처리).
- 층 레이어: `Underground_Level`, `First_Floor`(`Buildings-1`, `Locked-1`, 건물별 `Streamers-1f`, `Gas_Station`, `3s-1f`, `2s-1f` 등), `Second_Floor`, `Third_Floor`. **이번 계획에서는 쓰지 않는다**(6-B).
- tarkov.dev 데이터(`data/raw/json/maps*.json`): PMC 탈출구 Crossroads, RUAF Roadblock, Railroad Passage (Flare), ZB-1013, ZB-1011, Trailer Park, Dorms V-Ex, Old Gas Station, Smugglers' Boat, Smugglers' Bunker (ZB-1012), 공용 Boiler Room Basement (Co-op). 트랜짓: 리저브, 팩토리, 인터체인지, 쇼어라인. PMC 스폰 120개.
- 지역 분류(`quest-regions.json`)에서 커스텀 퀘스트는 81개다.
- 쇼어라인 전용 코드 위치: `src/maps/shoreline.ts`(설정·표), `scripts/build-*.ts`의 `OUT_DIR`·`MAP_NAME`·`SHORELINE` import, `src/engine/quest.worker.ts`·`FloorDebug.tsx`의 `data/shoreline/`, `src/app/MapView.tsx`·`WallEditor.tsx`의 `SHORELINE`, `src/app/Root.tsx`의 `map.id === 'shoreline'`, `src/data/types.ts`의 `mapId: 'shoreline'`.

## Global Constraints

- 비용 값은 사용자 결정 그대로: 평지 10, 숲 15, 건물 20, 막힘 0.
- 게임 클라이언트 파일과 그 파생 데이터는 쓰지 않는다. EFT Library는 사실 확인에만 쓰고, 지도·그림은 복사하거나 따라 그리지 않는다.
- 위키 CDN 봇 검사를 우회하지 않는다.
- 화면은 A안 PDA 스타일, 한국어 문구, "미션" 용어를 쓴다. 세로 1080×1920에서도 동작한다.
- 쇼어라인 동작과 생성 데이터는 바뀌지 않는다(작업 1에서 바이트 비교로 막는다).
- 리조트 층·벽 코드(`shoreline-resort.ts`, `walls.ts`, 편집 도구)는 쇼어라인에만 붙어 있게 두고, 이번에 일반화하지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 붙인다.

## Review Focus

1. **쇼어라인이 조용히 바뀜**: 설정을 옮기다 칠하기 순서나 탈출구 표가 달라지는 것. 작업 1에서 생성물 바이트 비교 테스트로 막는다.
2. **맵을 바꿔도 이전 맵 상태가 남음**: 쇼어라인에서 고른 퀘스트·스폰·루트·진행 기록이 커스텀 화면에 섞이는 것. 저장 키를 맵별로 나누고 테스트한다(작업 4).
3. **커스텀 비용 격자의 큰 구멍·막힘**: 강(River) 건너는 다리, 철길, 담장 틈이 막히거나 건물 덩어리가 통째로 막히는 것. 작업 2의 사용자 확인 화면과 연결 지역 크기 검사로 잡는다.
4. **탈출구 조건 오류**: 스폰 위치에 따라 못 쓰는 탈출구, 돈·아이템이 드는 탈출구를 조건 없이 고르는 것. 조건 표와 사용자 확인으로 막는다(작업 3).
5. **높은 층 미션의 위치**: 이번에는 지상으로 계산하므로 2·3층 미션이 그 아래 땅으로 잡힌다. 정류장에 층 표시("2층")와 "건물 층은 대략" 표시를 붙인다(작업 3 테스트).

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/maps/route-maps.ts` | `RouteMap` 타입과 루트를 짤 수 있는 맵 표 `ROUTE_MAPS`(쇼어라인, 커스텀) |
| `src/maps/shoreline.ts` | 쇼어라인 값을 `RouteMap` 모양으로 내보낸다(값은 그대로) |
| `src/maps/customs.ts` | 커스텀 설정: 칠하기 순서, 탈출구·트랜짓 표, 지명, 제외 퀘스트 |
| `scripts/map-arg.ts` | `--map <id>` 읽기와 `public/data/<id>/` 경로 |
| `scripts/build-*.ts` | 맵 인자를 받아 그 맵 설정으로 만든다 |
| `src/app/Root.tsx`, `App.tsx`, `MapView.tsx`, `state.ts`, `src/engine/quest.worker.ts` | 고른 맵의 설정·데이터 폴더·저장 키를 쓴다 |

---

### 작업 1: 맵별 설정으로 일반화(쇼어라인 그대로)

**Interfaces — Produces:**
```ts
// src/maps/route-maps.ts
export type RouteMap = {
  id: string;                         // tarkov.dev normalizedName ('shoreline', 'customs')
  config: MapConfig;                  // 기존 타입(id, svgUrl, bounds, rotation, viewBox). rotation 타입은 0|90|180|270으로 넓힌다
  rawSvg: string;                     // 'data/raw/Shoreline.svg'
  paintOrder: LayerRule[];
  exitUnconditional: ReadonlySet<string>;
  exitExcluded: ReadonlySet<string>;
  exitRequirements: Record<string, string>;
  transitConditions: Record<string, string>;
  transitLabelLeft: ReadonlySet<string>;
  questExcluded: ReadonlySet<string>;
  labels: MapLabel[];
  spawnClusterMeters: number;         // 쇼어라인 20
  hasFloors: boolean;                 // 쇼어라인 true(리조트), 커스텀 false
};
export const ROUTE_MAPS: Record<string, RouteMap>;
export function dataDir(id: string): string; // `data/${id}/` (앱은 BASE_URL 앞에 붙임, 스크립트는 'public/' 앞에 붙임)
// scripts/map-arg.ts
export function mapFromArgs(argv: string[]): RouteMap; // --map 없으면 shoreline, 모르는 id면 목록과 함께 throw
```
- `MapData.mapId`는 `string`으로 넓힌다.

- [ ] **Step 1: 기준 생성물 저장.** 지금 main에서 `npm run build:data`를 돌리고 `public/data/shoreline/`의 `cost-grid.bin`, `floor-*.bin`, `distance-matrix.bin`, `quests.json`(builtAt 제외), `guides.json`(builtAt 제외)의 해시를 원장에 적는다.
- [ ] **Step 2: 실패하는 테스트.** `tests/maps/route-maps.test.ts`: `ROUTE_MAPS.shoreline.paintOrder`가 지금의 `SHORELINE_PAINT_ORDER`와 같다(deep equal), `dataDir('customs') === 'data/customs/'`, `mapFromArgs(['--map','customs']).id === 'customs'`, `mapFromArgs([]).id === 'shoreline'`, `mapFromArgs(['--map','nope'])`가 throw.
- [ ] **Step 3: 구현.** `route-maps.ts`, `map-arg.ts`를 만들고 빌드 스크립트(`build-cost-grid`, `build-quest-data`, `build-distance-matrix`, `build-wiki-guides`)가 `mapFromArgs(process.argv)`의 값을 쓰게 한다. `build-floor-grids`·`draft-resort-walls`는 `hasFloors`가 false인 맵이면 아무것도 쓰지 않고 끝난다. `package.json`의 `build:data`는 `ROUTE_MAPS`의 맵마다 돌리는 스크립트(`scripts/build-all.ts`)로 바꾼다(지금은 쇼어라인만 있어도 된다).
- [ ] **Step 4: 앱.** 워커는 시작 메시지로 받은 `mapId`의 `dataDir`을 쓴다. `MapView`는 `SHORELINE` 대신 받은 `RouteMap`(크기, 지명, 트랜짓 라벨)을 쓴다. 층 버튼·계단·출입구는 `hasFloors`일 때만. `Root`는 `ROUTE_MAPS`에 있는 맵이면 `App`, 아니면 `MapPreview`.
- [ ] **Step 5: 확인.** `npx tsc -b && npm test && npm run lint && npm run build` 통과, `npm run build:data` 후 Step 1 해시와 모두 같음, Orca 브라우저에서 쇼어라인 루트 한 번 확인. 커밋.

### 작업 2: 커스텀 비용 격자(시험, 사용자 확인)

- `src/maps/customs.ts`의 `paintOrder` 시작안(뒤가 앞을 덮음):
  1. `Ground` 10
  2. `Trees` 15
  3. `River`, `Rocks` 0
  4. `Dirt_Roads`, `Pavement`, `Roads`, `Main_Roads`, `High_Roads`, `Railway` 10
  5. `Garages-2`, `Big_Buildings-2`, `Small_Buildings-2` 20
  6. `Locked-1`, `Powerline_Towers` 0
  7. `Fence`, `Limit` 0, strokeWidth 1.5
  - `Sniper`(저격 위험 구역으로 보임)와 `Powerlines`는 칠하지 않는다. SVG를 열어 실제 뜻이 다르면 원장에 판정을 적고 고친다.
- 다리: 강을 건너는 다리(Main Bridge, Junk Bridge)가 도로·포장 레이어로 칠해져 통과되는지 확인한다. 안 되면 원장에 판정을 적고 다리 레이어를 찾아 10으로 칠한다.
- [ ] **Step 1: 테스트.** `tests/scripts/build-cost-grid.test.ts`에 커스텀 실데이터 검사를 더한다: 가장 큰 연결 지역이 통과 칸의 95% 이상, PMC 스폰 120개 중 30m 안에 큰 연결 지역에 닿는 것 100%, Main Bridge·Junk Bridge 라벨 위치에서 10m 안에 통과 칸이 있음.
- [ ] **Step 2~4:** 실패 확인 → 커스텀 설정과 `npm run build:grid -- --map customs` → 통과 확인.
- [ ] **Step 5: 확인 화면.** 커스텀 비용 격자를 지도 위에 겹친 캡처(전체 1장) + 스폰 3곳(서쪽 Trailer Park 쪽, 가운데 Dorms 쪽, 동쪽 Crossroads 쪽)에서 New Gas·Old Gas·Dorms·Big Red까지 A* 경로를 그린 캡처 1장을 `data/raw/captures/customs-grid-*.png`로 남긴다.
- [ ] **Step 6 — 중간 확인(멈춤):** 커밋하고 워크트리 코멘트를 `"사용자 확인 필요: 커스텀 비용 격자·시험 경로 (캡처: data/raw/captures/customs-grid-*.png)" --unread`로 바꾸고 기다린다.

### 작업 3: 커스텀 퀘스트·탈출구·스폰·지명(사용자 확인)

- **퀘스트**: `npm run build:quests -- --map customs`. 맵 이름 조건은 지금 규칙 그대로(목표 지점이 그 맵에 있는 퀘스트). 다른 맵 목표는 지금처럼 빼고 센다.
- **스폰**: PMC 스폰을 쇼어라인처럼 20m 안끼리 묶는다(`spawnClusterMeters`). 묶은 수를 원장에 적고, 한 무리 지름이 30m를 넘으면 판정을 적는다.
- **탈출구 표**: PMC 탈출구 11개(전제 목록)에 조건을 붙인다.
  - 조건 문구는 EFT Library의 사실을 직접 다시 쓴다(복사 금지).
  - 확인 못 한 조건은 `"조건 확인 필요"`로 둔다.
  - 스폰 쪽에 따라 못 쓰는 탈출구가 있으면 `exitSides`(스폰 무리 id → 쓸 수 있는 탈출구) 표로 넣고, 루트의 탈출구 후보를 그 표로 거른다. 탈출구가 스폰 쪽과 무관하면 표를 만들지 않는다.
  - 트랜짓 4개(리저브, 팩토리, 인터체인지, 쇼어라인)의 조건도 같은 방식으로 넣는다.
- **지명**: registry의 커스텀 라벨 24개에 한국어 통칭을 붙여 `customs.ts`의 `labels`로 넣는다(예: Dorms 기숙사, Big Red 빅레드, New Gas 신주유소, Old Gas 구주유소, Fortress 요새, Crackhouse 크랙하우스). 확신 없는 이름은 영어로 둔다.
- **층 표시**: 미션 지점의 층은 지금처럼 높이와 tarkov.dev 층 범위로 정한다(registry 커스텀 `layers`). 지상이 아닌 지점은 지상 칸으로 옮겨 계산하고, 정류장 행에 층 이름과 "건물 층은 대략" 표시를 붙인다.
- **가이드**: `npm run build:guides -- --map customs`. 직접 찍은 사진 폴더는 `public/guides/customs/`.
- [ ] **Step 1: 테스트.**
  - 탈출구 표에 있는 이름이 데이터의 PMC 탈출구 이름과 모두 맞는다(오타 방지).
  - `exitSides`가 있으면, 각 스폰 무리에서 쓸 수 있는 탈출구가 하나 이상이다.
  - 지상이 아닌 미션 정류장에 층 이름과 "건물 층은 대략"이 붙는다(순수 도우미).
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 확인. 데이터를 다시 만든다.
- [ ] **Step 5: 확인 화면.** Orca 브라우저에서 커스텀으로 바꾸고 퀘스트 5개 정도를 골라 루트를 만든 캡처(가로·세로)를 남긴다.
- [ ] **Step 6 — 중간 확인(멈춤):** 커밋하고 코멘트를 `"사용자 확인 필요: 커스텀 탈출구 조건·스폰·지명 (dev: <URL>)" --unread`로 바꾸고 기다린다. 원장에는 사용자가 확인할 표(탈출구별 조건, "조건 확인 필요" 목록, 스폰 무리 수, 영어로 남긴 지명)를 정리해 둔다.

### 작업 4: 맵 전환과 맵별 저장

- **저장 키**: 퀘스트 선택, 스폰, 루트, 진행 기록, 완료 미션 기억을 맵별로 저장한다. 키는 `tarkov-route.v1.<mapId>.<항목>`이다. 지금 쇼어라인 키(`tarkov-route.v1.<항목>`)는 처음 읽을 때 `tarkov-route.v1.shoreline.<항목>`으로 옮긴다.
- **맵 바꾸기**: 맵을 바꾸면 그 맵의 저장 상태로 다시 그린다. 레이드 중이었다면 바꾸기 전에 "레이드 중인 루트가 있습니다" 확인을 받는다.
- [ ] 테스트(`tests/app/state.test.ts`): 맵별 키 분리, 옛 키 옮기기(한 번만, 옮긴 뒤 옛 키 삭제), 쇼어라인 상태가 커스텀에서 보이지 않음.
- [ ] Orca 브라우저: 쇼어라인 → 커스텀 → 쇼어라인으로 바꿨을 때 각각의 선택·루트가 유지되는지 캡처. 커밋.

### 작업 5: 검증, 검토, 보고

- [ ] `npm run build:data`(두 맵 모두). 쇼어라인 생성물 해시가 작업 1 기준과 같은지 다시 확인한다.
- [ ] 실데이터 루트 검사: 커스텀 퀘스트 전체 × 스폰 무리 전체로 루트를 만들고, 막힌 칸을 지나는 경로 점 0, 최대 계산 시간(목표 25개 1500ms 이내)을 원장에 적는다.
- [ ] Orca 브라우저 가로·세로 캡처: 퀘스트 선택, 스폰 클릭, 루트, 미션 카드, 준비물, 탈출구.
- [ ] 검토 워커(보고만 함)를 띄우고 Critical·Important를 고친다.
- [ ] 결과 문서 `docs/superpowers/specs/2026-11-13-customs-map-results.md`. 코멘트 `"커스텀 완료: … 사용자 검증 대기" --unread`.

---

## 다음 계획(6-B, 이번 범위 밖)

커스텀 건물 층: 기숙사(2층·3층 건물), 빅레드, 신주유소, 스트리머 하우스, 지하. 리조트에서 만든 층 격자·계단 링크·벽 자동 적용·출입구 편집을 맵 설정 기반으로 일반화해서 붙인다. 이번 결과를 보고 따로 계획서를 쓴다.
