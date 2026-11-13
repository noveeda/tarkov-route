# SDD ledger — plan: docs/superpowers/plans/2026-11-13-map-batch.md

맵: ground-zero(그라운드 제로), 워크트리 ground-zero-map, dev 포트 5180. 작업 1·2를 이 맵으로 한다.
Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (6.1~6.3, 9장 6단계)
Setup: data/raw, public/data는 main 체크아웃에서 복사, npm ci.
Pre-flight: 작업 1(설정·데이터) → 작업 2(검증·검토). 작업 2는 작업 1 생성물을 그대로 씀. 충돌 없음.

## Task 1
Task 1: 조사: GroundZero.svg viewBox 348.93×488.45, registry 평면(bounds) 348×488(가로 0.3%·세로 0.1% 차). 지상 레이어(Ground_Level): Ground(class cement, the_ground 도형 = 플레이 구역), Tarmac, Green(class land, 화단·잔디·공원), Fountain(water), Buildings(building), Roofs(building, 반투명 지붕·차양), Fence(선), Border(<use href=#the_ground>, 선), Sniper(danger). 1층 실내 Floor-1은 First_Floor(data-keep-with-group=Ground_Level). 위층·지하: Underground_Level(Ground-U·Floor-U·Tarmac-U), Second_Floor, Third_Floor. 숲·지뢰밭 레이어 없음(도시 맵).
Task 1: 데이터: PMC 스폰 100개. PMC·공용 탈출구 8개(Nakatani_stairs_free_exit, Scav_coop_exit, groundzero_secret_adaptation, Exit_E10_coop, Sniper_exit, UN Roadblock, Unity_free_exit, Sandbox_VExit) + 스캐브 East Gate. 트랜짓 1개(스오타). 스위치 붙은 탈출구 없음(exitIgnoredSwitches 불필요).
Task 1: Ruling: 칠하기 순서 = Ground·Tarmac 10 → Green 15 → Fountain·Buildings 0 → Floor-1 20(선 1.5) → Fence·Border 0(선 1.5). Roofs·Sniper는 칠하지 않음. Buildings를 20으로 하면 들어갈 수 없는 고층 빌딩 덩어리를 루트가 가로지르므로 막고, 들어갈 수 있는 1층 실내(Floor-1)만 20 — 틀렸다면 Buildings를 20으로 바꾸면 됨(건물 통과 허용).
Task 1: Ruling: Floor-1에 선 두께 1.5를 줬다. 실내 둘레에 Buildings가 1칸(1 m) 고리로 남아 Nakatani 1층(251칸)이 떨어져 있었고 Nakatani Basement Stairs 탈출구(1층 복도 위)가 "보정 불가"였다. 선으로 실내를 0.75 m 넓혀 벽 고리를 넘게 함 — 실내가 바깥과 맞닿은 곳은 어디로든 드나들 수 있게 됨(문 위치는 모름) — 틀렸다면 벽을 뚫고 드나드는 짧은 길이 생김.
Task 1: Ruling: 연결 지역 시험은 지도 경계 안(Ground 도형) 통과 칸으로 잰다. 경계 밖 도로(Tarmac)가 따로 떨어진 덩어리로 남아 전체로 재면 85.7%(계획 90% 미달), 경계 안에서는 100%(69,373칸 모두 한 덩어리). 경계 밖 도로에는 스폰·미션·탈출구가 없다 — 틀렸다면 경계 밖에 있는 무엇이 루트에서 빠짐.
Task 1: Ruling: 스폰 묶음 반경 10 m(계획 15~20 m 밖). 8~12 m는 20무리 모두 5개(지름 최대 11.9 m), 15 m면 두 무리가 합쳐져 10개(지름 22.5 m), 20 m면 15개 무리 2개(지름 50.6 m) — 틀렸다면 스폰 하나가 둘로 보이거나 둘이 하나로 보임.
Task 1: Ruling: 루트 대상은 tarkov.dev 맵 id ground-zero의 퀘스트만(30개). ground-zero-21(21레벨 이상 판) 전용 목표만 있는 퀘스트 4개(Broadcast - Part 5, Hell on Earth - Part 2, The Punisher - Part 6, Night Sweep)는 빠진다. 엔진이 맵 id 하나만 받으므로 — 틀렸다면 21+ 목표를 합치는 공용 코드 수정 필요(사용자 확인 항목).
Task 1: Ruling: 층 판정은 커스텀과 같은 방식(registry layers 높이·사각형, 위층부터 3층→2층→Garage=지하)이되, 사각형이 없는 범위(2층 28~32.3, 3층 32.3 이상)는 맵 전체로 본다(tarkov.dev와 같음). 커스텀 함수는 사각형 없는 범위를 무시하지만 커스텀은 고치지 않음.
Task 1: 결과: 격자 348×488, 비용 0 88877 · 10 58671 · 15 9460 · 20 12816. 덩어리 36개, 경계 안 가장 큰 덩어리 100%, 전체 기준 85.7%(나머지는 경계 밖 도로 조각, 최대 2003칸). 퀘스트 30, 목표 49(route 20, offRaid 6, onTheWay 23), 지점 81(스폰 20, 목표 55, 탈출구 6), 맵 이동 1. 행렬: 옮긴 지점 11, 10 m 넘게 0, 보정 불가 0. 가이드 11퀘스트 위키 찾음, 미션 20(정확 3, 대체 17).
Task 1: 층 분포: 스폰 지상 13·지하 5·2층 2(무리 기준 지점 수), 목표 지상 45·2층 5·3층 2·지하 3, 탈출구 모두 지상.
Task 1: 시험 경로(A*, 칸≈m): 스폰5(TerraGroup 앞) → Skyside 168 · Tarbank 155 · Capital Insight 301 · GAGRIN Hotel 250 / 스폰10(Fusion 서쪽) → 130 · 165 · 284 · 233 / 스폰17(Capital Insight) → 308 · 140 · 22 · 76. 스폰 1(Elemental Global 앞)·20(Capital Insight 2층)은 무리 중심이 막힌 칸이라 원시 A*로는 출발 못 함(앱은 행렬에서 가까운 칸으로 옮김, 시험의 30 m 검사 통과).
Task 1: 화면(5180, Orca 브라우저): 퀘스트 5개(First in Line, 사격 연습, Saving the Mole, 이거 혹시 패러디인가?, 미심쩍은 하청업체), Fusion 서쪽 스폰 → 정류장 12 · 총 1094 m · 탈출 Nakatani Basement Stairs · 계산 32 ms. 2층·3층 정류장에 "건물 층은 대략". 세로 1080×1920 정상.
Task 1: 캡처: data/raw/captures/ground-zero-grid-overlay.png, ground-zero-grid-paths.png, ground-zero-route-landscape.png(1400×788), ground-zero-route-portrait.png(1080×1920).
Task 1: 검사: npx tsc -b 통과, npx vitest run 37파일 526개 통과(쇼어라인 기준 시험 포함), npm run lint 통과, npm run build 성공. 공용 코드 수정 없음(route-maps.ts에 import·항목 두 줄만).

### 사용자 확인 표(작업 1)
칠하기: 바탕 Ground(시멘트)·Tarmac(도로) 10, Green(화단·잔디·공원) 15, Fountain(분수) 0, Buildings(들어갈 수 없는 건물 덩어리) 0, Floor-1(1층 실내) 20(벽 1 m를 넘어 드나듦), 담장·지도 경계 0. 지붕·차양(Roofs)과 저격 위험 구역은 칠하지 않음.
물 틈·막힘 의심: 물은 분수뿐. 경계 안 막힌 덩어리 없음. 들어갈 수 없는 건물 덩어리(Empire, Fusion 서쪽, Elemental Global 등)를 루트가 돌아감.
탈출구(출처 EFT Library 2026-11-13, 위치 tarkov.dev):
| 탈출구 | 원본 name | 표시 | 조건 |
|---|---|---|---|
| Emercom Checkpoint | Unity_free_exit | 조건 없음 | |
| Nakatani Basement Stairs | Nakatani_stairs_free_exit | 조건 없음 | Nakatani 건물 지하(루트는 1층 복도 위치) |
| Scav Checkpoint (Co-op) | Scav_coop_exit | 조건부 | 협동 탈출 (스캐브 + PMC) |
| Mira Ave (Flare) | Sniper_exit | 조건부 | 초록 신호탄 (RSP-30 또는 26x75mm) · 그룹은 한 명만 |
| Police Cordon V-Ex | Sandbox_VExit | 조건부 | 1인당 20,000루블 (최대 4명, 카르마 변동) · 1회용 |
| Tartowers Sales Office | groundzero_secret_adaptation | 조건부 | Adaptation 암호 쪽지 필요 |
| Pinewood Basement (Co-Op) | Exit_E10_coop | 뺌 | EFT Library 목록에 없음, 위치 지도 밖 |
| UN Roadblock | UN Roadblock | 뺌 | EFT Library 목록에 없음, 위치 지도 밖(x -528) |
맵 이동: 스오타(Mira Ave 탈출구 옆), 레이드 시작 1분 후.
"조건 확인 필요" 목록:
- Police Cordon V-Ex 요금: EFT Library 5,000루블, 원본 transferItem 20,000루블 → 계획 Global Constraints대로 20,000루블.
- ground-zero-21(21+ 판) 전용 퀘스트 4개는 루트에 없음(위 판정).
- 스폰별 탈출구 제한: EFT Library에 표시 없음 → 모든 스폰에서 모든 탈출구.
- Garage(지하) 범위(x 43~117, z -100~190, 높이 21 이하)가 가운데 큰길과 겹쳐, 높이 14 근처 스폰 무리 하나가 "지하"로 표시됨(tarkov.dev 범위 그대로).
스폰: PMC 스폰 100개 → 20무리(각 5개, 10 m 묶음, 지름 최대 12 m).
지명: tarkov.dev 영어 그대로 13개(TerraGroup, Skyside, Fusion, Empire, Capital Insight, Nakatani, Elemental Global, Oasis, ASAP Winery, Tarbank, GAGRIN Hotel, M Showroom, Science Office).

## Task 2
Task 2: 사용자 판정(2026-11-14): Pinewood Basement·UN Roadblock은 그라운드 제로 PMC 탈출구가 아니다(애초에 없음) → 지금처럼 뺀다. 결과 문서에 "없는 탈출구(사용자 확인)"로 적는다. 지하로 잡힌 스폰은 지도에서 스폰 이름 밑에 "지하"를 작게 표기. 나머지(칠하기, 탈출구 조건, 스폰) 승인.
Task 2: Ruling: 스폰 이름은 지도에 글자로 늘 떠 있지 않고 스폰 마커 툴팁에 나온다 → 툴팁 이름 밑에 작은 줄(10px, .tip-sub) "지하"를 붙인다(고르기 전 스폰 마커, 고른 뒤 S 마커 둘 다). 판정 함수 spawnFloorNote(view.ts, floor==='지하'만). 공용 코드 수정: src/app/view.ts, src/app/MapView.tsx, src/app/app.css — 지하 스폰이 있는 다른 맵에도 같은 표기가 붙는다(지금 생성물 중 지하 스폰은 그라운드 제로뿐) — 틀렸다면 다른 맵에서 원치 않는 "지하" 표기, 함수 조건을 맵별로 좁히면 됨.
Task 2: 실데이터 루트 검사(route-check.ts ground-zero, 결과 route-check.out): 퀘스트 30 × 스폰 20 = 600회 + 목표 20 묶음 1개 × 20 = 20회, 합 620회. 경로 점 156,353개 중 막힌 칸 0, 탈출구 없음 0, 못 가는 목표 0. 최대 계산 시간: 하나씩 5.7 ms(New Paths, 스폰 7), 목표 20개 전체 묶음 11.9 ms(기준 1500 ms 이내). route 목표가 모두 20개라 25개 묶음은 만들 수 없음(전체가 한 묶음).
Task 2: 캡처(5180, Orca 브라우저, data/raw/captures/): 가로 1400×788 — gz-t2-l1-route(퀘스트 5개, 정류장 12 · 1094 m · 탈출 Nakatani Basement Stairs), gz-t2-l2-mission-card(05 Saving the Mole 위키 그림 카드, 2층·건물 층은 대략), gz-t2-l3-exits(모든 탈출구 6개 + 맵 이동), gz-t2-l4-quests(퀘스트 탭), gz-t2-l5-spawn-underground(스폰 10 툴팁 밑 작은 "지하"), gz-t2-l6-route-underground-spawn(지하 스폰 10 출발 루트). 세로 1080×1920 — gz-t2-p1-route(정류장 12 · 1101 m), gz-t2-p2-prep(준비물 탭, 계산 25 ms), gz-t2-p3-quests. 지하 표기 스폰 5개(4·8·9·10·14) = 데이터 지하 5.
Task 2: 검토 워커 시작(Opus 5.5, 보고만, dispatch ctx_4187eb28a80e, 범위 main...23c8a65, 안내 review-spec.md).
Final review: 검토 워커(Orca, claude-opus-5-5, 보고만) main...23c8a65 — Critical 0, Important 2, Minor 3, 판정 With fixes (review-findings.md).
Final: fixed I-2 경계 밖 회귀를 시험이 못 잡음 — '가장 큰 연결 지역은 지도 경계(Ground 도형) 밖으로 나가지 않는다' RED(경계·담장 뺀 격자에서 10,915칸)→GREEN, suite 528/528.
Final: Ruling: I-1 Floor-1 선 1.5가 실내 벽면 전체를 엶(지점 쌍 4.3%가 5% 넘게 짧아짐, 최대 41%) — 사용자가 "벽 1 m를 넘어 드나듦"을 승인했고 고치려면 공용 칠하기 코드 기능이 필요하므로 그대로 두고 결과 문서에 수치와 사용자 재확인 권장을 남김 — 틀렸다면 일부 루트가 벽을 뚫고 실제보다 짧음.
Final: minor (deferred): New Paths 경고 띠(SAN_TRANSIT_1 맵 이동이 탈출구 이름과 안 맞음, 공용 엔진) — 결과 문서에 적음.
Final: minor (deferred): 지하 스폰 판정은 SVG 지하 레이어와 일치 — 원장의 Garage 걱정 철회, 결과 문서 고침.
Final: minor (deferred): 같은 워크트리 동시 빌드 시 dist 정리 실패 — 코드 문제 아님.
Task 2: complete (commits e0e2bac..1de1343, tests: npx tsc -b && npx vitest run && npm run lint && npm run build → 37 files, 528 passed, lint 0, build ok)
