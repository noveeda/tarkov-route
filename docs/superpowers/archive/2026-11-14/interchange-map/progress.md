# SDD ledger — plan: docs/superpowers/plans/2026-11-13-map-batch.md

맵: interchange (워크트리 interchange-map, dev 5175). Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md
Setup: data/raw, public/data를 main 체크아웃(C:/Users/User/orca/projects/tarkov-route)에서 복사, npm ci 통과.
Pre-flight: 작업 1 → 작업 2(작업 1의 설정·데이터를 검증). 공유 인터페이스는 RouteMap(기존)뿐, 충돌 없음.

## Task 1
Task 1 Step 1 조사: Interchange.svg viewBox 1127.69×947.03, 평면(bounds [[598,-442],[-433,426]], rotation 180) 1031×868 → 그림이 평면보다 가로 9.38%·세로 9.10% 크다(비율 차 0.26%). 커스텀처럼 viewBox = planeSize, 격자는 늘여 칠한다(1 SVG 단위 ≈ 0.914 m).
Task 1 Step 1: 지상 레이어(Ground_Level 안): Base_Terrain(.land), Water(.water), Structure(.structure, 몰 외곽 한 덩어리), Gravel(.road_gravel), Roads>Normal_Roads·Highways(.road_tarmac 선), Rocks(.rock, 서쪽의 큰 베이지 덩어리 41개), Pavement(.cement)>Outdoors·Garage(몰 안 주차장), Ramps>Big_Ramps, Train_Tracks, Buildings(.building 50), Limit(.map_border 선 두 줄, 북·남), Danger(.danger, 서쪽·동쪽 가장자리 띠 2개), Powerline_Towers, Powerlines, Fence(.fence 선). 위층: First_Floor(= tarkov.dev "2nd Floor", 높이 25~34), Second_Floor(= "3rd Floor", 34 이상), 사각형 [[120,218],[-222,-327]].
Task 1 Step 1: 숲(Trees) 레이어 없음. 바탕(.land #1f5054)은 숲 색(.trees #144043)과 다르고 몰 주변 주차장·들판이라 숲이 아니라고 본다 → 바탕 10.
Task 1 Step 1: 원본 PMC·shared 탈출구 7개: ex_interchange_pmc_emercom(Emercom Checkpoint), ex_interchange_pmc_railway(Railway Exfil), ex_interchange_pmc_saferoom(Saferoom Exfil), ex_interchange_pmc_auto(Power Station V-Ex, transferItem 20000₽), ex_interchange_pmc_sniper(Path to River (Flare), 게임 x 613.9 → 평면 밖), ex_interchange_coop_basement(Scav Camp (Co-Op)), Hole Exfill(Hole in the Fence). 모든 탈출구에 붙은 스위치 없음(switches 빈 배열) → exitIgnoredSwitches 빈 표. 트랜짓 2개: customs(tr 6), streets-of-tarkov(tr 7). PMC 스폰 130개(전체 232).
Task 1 Step 1: EFT Library(eftlibrary.com/map-of-tarkov/interchange, 2026-11-13): Emercom Checkpoint·Railway Exfil 조건 없음(ALL), Scav Camp (Co-Op) Scav+PMC, Path to River (Flare) 초록 신호탄, Power Station V-Ex 1인당 5,000₽(최대 4, 1회용, 카르마), Saferoom Exfil 4단계(발전소 전원 → Burger Spot 소변기 → Object #11SR 키카드 → 안에서 문 잠금 버튼), Smugglers' Tunnel(Interchange underground utility plan, 원본에 없음), 트랜짓 스트리트(고속도로 북쪽 끝)·커스텀(남쪽 끝) 레이드 시작 1분 후. Hole in the Fence는 EFT Library 목록에 없음. 스폰 쪽 제한 표시 없음.
Task 1: Ruling: V-Ex 요금은 EFT Library 5,000₽ 대신 20,000₽(계획 Global Constraints, 원본 transferItem 20000과 같음) — 틀렸다면 문구 하나.
Task 1: Ruling: Hole in the Fence(Hole Exfill)는 EFT Library에 없어 조건 확인 못 함 → 빼지 않고 조건부 "조건 확인 필요"로 둔다(루트 끝으로 고르지 않음). 원본 높이 13.8(지상 ~20보다 낮음)이라 Smugglers' Tunnel일 수도 있음 — 사용자 확인 항목 — 틀렸다면 표 한 줄.
Task 1: Ruling: 칠하기 시작안 — Base_Terrain 10 → Water·Rocks 0 → 도로·포장·경사로·철도 10 → Structure(몰 외곽)·Buildings 20 → Pavement 안 Garage(몰 안 주차장)는 Pavement로 10 → Powerline_Towers·Danger 0 → Fence·Limit 선 0(1.5). 몰은 지상 계산이라 외곽 전체 20(안을 통과), 층은 "대략". Danger 띠는 가장자리 위험 구역이라 지뢰밭처럼 막는다(커스텀 Sniper와 달리 맵 가장자리 경계 역할) — 사용자 확인 항목.
Task 1: Ruling: 지명 라벨은 registry 77개 중 실외·주차장(top ≤ 24, 14개)과 몰 큰 매장 IDEA·Goshan·OLI(size 80)만 쓴다. 몰 안 작은 가게 이름(size ≤ 65, 2·3층)은 지상 지도에 겹쳐 빼 둔다 — 틀렸다면 표에 줄 추가.
Task 1: Ruling: 공용 코드 수정 scripts/build-quest-data.ts — 인터체인지 "ULTRA 몰 안에서 ASh-12로 사살"(목표 639a76e3e4aa7349085cb6e3)이 몰을 덮는 영역 zone 3개라 빌드가 "영역 zone이 3개"로 멈췄다. mergeAreaZones를 더해 경계 사각형이 10m 안으로 모두 이어진 zone들은 감싸는 사각형 하나로 합친다(떨어져 있으면 그대로 → 예전처럼 멈춤). 쇼어라인·커스텀에는 여러 zone 목표가 없어 생성물 그대로(shoreline-baseline 실데이터 시험 통과). 시험은 공용 시험 파일 충돌을 피하려고 tests/maps/interchange.test.ts에 둠 — 틀렸다면(합친 사각형이 몰 밖까지 넓으면) 진입점 일부가 몰 밖.
Task 1: Ruling: 시험 "루트 미션 지점 30m" 중 영역 진입점은 제외하고 "영역 미션마다 진입점 하나 이상 닿음"으로 바꿨다. No Swiping(밀수꾼 기지) 영역이 서쪽 Danger 띠까지 걸쳐 진입점 5개(#109~113)가 막힌 칸이다(커스텀 보정 불가 점과 같은 성격, 나머지 진입점 11개는 닿음) — 틀렸다면 영역 진입점을 막힌 칸에서 빼는 공용 수정 필요.
Task 1: 결과: 격자 1031×868, 비용 0 233460 · 10 598762 · 20 62686. 덩어리 11개, 가장 큰 덩어리 = 통과 칸의 96.61%. 나머지는 Danger 띠 바깥 가장자리, 남쪽 Limit 밖 도로·철도(두 번째 18152칸). PMC 스폰 130개 모두 30m 안 큰 덩어리.
Task 1: Ruling: 스폰 묶음 반경 15 m(커스텀과 같음). 10·15·20·25 m 모두 26무리 × 5개, 지름 최대 21.0 m라 반경과 상관없음.
Task 1: 데이터(build:data --map interchange, exit 0): 퀘스트 43, 목표 98(route 35, offRaid 22, onTheWay 41), 지점 137(스폰 26, 목표 104, 탈출구 7), 맵 이동 2. 행렬: 옮긴 지점 11, 10 m 넘게 4(Emercom 방문 14.5~17.6 m, No Swiping 11.2 m), 보정 불가 6(No Swiping 진입점 5, Path to River 탈출구 — 원본 x 613.9가 평면 밖). 가이드: 15퀘스트 위키 찾음, 미션 35(정확 22, 대체 13).
Task 1: 시험 경로(A*, m): 북서 스폰 10 → IDEA 471 · Goshan 631 · OLI 648 · Power Station 614 / 남동 스폰 20 → 634 · 399 · 360 · 644 / 남쪽 스폰 26 → 696 · 583 · 320 · 861. 몰 안은 지상 비용(20·주차장 10)으로 곧게 지난다.
Task 1: 화면(5175, Orca 브라우저): 퀘스트 5개(매장 구경, 연료 위기, 재고 목록 문서, 길잡이, 미니버스), Scav Camp 옆 스폰 → 정류장 16 · 총 2936 m · 탈출 Railway Exfil · 계산 28 ms. 몰 2층 정류장에 "2층 · 건물 층은 대략".
Task 1: 캡처: data/raw/captures/interchange-grid-overlay.png(막힘 검정, 20 노랑, 큰 덩어리 밖 자홍), interchange-grid-paths.png(시험 경로 12개), interchange-route-landscape.png(1400×788), interchange-route-portrait.png(1080×1920). 그림 스크립트 .superpowers/sdd/2026-11-13-interchange-map/overlay.ts, paths.ts.
Task 1: 검사: npx tsc -b 통과, npx vitest run 37파일 530개 통과, npm run lint 경고 0, npm run build 성공.

### 사용자 확인 표(작업 1)
칠하기: 바탕 10(숲 레이어 없음, 숲 아님으로 판정) · 물·Rocks 0 · 도로·포장·경사로·철도 10 · 몰 외곽(Structure)·건물 20, 몰 안 주차장 10 · 송전탑·가장자리 Danger 띠 0 · 담장·Limit 선 0.
의심: (1) 서쪽 Rocks(베이지 큰 덩어리 41개)를 막았다 — 실제로 오를 수 있는 흙더미면 10으로. (2) 가장자리 Danger 띠(서·동)를 막았다 — 게임에서 들어가면 죽는 구역인지(지뢰·저격) 확인. 막아도 연결은 96.6%. (3) 몰은 한 덩어리 20이라 벽·출입구 없이 통과한다(지상 계산 근사).
탈출구(출처 EFT Library 2026-11-13, 위치는 tarkov.dev):
| 탈출구 | 표시 | 조건 |
|---|---|---|
| Emercom Checkpoint | 조건 없음 | |
| Railway Exfil | 조건 없음 | |
| Saferoom Exfil | 조건부 | Power Station 전원 → Burger Spot 소변기 → Object #11SR 키카드 → 안에서 문 잠금 버튼 |
| Power Station V-Ex | 조건부 | 1인당 20,000루블(최대 4명, 카르마) · 1회용 (EFT Library는 5,000₽) |
| Path to River (Flare) | 조건부 | 초록 신호탄 · 그룹 한 명 (원본 위치가 지도 밖 → 루트 탈출구로 못 씀) |
| Scav Camp (Co-Op) | 조건부 | 협동(스캐브 + PMC) · 원본 위치가 몰 안(Goshan 옆)이라 이름(Scav Camp)과 위치가 안 맞음 |
| Hole in the Fence | 조건부 | 조건 확인 필요 (EFT Library 목록에 없음) |
맵 이동: 스트리트(고속도로 북쪽 끝) · 커스텀(고속도로 남쪽 끝), 레이드 시작 1분 후.
"조건 확인 필요" 목록: Hole in the Fence 조건(Smugglers' Tunnel인지), Scav Camp (Co-Op) 위치, Smugglers' Tunnel(EFT Library에 있으나 원본에 없음 → 빠짐), 스폰 쪽 제한(EFT Library 표시 없음 → 모든 스폰에서 모든 탈출구).
스폰: PMC 130개 → 26무리(각 5개, 15 m, 지름 최대 21 m).
지명: 영어 17개(실외 10, Garage A~D, IDEA·Goshan·OLI). 몰 안 가게 60개는 뺌.

## Task 2
Task 2: 사용자 판정(2026-11-14): (1) 서쪽 Rocks는 올라갈 수 있다 → 평지 10. (2) 가장자리 Danger 띠는 나가면 외부 저격으로 즉사 → 막힘 유지. (3) Hole in the Fence 탈출구는 없어졌다 → 뺀다. (4) Scav Camp (Co-Op)는 Goshan에서 지하 주차장 계단으로 내려가면 있다 → 위치 그대로, 조건에 "Goshan에서 지하 주차장 계단으로 내려감" 추가. (5) 나머지(칠하기, 몰 20 근사, V-Ex 20,000₽, 지명, 스폰 15 m, 조건 문구) 승인.
Task 2: 반영: 칠하기 Rocks를 Base_Terrain과 같은 10 규칙으로(물 0 앞에 둬 물 위 Rocks는 막힘 유지), Hole Exfill → exitExcluded, Scav Camp 조건 문구. 설정 해시 1cf8c5412f19dbf8 → fe72f4e9e0ad67e8. 시험 추가 "서쪽 Rocks 칸은 물·Danger가 아니면 통과"(RED: 막힌 비율 1 → GREEN), 탈출구 시험(Hole Exfill 없음, Scav Camp 문구) RED→GREEN.
Task 2: Rocks 중 막힌 1469칸은 1456칸이 Danger 띠와 겹침(판정대로 막힘), 13칸 담장 선.
Task 2: 결과 격자: 비용 0 205603 · 10 626619 · 20 62686. 덩어리 5개, 가장 큰 덩어리 96.76%(전 96.61%). 데이터: 지점 136(스폰 26, 목표 104, 탈출구 6), 옮긴 지점 9(전 11), 10 m 넘게 4, 보정 불가 6(그대로). 시험 경로 거리 12개 변화 없음.
Task 2: 실데이터 루트 검사(route-check.ts interchange): 퀘스트 43 × 스폰 26 + 묶음 2(route 목표 27·8) = 1170회, 경로 점 748484, 막힌 칸 점 0, 탈출구 없음 0, 못 닿음 0. 최대 31.4 ms(단일), 묶음 27목표 최대 23.8 ms(목표 1500 ms).
Task 2: 검사: tsc -b 통과, vitest 37파일 531개 통과, lint 경고 0, build 성공. 캡처 interchange-grid-overlay.png·interchange-grid-paths.png 다시 그림.
Task 2: 화면(5175, Orca 브라우저, 판정 반영 후 다시 불러옴): 같은 5퀘스트·Scav Camp 옆 스폰 → 정류장 16 · 총 2936 m · Railway Exfil · 계산 29 ms. 탈출구 마커 6개(Hole in the Fence 없음). 서빙 데이터 Scav Camp (Co-Op) 조건 = "협동 탈출 (스캐브 + PMC) · Goshan에서 지하 주차장 계단으로 내려감", "Hole" 0건. 캡처 interchange-route-landscape.png(1400×788), interchange-route-portrait.png·interchange-prep-portrait.png(1080×1920). (툴팁은 합성 hover로 안 떠서 데이터로 확인.)
Final review: Orca 검토 워커(claude-opus-5-5, xhigh, 보고만 함), 범위 7b2833a..8c86685 → Important 1, Minor 5, 판정 "고친 뒤". 결과 review-findings.md.
Final: fixed I1 합친 몰 사각형 진입점이 원래 zone 밖(주차장) — entriesOnZones(원래 zone 경계 사각형 1 m 안만 남김), 시험 "「도발」 몰 사격 영역의 진입점은 모두 원래 zone 경계 1m 안"(RED: 8개 밖 #82·85·86·89·90·93·94·97 → GREEN)·"진입점은 원래 zone 어느 하나의 경계 1m 안에 있는 것만 남긴다"(RED: 함수 없음 → GREEN), suite 533/533 (3494694). 진입점 16 → 8, 지점 136 → 128. 루트 검사 1170회 막힌 점 0·못 닿음 0·최대 27.5 ms.
Final: Ruling: 검토자가 짚은 4점(10 m 넘게 밖)에 더해 x=100 쪽 4점(zone 1·2에서 약 7 m 밖)도 뺐다(문턱 1 m) — 진입점은 실제 zone 경계에 있어야 하므로 — 틀렸다면 몰 동쪽 진입 후보 4개가 줄어 일부 스폰 경로가 조금 길어짐.
Final: Ruling: 지도에 그리는 영역 다각형은 합친 사각형 그대로 둔다(다각형 여러 개를 그리려면 화면 공용 타입 변경) — 진입점은 고쳤으므로 루트는 영향 없음 — 틀렸다면 몰 모서리 주차장 두 곳이 영역처럼 보임.
Final: Ruling: Declined "「도발」 실제 사격 영역이 몰 모서리까지 덮는지" — tarkov.dev zone을 기준으로 진입점을 둔다(사실 확인 수단 없음) — 틀렸다면 진입 후보가 적음.
Final: Ruling: Declined "shoot.zoneNames에 이름 없는 원본 id" — 화면이 그리지 않아 사용자에게 안 보임 — 나중에 그리면 이름 없는 id가 보임.
Final: minor (deferred): M1 mergeAreaZones에 사각형 부풀림(넓이 비율) 경고·중단 없음.
Final: minor (deferred): M2 interchange.test.ts(커스텀도 같음) readBundle이 describe 본문에 있어 data/raw 없으면 파일 전체 실패.
Final: minor (deferred): M3 인터체인지 격자·quests 생성물 해시 기준 시험 없음(설정 해시만).
Final: minor (deferred): M4 합치기 10 m 경계·순서 섞인 사슬 시험 없음, 30 m 면제 범위가 영역 목표 후보 전체.
Final: M5(코멘트에 공용 코드 수정 표시)는 코멘트 갱신으로 처리.
Finish: Ruling: 작업 공간(.superpowers/sdd/2026-11-13-interchange-map)은 지우지 않는다 — 커스텀처럼 메인 탭이 병합 때 docs/superpowers/archive로 옮긴다 — 틀렸다면 git 무시 폴더 하나 남음.
