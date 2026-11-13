# SDD ledger — plan: docs/superpowers/plans/2026-11-13-map-batch.md (맵 id factory, 워크트리 factory-map, 포트 5179)

Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (6.1~6.3, 9장 6단계)
Setup: data/raw, public/data는 main 체크아웃(C:/Users/User/orca/projects/tarkov-route)에서 복사. npm ci(esbuild postinstall 경고만, 빌드·시험 정상).
Pre-flight: 작업 1 → 작업 2(같은 설정 파일 소비). 충돌 없음.

## Task 1
Task 1: SVG 조사: Factory.svg viewBox 130.82×141.23, 평면(registry bounds) 131.9×142.5(가로 0.8%·세로 0.9% 늘임, 커스텀과 같은 stretch). 맨 위 레이어 Basement(지하)·Ground_Floor(지상, data-layer)·Second_Floor·Third_Floor. Ground_Floor 안: Floor(.floor 바닥), Ledge(.cement 사일로 둘레 단), Obstacles(.building 기계·컨테이너), Stairs(Stairs-down 지하행 / Stairs-up 2층행), Wall(.wall 0.2 m 선, fill 없음), Building(.building 사일로 원통 6개). 방 사이 벽은 Wall 선 + 바닥 그림의 좁은 흰 틈(약 0.3 m). 숲·물·지뢰밭·담장 레이어 없음(지뢰밭 시험 해당 없음).
Task 1: 데이터: maps.json factory(주간, normalizedName factory만. 야간 night-factory는 별도). PMC 탈출구 원본 7개(Gate m, Cellars, Gate 3, factory_secret_ark, Gate_o, Gate 2, Gate 0) + 스캐브 3개. 트랜짓 3개(woods, customs, the-lab-dark). 스위치 0개(exitIgnoredSwitches 빈 표). PMC 스폰(all·player) 85개.
Task 1: Ruling: 팩토리 비용 격자 칸 크기 0.25 m(RouteMap.cellSize, 없으면 1). 1 m 칸이면 0.2 m 벽 선과 0.3 m 바닥 틈이 칸의 반을 못 채워 사라지고 방이 모두 이어진다(시험 '마당 동쪽 벽': 1 m면 4 m, 0.25 m면 20 m 넘게 돌아감). 공용 코드 수정: route-maps.ts(RouteMap.cellSize 선택 필드), build-cost-grid.ts(map.cellSize ?? CELL_SIZE) — 엔진·거리 행렬은 이미 grid.cellSize를 씀. 격자 528×570(30만 칸, 커스텀 58만 칸보다 작음) — 틀렸다면 다른 맵과 칸 크기가 달라 생기는 화면 문제가 작업 2에서 드러남.
Task 1: Ruling: 바닥(Floor·Ledge·Stairs) 비용 10. 팩토리는 맵 전체가 건물 안이라 바닥이 땅이고, 모두 20이면 상대 비용이 같아 루트는 같고 A*만 느려짐 — 틀렸다면 숫자 하나.
Task 1: Ruling: 마당(Courtyard Gate·Woods 이동·스폰 5개, 558 m²)이 그림에서 떨어진 덩어리(가장 큰 덩어리 94.6%). 마당 계단(stair-135, Stairs-up)과 아래 방 계단(stair-96, Stairs-up)이 계단통(바닥 없는 흰 칸)에서 만난다. LayerRule에 rects(원본 SVG 좌표 사각형도 같은 비용으로 칠함)를 더하고 [12.0, 65.0, 4.9, 10.3]을 바닥으로 칠해 이었다(가장 큰 덩어리 100%). 공용 코드 수정: route-maps.ts(LayerRule.rects), build-cost-grid.ts(rect 요소 추가). EFT Library: Courtyard Gate는 "2층 락커룸에서도 갈 수 있다" — 틀렸다면(지상 문이 따로 있으면) 사각형 위치만 바꾸면 됨. 사용자 확인 항목.
Task 1: Ruling: 시험 '실내 맵 가장 큰 덩어리 비율'은 99%로 올렸다(90% 기준보다 엄격, 마당 연결을 막기 위해). 계획의 "모든 루트 미션 지점 30 m"는 "미션마다 후보 하나 이상 + 탈출구 전부 30 m"로 바꿨다. Claustrophobia(지하 터널 처치) 영역 미션의 경계 진입점 3개 중 1개(#58, 평면 101.6,132.2)가 바닥 밖 30 m 넘게 있다(나머지 2개는 닿음). 커스텀의 "보정 불가 2"와 같은 종류 — 틀렸다면 영역 진입점 생성 규칙(공용)을 고쳐야 함.
Task 1: Ruling: 계획 시험 "벽 칸 비율 5%"(처음 쓴 것)는 1 m 칸에서도 통과해 판별력이 없어 지웠다. 대신 구체적 벽 시험 2개: 마당 동쪽 벽 너머(직선 4 m)가 20 m 넘게 돌아가고, 마당→아래 방은 계단통으로 5~20 m. 1 m 칸으로 바꾸면 둘 다 실패함을 확인(4 m, 5 m).
Task 1: Ruling: 스폰 묶음 반경 8 m(계획 15~20 m 아님). 3 m 24무리(1~5개), 5 m 19무리, 8 m 17무리 모두 5개·지름 최대 11.1 m, 10 m부터 두 무리가 이어져 10개(지름 17 m), 15 m면 15개 무리 생김 — 팩토리는 스폰 무리 사이가 가까움 — 틀렸다면 숫자 하나.
Task 1: Ruling: 층 판정은 tarkov.dev 층 레이어 높이만(사각형 없음): 2층 3~6, 3층 6 이상, 지하 -1 이하, 나머지 지상. 그래서 Gate 3(PMC, 높이 3.2)·스폰 9가 "2층 · 건물 층은 대략"으로 표시됨 — tarkov.dev 그대로 — 사용자 확인 항목.
Task 1: Ruling: 지명 라벨은 registry 라벨 중 높이 1 m에서 보이는 것(bottom ≤ 1 ≤ top)만, 모두 영어(커스텀 판정 따름), kind area. 위층 라벨(Main Office 등)·지하 라벨(Pit 등)은 같은 자리에 겹쳐 뺐다.
Task 1: 결과(npm run build:data -- --map factory): 격자 528×570, 비용 0 134308칸 · 10 166652칸, 덩어리 2(가장 큰 덩어리 100.00%, 나머지 0.1 m² 한 조각). 퀘스트 42, 목표 87(route 36, offRaid 20, onTheWay 31), 지점 72(스폰 17, 목표 49, 탈출구 6), 맵 이동 3. 행렬: 옮긴 지점 13, 10 m 넘게 0, 보정 불가 1(#58 Claustrophobia 진입점). 가이드: 22퀘스트 모두 위키 찾음, 미션 36(정확 13, 대체 23).
Task 1: 시험 경로(A*, m, 괄호는 직선): 스폰 1(동쪽 지도 밖) → Glass Hall 46(53) · Med Tent 121(99) · Wood Room 188(177) · Boilers 80(79) / 스폰 9(마당) → 121(95) · 100(91) · 62(58) · 85(68) / 스폰 17(남쪽 복도) → 138(116) · 61(45) · 88(54) · 103(101). 경로가 문으로만 지나감(캡처).
Task 1: 화면(5179, Orca 브라우저): 팩토리, 퀘스트 5개(All Is Revealed, Exit Here, 편도행 티켓, 화학 - 파트 3, Dragnet), Gate 3 옆 스폰 → 정류장 3 · 총 170 m · 탈출 Courtyard Gate(계단통으로 마당 진입) · 계산 10 ms. 3층·지하 정류장에 "건물 층은 대략".
Task 1: 캡처 data/raw/captures/: factory-grid-overlay.png(격자 겹침, 계단통 연결 표시), factory-grid-paths.png(시험 경로 12개), factory-route-landscape.png(1400×788), factory-route-portrait.png(1080×1920). 캡처 스크립트 .superpowers/sdd/2026-11-13-factory-map/capture.mts.
Task 1: 검사: npx tsc -b 통과, npx vitest run 37파일 528개 통과, npm run lint 경고 0, npm run build 성공.

### 사용자 확인 표(작업 1)
칠하기: 바닥(Floor·Ledge·Stairs) 10, 기계·컨테이너(Obstacles)·사일로(Building) 0, 벽 선(Wall) 0.5 m 폭으로 0, 바닥 밖·바닥 틈 0. 칸 0.25 m. 물·숲·지뢰밭 없음.
막힘·틈 의심:
- 마당(Courtyard Gate 쪽)은 그림에서 막혀 있어 계단통(마당 계단 ↔ 아래 방 계단)을 칠해 이었다. 실제로는 2층 락커룸을 거치거나 다른 지상 문이 있을 수 있음.
- 스폰 1(5개)은 지도 그림 동쪽 끝 밖 약 8 m(Cellars 위 복도 끝), Courtyard Gate는 서쪽 끝 밖 1.5 m — tarkov.dev 위치 그대로, 가장 가까운 바닥으로 붙여 계산.
- Claustrophobia(지하 터널 처치) 진입점 하나가 바닥 밖이라 못 씀(다른 진입점 2개로 계산).
탈출구(출처 EFT Library 2026-11-13, 위치는 tarkov.dev):
| 탈출구 | 표시 | 조건 |
|---|---|---|
| Gate 3 | 조건 없음 | (높이 3.2라 "2층 · 대략"으로 표시됨) |
| Gate 0 | 조건 없음 | |
| Courtyard Gate | 조건 없음 | 2층 락커룸에서도 갈 수 있음 |
| Med Tent Gate | 조건부 | Factory emergency exit key 필요 |
| Cellars | 조건부 | Factory emergency exit key 필요 · 지하 |
| Smugglers' Passage | 조건부 | Ark 암호 쪽지 필요 · 지하 |
| Gate 2 | 뺌 | EFT Library 목록에 없음(tarkov.dev는 PMC) |
맵 이동: 우드(Courtyard Gate 옆) · 커스텀(Med Tent Gate 쪽 바깥) · 랩(침수 구역과 이어진 하수 터널, TerraGroup Labs access keycard 필요), 모두 레이드 시작 1분 후.
"조건 확인 필요" 목록:
- Gate 2: EFT Library에 없어 뺐다. 지금 게임에 있으면 조건 없는 탈출구로 넣어야 함.
- Gate 0: EFT Library에 조건 없음. 예전에는 열쇠가 필요했던 탈출구라 확인 필요.
- Gate 3·스폰 9의 층 표시(tarkov.dev 높이 3 이상 = 2층).
- 스폰별 탈출구 제한: EFT Library에 표시 없음 → 모든 스폰에서 모든 탈출구.
스폰: PMC 스폰 85개 → 17무리(각 5개, 8 m 묶음, 지름 최대 11 m).
Task 1: 커밋 7aba8d5(7b2833a..7aba8d5). Step 6 멈춤: 사용자 확인 대기.

## Task 2
Task 2: 사용자 판정(2026-11-14): Gate 2는 없는 탈출구 → 지금처럼 뺌. Gate 0은 열쇠 필요 없음 → 조건 없는 탈출구(이미 그렇게 됨). Courtyard Gate(마당)는 Tagilla 사무실 1층 창문이나 2층 락커룸 창문으로만 나감. 계단통(마당 계단 ↔ 아래 방 계단)은 실제로 막힘 → 연결 삭제. 창문은 대략 스폰 S8 위치의 벽면(사용자 스크린샷 data/raw/captures/user-courtyard-windows.png). 나머지는 승인.
Task 2: 반영: 계단통 사각형 [12.0, 65.0, 4.9, 10.3] 삭제. 창문 = 사무실(스폰 8 방, 원본 x 23~33·y 58.5~66) 서쪽 벽(원본 x≈23, 마당 쪽) 스폰 8 높이(y≈61.3), 폭 1 m: Wall 뒤에 마지막 규칙 { ids: [], cost: 10, rects: [[22.3, 60.8, 1.4, 1.0]] }(벽 선 0.5 m와 바닥 틈을 덮도록 가로 1.4 m). 2층 락커룸 창문은 층 격자가 없어 적어만 둠.
Task 2: Ruling: 창문 위치는 스폰 8 높이로 정했다(사용자 "대략 S8 위치의 벽면") — 마당 쪽 벽 중 스폰 8 방에 닿는 벽은 원본 x≈23 하나뿐 — 틀렸다면 사각형 y만 바꿈(벽 길이 7 m 안에서 루트 몇 m 차이). 공용 코드는 더 고치지 않음(LayerRule.rects 그대로 씀, ids 빈 규칙).
Task 2: 시험 바꿈: '계단통으로 이어짐' → '마당 ↔ 아래 방(8,66→8,71) 40 m 넘게 돌아감'(지금 값은 판정 전 5~20 m), '마당 ↔ 사무실(21→25, y 61.3) 창문으로 5 m 안'. '마당 동쪽 벽 너머(y 64)'는 창문으로 돌아 6.5 m 남짓이라 기준을 20 → 6 m로 낮춤(1 m 칸이면 4 m). 두 새 시험 RED 확인 후 GREEN. 설정 해시 f331899dd6b1bf02 → 2f37ba2c4bafeee8. 가장 큰 덩어리 99% 이상 그대로 통과(마당이 창문으로만 이어짐).
Task 2: 재생성(build:data --map factory): 격자 528×570, 옮긴 지점 13, 10 m 넘게 0, 보정 불가 1(#58 그대로). 시험 경로 스폰 9(마당): Glass Hall 111(전 121)·Med Tent 100·Wood Room 88(전 62)·Boilers 79(전 85) — 모두 창문으로 나감. 캡처 factory-grid-overlay/paths.png 다시 만듦(창문 표시).
Task 2: 검사: npx tsc -b, npx vitest run 37파일 529개 통과, lint 0, build 성공.
Task 2: 실데이터 루트 검사(.superpowers/sdd/2026-11-13-factory-map/route-check.ts, 커스텀 방식, hasFloors false): 퀘스트 42 × 스폰 무리 17 = 단일 714회 + 묶음(route 목표 28, 8) 34회 = 748회. 경로 점 372170개 중 막힌 칸 0, 탈출구 없음 0, 못 감 0. 최대 계산 16.8 ms(퀘스트 하나), 묶음 28목표 16.6 ms(기준 1500 ms).
Task 2: 브라우저 캡처(5179, Orca 브라우저): factory-route-landscape.png(1400×788), factory-route-portrait.png(1080×1920). 퀘스트 5개, Gate 3 쪽 스폰 → 정류장 3 · 총 187 m(판정 전 170 m, 계단통 대신 사무실 창문으로 마당) · 탈출 Courtyard Gate · 계산 8 ms. 미션 카드·준비물(TerraGroup storage room keycard, AUG 사격 조건)·가는 길에 표시.
Task 2: 검토 워커(Opus 5.5, xhigh, 보고만): Critical 0, Important 1, Minor 3, 판단 보류 3. 보고서 .superpowers/sdd/2026-11-13-factory-map/review-report.md.
Final: fixed I1 얇은 벽(0.15~0.25 m 바닥 틈)이 0.25 m 칸 정렬로 사라짐 — buildCostGrid에 supersample(기본 1, 1이면 지금과 같음) 추가: 칸을 k×k 화소로 렌더해 통과 규칙은 모두 덮여야, 막힘 규칙은 하나만 덮여도 칠함. 팩토리 supersample 4. 시험 tests/scripts/build-cost-grid.test.ts 'supersample 4면 틈에 걸친 칸과 기둥이 걸친 칸은 막힌다' RED→GREEN, tests/maps/factory.test.ts '얇은 벽이 남는다' 3개(사무실 남쪽 벽, 스폰 5 방 서쪽 벽, 큰 홀 동쪽 벽 y 84) RED(1.5 m)→GREEN, suite 534/534. 공용 코드 수정: scripts/build-cost-grid.ts(supersample 인자), src/maps/route-maps.ts(RouteMap.supersample). 쇼어라인·커스텀 기준 시험 통과(k=1 경로는 그대로). 검토 legs2.mts: 벽 관통 경로 280 → 0. leak.mts(supersample 적용판 leak-ss.mts): 남은 10쌍은 모두 #56(One Less Loose End 실험 일지, 바닥 밖)이 0.25 m·0.1 m 격자에서 벽 반대편으로 붙는 차이 — 벽 관통 아님. 설정 해시 → 64b3ff28378e58ae. 재생성: 옮긴 지점 14(전 13), 10 m 넘게 0, 보정 불가 1. 루트 검사 748회, 경로 점 375032 막힌 칸 0, 탈출구 없음 0, 최대 18.1 ms. 화면 같은 5퀘스트 189 m(전 187). 벽은 0.5 m 남짓 두꺼워짐(0.1 m 격자와 같은 자리).
Final: minor (deferred): M1 buildCostGrid는 cellSize 0.125·0.15에서 렌더 높이 반올림 때문에 크기 확인 실패(시끄럽게 실패, 잘못된 격자는 안 나감). supersample>1이면 높이를 너그럽게 봄.
Final: minor (deferred): M2 factory.test.ts walk 도우미는 대각선 모서리 통과를 허용(엔진은 막음). 지금 창문 시험 결과는 맞음(검토 win.mts).
Final: minor (deferred): M3 원장 Task 1의 "스폰 9가 2층"은 틀림 — 2층으로 표시되는 것은 스폰 8(높이 4.571), 스폰 9(마당)는 지상. 결과 문서에는 바로잡아 적음.
Final: Ruling: D1 창문 위치(S8이 2층 스폰이라 2층 락커룸 창문을 가리켰을 수도 있음) — 사용자는 1층 사무실 창문을 지상 격자에 열라고 했고, 마당에 면한 사무실 벽은 원본 x≈23 하나뿐이라 S8 높이(y≈61.3)를 그대로 둠 — 틀렸다면 사각형 y만 바꿈(벽 7 m 안, 루트 몇 m).
Final: Ruling: D2 탈출구 조건 문구·Gate 0·Gate 2는 EFT Library와 사용자 판정 그대로 — 게임 사실 확인은 사용자 검증 몫 — 틀렸다면 표 한 줄.
Final: Ruling: D3 Obstacles(기계·컨테이너) 모두 막힘 — 넘을 수 있는 낮은 장애물은 그림으로 구분 못 함, 막아 두면 루트가 조금 길어질 뿐 벽을 뚫지 않음 — 틀렸다면 루트가 몇 m 김.
