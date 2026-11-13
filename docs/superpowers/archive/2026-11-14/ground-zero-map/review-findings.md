# 검토 결과 — 그라운드 제로 루트 맵 (2026-11-14)

범위: `git diff main...HEAD` (merge-base 7b2833a, e0e2bac, 23c8a65). 기준: 계획서 `docs/superpowers/plans/2026-11-13-map-batch.md` 작업 1·2·Global Constraints·Review Focus 1~5, 설계 6.1~6.3·9장 6단계, 원장 `Ruling:` 줄과 사용자 판정(2026-11-14). 코드는 고치지 않았다.

## 검사 명령

- `npx tsc -b` 통과, `npx vitest run` 37파일 527개 통과(그라운드 제로 실데이터 묶음 6개 실행됨, 건너뜀 없음. 쇼어라인 `cost-grid.bin` 바이트 기준·`quests.json` 기준 통과), `npm run lint` 통과.
- `npm run build`: 첫 실행은 `vite:prepare-out-dir` ENOTEMPTY(`dist/data` 삭제 실패)로 실패했다. 같은 시각(04:48)에 구현 에이전트가 같은 워크트리에서 검사를 돌린 흔적(`verify.out`)이 있어 동시 실행으로 생긴 Windows 파일 잠금으로 본다. `vite build --outDir <스크래치패드>`로 다시 빌드하니 성공했다. 코드 문제는 아니다.

## Critical

없음.

## Important

### I-1. Floor-1 선 1.5가 Nakatani 한 곳이 아니라 맵 전체의 실내 벽면을 통째로 연다. 실제 지점 쌍 4.3%의 경로가 5% 넘게 짧아지고, 가장 큰 차이는 41%다
- 파일: `src/maps/ground-zero.ts:30` (`{ ids: ['Floor-1'], cost: 20, strokeWidth: 1.5 }`)
- 근거(스크래치 측정, 같은 칠하기 순서에서 Floor-1 선만 뺀 격자와 비교):
  - 선이 없을 때 Floor-1 11,017칸 중 큰 덩어리 밖은 251칸으로, 원장의 Nakatani 1층 251칸과 정확히 같다. 다른 실내는 이미 바깥과 이어져 있었다(실내와 바깥이 맞닿은 칸 경계 416).
  - 선 1.5를 주면 맞닿은 경계가 416에서 739로 늘어난다(+78%). 문 한 칸이 생기는 게 아니라 벽 한 면이 통째로 열린다. 예: 칸 (246,61), 게임 (3,−63), TerraGroup 남쪽에서 1칸 벽 줄 29칸 이상이 모두 통과 칸이 된다. 칸 (61,254), 게임 (188,130), Fusion 동쪽 끝 Tartowers Sales Office 옆도 같다.
  - 데이터 지점 81개(스폰·목표·탈출구)의 모든 쌍 3,240개를 A*로 비교했다. 139쌍(4.3%)이 5% 넘게 싸지고, 크게 줄어드는 쌍은 스폰 3 → Scav Checkpoint (Co-op) 41.3%, New Paths 목표 → Tartowers Sales Office 37.9%, 스폰 11 → Tartowers Sales Office 33.5%, 스폰 12 → Rough Tarkov 목표 26.8%다. 이 경로들은 선 때문에 열린 벽 칸을 지난다.
- 실패 시나리오: 스폰 3에서 출발하면 TerraGroup 남쪽 벽을 뚫고 실내를 가로지르는 길이 나온다. 그 벽에 문이 없으면 게임에서 걸을 수 없는 루트이고 거리도 실제보다 짧다.
- 판단: 원장 Ruling은 "틀렸다면 벽을 뚫고 드나드는 짧은 길이 생김"이라고 이 위험을 적었고, 사용자는 칠하기를 "벽 1 m를 넘어 드나듦"으로 승인했다. 그래서 Critical로 두지 않는다. 다만 승인할 때 사용자는 크기(쌍 4.3%, 최대 41%, Nakatani 외 실내 전부에 적용)를 보지 못했다. 사용자에게 이 수치를 보여 주고 다시 확인받기를 권한다. 대안: (a) 선을 빼고 Nakatani만 따로 연결한다. Floor-1의 path 9개에는 id가 없어서 규칙 하나로는 못 고르므로, 공용 코드에 작은 칠하기 사각형을 넣는 기능 같은 수정이 필요하다. (b) 지금대로 두고 결과 문서에 수치를 남긴다.

### I-2. 계획서 Review Focus 3("경계 밖을 지나지 않는다. 시험으로 막는다")을 시험이 실제로 막지 못한다
- 파일: `tests/maps/ground-zero.test.ts:88-100` ("지도 경계 안에서 가장 큰 연결 지역이 통과 칸의 90% 이상")
- 동작 자체는 맞다(스크래치 측정): 통과 칸 80,947, 큰 덩어리 69,373, 경계 안 통과 칸 69,373. 경계 밖에 있는 큰 덩어리 칸은 0이다. 매트릭스 보정(`scripts/build-distance-matrix.ts:52` `inLargest`)도 큰 덩어리로만 옮기므로, 지금 데이터로는 경계 밖 루트가 생기지 않는다. 경계 밖 PMC 탈출구 두 개(Exit_E10_coop sx 362.7 > 348, UN Roadblock sx 776.9)는 빠져 있다.
- 시험의 빈틈: 이 시험은 경계 안 칸 중 큰 덩어리 비율만 잰다. Border·Fence에 틈이 생겨 경계 밖 도로(Tarmac, 최대 2,003칸 조각)가 큰 덩어리에 붙으면, 큰 덩어리가 경계 밖으로 넓어져도 비율은 100% 그대로라 시험이 통과한다. 원본 SVG를 다시 받거나 칠하기 순서를 바꿀 때(설정 해시가 바뀌어 해시만 고치는 경우) 회귀를 못 잡는다.
- 실패 시나리오: 새 GroundZero.svg에서 Border 선에 틈이 생긴다 → 경계 밖 도로가 큰 덩어리에 붙는다 → 루트가 경계 밖 도로로 돈다 → 모든 시험이 통과한다.
- 고침(한 줄): 같은 반복문에서 `!inside.costs[i] && grid.costs[i] && comp.labels[i] === comp.largest`인 칸 수가 0인지도 확인한다.

## Minor

### M-1. New Paths를 고르면 "퀘스트가 지정한 탈출구를 지도에서 찾지 못해…" 경고 띠가 늘 뜬다
- 파일: 데이터(`public/data/ground-zero/quests.json`의 New Paths 탈출 목표 `exitKey: 'SAN_TRANSIT_1'`), 동작 `src/engine/questRoute.ts:70-74`, 표시 `src/app/MapView.tsx:555-556`.
- 실패 시나리오: New Paths의 탈출 목표는 스오타로 넘어가는 맵 이동인데, `exitKey`가 탈출구 이름이 아니라서 `named`가 비고 `exitRestrictionMissing=true`가 된다. 지도 위에 맵 이동 마커(원본 트랜짓 id `"1"`)가 있는데도 경고 띠가 뜨고, 루트 끝은 일반 탈출구가 된다. route-check는 "탈출구 없음 0"으로 통과하므로 원장·결과에 이 동작이 적혀 있지 않다.
- 판단: 공용 엔진 동작이고 커스텀에도 비슷한 선례(Belka and Strelka `customs_sniper_exit`)가 있어서 이 브랜치에서 고칠 일은 아니다. 결과 문서의 알려진 한계에 한 줄 적기를 권한다.

### M-2. 원장의 Garage 범위 걱정은 근거가 약하다. "지하" 표기 5무리는 SVG 지하 레이어 위에 있다
- 파일: `.superpowers/sdd/2026-11-13-ground-zero-map/progress.md` "조건 확인 필요" 4번째 항목.
- 근거: 지하로 판정된 PMC 스폰 25개(5무리)는 높이가 모두 14.0~14.7이다. 지상 스폰 75개는 16.2~23.9로 높이대가 다르다. 25개 모두 GroundZero.svg의 Underground_Level(Ground-U·Floor-U·Tarmac-U) 도형 위에 있고, 지상 스폰 중 그 도형 위에 있는 것은 0개다. "큰길에 있는 스폰이 지하로 잘못 잡힘"의 근거는 찾지 못했다. 결과 문서에서 이 항목을 "SVG 지하 레이어와 일치"로 정리해도 된다(오판 아님).

### M-3. 빌드 검사를 같은 워크트리에서 동시에 돌리면 `dist` 정리에서 실패한다
- 근거는 위 검사 명령 단락. 코드 문제는 아니다. 검토 워커와 구현 에이전트가 같은 워크트리에서 `npm run build`를 동시에 돌리지 않으면 된다.

## 항목별 확인(문제 없음)

- **중점 1(칠하기 순서, 가둠)**: Buildings 0이 미션·스폰을 가두지 않는다. 시험(30 m 안 큰 덩어리)이 통과하고, 원장에 옮긴 지점 11, 10 m 넘게 0, 보정 불가 0. Fountain 359칸은 Floor-1이 덮지 않는다(통과 0). Buildings 61,906칸 중 Floor-1이 연 칸은 12,552칸이다. 엔진은 대각선 모서리 뚫기를 막는다(`src/engine/dijkstra.ts:64-66`). 벽을 뚫는 문제는 I-1.
- **중점 2(경계)**: 동작은 맞고, 시험의 빈틈은 I-2.
- **중점 3(조건부 탈출구)**: `questRoute.ts:74`가 퀘스트가 지정하지 않으면 `conditional` 탈출구를 뺀다. 데이터의 탈출구 6개 중 조건 없음은 Nakatani_stairs_free_exit·Unity_free_exit 둘이고, 원본에 스위치·통행료가 없다. 조건 표 키 4개, 조건 없음 2개, 제외 2개가 원본 PMC·공용 탈출구 8개와 정확히 맞는다(`curatedTableMismatches` 빈 배열). 트랜짓 표 키 `streets-of-tarkov`도 맞는다. Pinewood Basement(Exit_E10_coop)·UN Roadblock 제외는 사용자 확인과 맞고, 근거도 더 있다. 21레벨 이상 판(ground-zero-21) 원본에는 이 둘이 없고 나머지 6개는 이름이 같다. V-Ex 20,000루블은 Global Constraints와 맞는다. 불타는 바퀴·정보의 출처가 Sandbox_VExit를 지정하면 조건부여도 끝 탈출구로 허용되는데, 이는 커스텀과 같은 공용 규칙이다.
- **중점 4(공용 코드)**: `spawnFloorNote`는 `floor === '지하'`일 때만 문자열을 돌려준다. 다른 맵 생성물의 스폰 층은 커스텀 `지상`뿐, 쇼어라인 `지상`·`2층`이라 다른 맵에는 표기가 붙지 않는다(회귀 없음). XSS: `spawnTip`은 `tip()`(textContent)과 `sub.textContent`만 쓰고 innerHTML이 없다. `add()`는 원래 `string[] | HTMLElement`를 받았으므로 시그니처 변경이 없다. CSS `.leaflet-tooltip.tip .tip-sub`는 툴팁 안 자식에만 걸린다. 그라운드 제로 2층 스폰(13, 20)에 표기가 없는 것은 사용자 판정("지하로 잡힌 스폰")과 맞다.
- **중점 5(기준 시험)**: 그라운드 제로 설정 해시(`166722687a5ba0b5`) 통과. 쇼어라인 설정·생성물 기준 시험 통과. `route-maps.ts`는 import 한 줄과 항목 한 줄만 바뀌었다.

## Declined to judge

- TerraGroup 남쪽 벽, Fusion 동쪽 끝 등 선 때문에 열린 벽면에 실제 게임에서 문·유리문이 있는지. 게임 클라이언트 자료를 쓰지 않는다는 제약 때문에 확인하지 않았다. I-1의 심각도는 이 답에 달려 있다.
- 탈출구·트랜짓 조건 문구가 EFT Library 사실과 맞는지는 원문과 대조하지 않았다(원장의 eftlib-gz.json을 믿음).
- ground-zero-21 전용 퀘스트 4개를 빼는 판정이 옳은지는 사용자 확인 항목이므로 판단하지 않았다(사용자가 "나머지 승인").
- 미추적 파일 `docs/superpowers/specs/2026-11-13-ground-zero-map-results.md`는 커밋 범위 밖이라 보지 않았다.

## 판정

**With fixes** — I-2는 시험 한 줄만 더하면 된다. I-1은 코드 결함이라기보다 사용자에게 수치를 보이고 다시 확인받을 일이다(그대로 두면 결과 문서에 수치를 남긴다). Critical은 없다.
