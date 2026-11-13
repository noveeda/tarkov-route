팩토리 맵 루트 브랜치 검토(보고만 함, 코드를 고치지 않는다).

범위: 기준 main, `git diff main...HEAD` (브랜치 noveeda/factory-map, 커밋 7aba8d5, 9e859c5). 이 워크트리에서 읽는다.
계획서: docs/superpowers/plans/2026-11-13-map-batch.md (맵 id factory, 포트 5179). 설계: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (6.1~6.3, 9장 6단계).
원장(판정 기록): .superpowers/sdd/2026-11-13-factory-map/progress.md — `Ruling:` 줄과 "사용자 판정(2026-11-14)"을 먼저 읽고 그 결정을 따져 본다.
선례: 커스텀 src/maps/customs.ts, tests/maps/customs.test.ts.

계획서 Review Focus를 하나씩 확인한다:
1. 칠하기 순서 오판(Factory.svg Ground_Floor 레이어: Floor, Ledge, Stairs, Obstacles, Building, Wall). 마지막 규칙 { ids: [], rects } 창문이 Wall 뒤에 있어 벽을 실제로 여는지.
2. 실내 맵 연결 지역: 마당은 Tagilla 사무실 1층 창문(원본 SVG x≈23, y≈61.3)으로만 이어져야 한다(사용자 판정). 계단통은 막혀야 한다.
3. 지뢰밭·경계 밖(팩토리는 없음).
4. 조건부 탈출구를 루트 끝으로 고르지 않는지(Gate 0 조건 없음, Gate 2 뺌 — 사용자 판정).
5. 다른 맵 회귀: 공용 코드 수정(src/maps/route-maps.ts LayerRule.rects·RouteMap.cellSize, scripts/build-cost-grid.ts)이 쇼어라인·커스텀 생성물을 바꾸지 않는지. cellSize 0.25가 엔진·화면(격자 좌표, 스냅, 거리 행렬, 화면 그리기)의 1 m 가정과 부딪히는 곳이 있는지.

실데이터는 data/raw, public/data에 있다(git 무시). 시험: npx vitest run. 
보고 형식: Critical / Important / Minor로 나눠 파일:줄, 무엇이 틀렸는지, 사용자가 겪는 결과. 판단을 보류한 항목은 "Declined to judge"로 따로.
