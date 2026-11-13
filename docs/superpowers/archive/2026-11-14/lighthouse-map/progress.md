# SDD ledger — plan: docs/superpowers/plans/2026-11-13-map-batch.md (map: lighthouse, port 5177)

Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md
Setup: data/raw, public/data copied from main checkout; npm ci.
Pre-flight: 작업 1 → 작업 2 (설정·데이터를 검증). 충돌 없음.

## Task 1
Task 1: SVG 조사: Lighthouse.svg viewBox 1059.38×1722.95, 평면(bounds) 1060×1723(비율 차 0.1%) → viewBox = planeSize. 지상 레이어 Ground_Level 하나(층 레이어 없음, registry layers []). 그룹: water(바다 사각형, .water), land(.land), lakes(.water), islands(.land), dirt_road(.gravel), roads(.tarmac), cement, fences(선), limit(경계 선), mountains(.rock, 230개), buildings(107), railroad(점선), pier(.wood), mines(.danger, 15). 숲 레이어(trees)는 없다.
Task 1: 원본 데이터: PMC·공용 탈출구 7(Armored Train, Southern Road, Mountain Pass, Passage by the Lake, Northern Checkpoint, Side Tunnel (Co-Op), Path to Shoreline), 탈출구 스위치 없음(exitIgnoredSwitches 빈 표), 트랜짓 4(shoreline, reserve, woods, icebreaker), PMC 스폰 65.
Task 1: Ruling: 숲 레이어가 없어서 바탕 땅(land, islands)을 숲 15로 칠했다(우드 계획과 같은 판정). 길(dirt_road, roads, cement, pier) 10, 건물 20 — 틀렸다면(등대 바탕이 평지라면) 루트가 길을 덜 따르고 숲을 더 가로지름.
Task 1: Ruling: 바위산(mountains)을 막힘 0으로 칠했다(커스텀 Rocks와 같은 판정). 통과 칸의 96.4%가 가장 큰 덩어리 — 틀렸다면(오를 수 있는 언덕이라면) 루트가 언덕을 돌아가 길어짐.
Task 1: Ruling: 지뢰밭(mines)은 0(계획 Global Constraints). 그 결과 Lightkeeper Island(13,260칸)가 큰 덩어리와 끊긴다. 섬 미션 2개(일급 비밀: 레이더기지 사령관실 찾기, 군용 HDD 입수)는 루트에 못 쓴다(행렬 보정 불가). 시험은 섬 미션 2개만 예외로 허용 — 사용자 확인 항목. 틀렸다면 섬 가는 길(지뢰밭 사이 안전 통로)을 열어야 함.
Task 1: Ruling: 시험 "루트 미션 지점 전부가 닿음"을 "루트 미션마다 후보 하나 이상 닿음 + 스폰·탈출구 전부 닿음"으로 바꿨다. 인구과잉(chalets 영역) 진입점 16개 중 3개가 바다 위(게임 x -196, z 19~143)에 생겨서다. 나머지 13개로 미션은 됨 — 틀렸다면 바다 진입점이 화면에 남음(행렬 보정 불가로 루트에는 안 쓰임).
Task 1: Ruling: EFT Library 등대 페이지를 WebFetch로 읽지 못함(스크립트로 그리는 페이지, 본문 472자), curl은 봇 검사 우회로 거부됨, 위키는 402. 원본(tarkov.dev)에 있는 조건(Passage by the Lake: Minefield map (Lighthouse) 1장, Icebreaker 이동: "Sudak-Tudak" 공구 세트)만 출처 표시하고, 나머지 조건 문구(Armored Train, Mountain Pass, 맵 이동 3개)에는 "조건 확인 필요"를 붙였다 — 계획 "확인 못 한 것은 조건 확인 필요". 조건 없는 탈출구 3개(Southern Road, Northern Checkpoint, Path to Shoreline)도 EFT Library로 확인하지 못함(사용자 확인 항목).
Task 1: Ruling: 스폰 묶음 반경 15 m(커스텀과 같음). PMC 스폰 65개가 10·15·20·25 m 모두 13무리×5개, 지름 최대 13.3 m — 반경에 민감하지 않음.
Task 1: 결과: 격자 1060×1723, 비용 0 1,350,655 · 10 81,738 · 15 358,871 · 20 35,116. 덩어리 61개, 가장 큰 덩어리 458,443칸 = 통과 칸의 96.4%. 둘째 Lightkeeper Island 13,260. 지뢰밭 칸 모두 0(시험).
Task 1: 데이터: 퀘스트 67, 목표 146(route 56, offRaid 29, onTheWay 61), 지점 230(스폰 13, 목표 210, 탈출구 7), 맵 이동 4. 행렬: 옮긴 지점 43, 10 m 넘게 12(인구과잉 진입점, 긴 도로, The Price of Independence 부두 신호탄 — 최대 22 m), 보정 불가 7(인구과잉 바다 진입점 3, 섬 미션 2, 탈출구 Mountain Pass·Passage by the Lake — 둘 다 조건부라 루트 끝으로 안 고름).
Task 1: 시험 경로(A*, m, 막힌 칸 0): 북쪽 스폰(Northern Checkpoint 옆) → Water Treatment 427 · Red Brick 752 · Pikes Peak 1000 · Grand Chalet 1252 / 동쪽 스폰 → 814 · 532 · 773 · 978 / 남쪽 스폰 → 1348 · 1017 · 879 · 503.
Task 1: 화면(5177): 등대, 퀘스트 5개(방송 - 파트 1, 은둔자, 통신 두절, 개정 작업 - 등대, 사라진 화물), 남쪽 스폰 → 정류장 11, 총 2968 m, 계산 63 ms, 탈출 Northern Checkpoint. 탭 제목 "Lighthouse Quest Route".
Task 1: 캡처: data/raw/captures/lighthouse-grid-overlay.png(격자: 초록 15·회색 10·갈색 20·검정 0·빨강 지뢰밭·노랑 큰 덩어리와 끊긴 칸, 하늘색 □ 탈출구, 분홍 □ 스폰), lighthouse-grid-paths.png(시험 경로 12개), lighthouse-route-landscape.png(1400×788), lighthouse-route-portrait.png(1080×1920). 그리는 스크립트 .superpowers/sdd/2026-11-13-lighthouse-map/render.ts.

### 사용자 확인 표(작업 1)
칠하기 판정: 바탕 땅 = 숲 15(숲 레이어 없음), 길·콘크리트·부두 10, 건물 20, 바다·호수·바위산·지뢰밭·담장·경계 0.
막힘 의심:
- Lightkeeper Island: 지뢰밭에 막혀 못 감. 섬 미션 2개(일급 비밀) 루트 불가. 지뢰밭 사이 길을 열지?
- 바위산(mountains)을 모두 막힘으로 봄. 오를 수 있는 언덕이 있으면 알려 주세요.
- 작은 끊긴 땅(노랑): Passage by the Lake 주변(북동쪽 호숫가), 남동쪽 해안 끝 등. 
탈출구(위치 tarkov.dev):
| 탈출구 | 표시 | 조건 |
|---|---|---|
| Southern Road | 조건 없음 | (EFT Library 미확인) |
| Northern Checkpoint | 조건 없음 | (EFT Library 미확인) |
| Path to Shoreline | 조건 없음 | (EFT Library 미확인) |
| Armored Train | 조건부 | 장갑 열차가 도착해 서 있는 동안만 · 조건 확인 필요 |
| Mountain Pass | 조건부 | Paracord와 Red Rebel 얼음도끼 · 방탄복 착용 불가 · 조건 확인 필요 (루트 격자에 못 붙음) |
| Passage by the Lake | 조건부 | Minefield map (Lighthouse) 1장 (tarkov.dev) (루트 격자에 못 붙음) |
| Side Tunnel (Co-Op) | 조건부 | 협동 탈출 (스캐브 + PMC) |
맵 이동: 해안선·리저브·우드 = 조건 확인 필요, 쇄빙선 = "Sudak-Tudak" 공구 세트 1개(tarkov.dev).
"조건 확인 필요" 목록: Armored Train, Mountain Pass, 맵 이동 해안선·리저브·우드, 조건 없는 탈출구 3개 확인, 스폰 쪽 제한(EFT Library 미확인이라 모든 스폰에서 모든 탈출구로 둠).
스폰 무리: 13개(각 5개).
Task 1: Step 6 커밋 8195172 (base 7b2833a). 사용자 확인 대기.

## 사용자 판정(2026-11-14, 작업 1 확인)
- 판정: Lightkeeper 섬은 "Digital secure DSP radio transmitter" 소지 시에만 감. 지뢰밭 사이 길을 열고, 섬 미션이 루트에 들면 준비물에 그 아이템, 미션 카드에 "Digital secure DSP radio transmitter 소지 필요". 섬 미션 없는 루트는 그 길을 지나지 않게(막다른 곳이라 보통 영향 없음; 생기면 원장에 판정).
- 판정: 바위산 = 막힘 유지. Southern Road·Northern Checkpoint·Path to Shoreline = 조건 없음.
- 판정: Armored Train = 조건 없는 탈출구, 안내 문구 "레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승".
- 판정: Mountain Pass = Red Rebel 얼음도끼(RR)와 Paracord 필요, 방탄조끼 미착용.
- 판정: 맵 이동 해안선·리저브·우드 = 조건 없음. 쇄빙선 = 지금대로(tarkov.dev). 칠하기·스폰 = 승인.
Task 2: Ruling: 섬 가는 길은 SVG에 없어서 남쪽 해안 도로 끝(325,1522) → 섬 땅(195,1508) 직선 2마디, 폭 4 m, 비용 10을 지뢰밭 위에 칠했다(LayerRule paths, 평면 좌표) — 게임 속 안전 통로의 정확한 굽이는 모름 — 틀렸다면 섬 구간 경로 모양이 실제 길과 조금 다름(길이 차는 수 m).
Task 2: Ruling: 공용 코드 수정 — LayerRule.paths(scripts/build-cost-grid.ts, src/maps/route-maps.ts), RouteMap.exitNotes·objectiveCarry, Objective.carryItems, Poi.note(src/data/types.ts, scripts/build-quest-data.ts), Kit.carry·소지품 섹션(src/engine/questRoute.ts, src/app/view.ts), 카드·툴팁(src/app/RaidPanel.tsx, src/app/MapView.tsx, src/app/app.css). 모두 선택 필드라 다른 맵 생성물은 그대로(기준 시험 통과) — 병합 때 다른 맵 워크트리의 같은 파일 수정과 손으로 맞춰야 함.
Task 2: Ruling: 소지품은 준비물 맨 위 "소지품" 섹션, 미션 카드(다음 미션)에 "<이름> 소지 필요"를 주황 줄로 — 아이템 이름은 tarkov.dev items_ko(영어 이름 그대로)에서 가져옴. 같은 소지품은 여러 목표라도 한 개(더하지 않고 최댓값).
Task 2: Ruling: 조건 없는 탈출구 안내 문구는 Poi.note로 넣고 다음 미션의 탈출 줄에 "탈출 안내: …", 지도 툴팁 둘째 줄에 보인다. 조건부가 아니므로 루트 끝 후보에 들어감 — 틀렸다면(열차를 못 탈 때) 루트가 열차로 끝날 수 있음; 사용자 판정대로 일반 탈출구.
Task 2: 반영 결과: 보정 불가 7 → 5(섬 미션 2개 해결; 남은 것 인구과잉 바다 진입점 3, Mountain Pass·Passage by the Lake). 설정 해시 3429029ffef21246 → 37c32d9918abcec2. 전체 시험 532/532, tsc·lint·build 통과.
Task 2: 루트 검사(route-check.ts, 퀘스트 67 하나씩 + 목표 26·25·5 묶음 × 스폰 무리 13 = 910회): 경로 점 699,789개 중 막힌 칸 0, 탈출구 없음 0, 못 가는 목표 0. 섬 미션 든 루트 26회, 섬 미션 없는 루트가 섬 길을 지난 경우 0(판정 필요 없음). 최대 계산 81 ms(일급 비밀 단독), 목표 26개 묶음 72 ms(목표 1500 ms 이내). 루트 끝 탈출구: Armored Train 346, Path to Shoreline 280, Southern Road 226, Northern Checkpoint 58.
Task 2: 화면(Orca 브라우저, 5177): 가로 1400×788 — 퀘스트 6개(일급 비밀 포함) 남쪽 스폰 → 정류장 13, 총 3782 m, 계산 63 ms, 01 섬 HDD 카드에 "Digital secure DSP radio transmitter 소지 필요"(주황), 준비물 맨 위 소지품. 세로 1080×1920 — 생존가의 길 - 지브치크, 북쪽 스폰 → Armored Train, "탈출 안내: 레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승". 캡처 data/raw/captures/lighthouse-island-route-landscape.png, lighthouse-train-route-portrait.png, lighthouse-island-path.png(섬 길 격자).
Task 2: Ruling: 소지품 줄 색이 .next-sub에 덮여 회색이라 선택자를 .next-sub.next-carry로 올렸다 — 비용 없음.
- 검토 워커 dispatch ctx_85c144553880 (claude-opus-5-5), 범위 7b2833a..1205eeb
Final: 검토 워커 ctx_85c144553880 결과: Critical 0, Important 1, Minor 5, Declined 3 (보고서 사본 아래 요약).
Final: fixed Important 1 (미션 카드 = 지도 마커 호버 카드 guideCard.ts에 소지품 줄 없음, 다음 미션 띠에만 있었음) — CardContent.carry + GuideCard .gc-carry — 시험 "cardContent: 소지품이 있는 미션이면 카드에 소지 필요 줄" RED→GREEN, suite 533/533, tsc·lint·build 통과. 브라우저: 레이드 전 섬 마커 호버 카드에 주황 "Digital secure DSP radio transmitter 소지 필요"(캡처 lighthouse-island-card-landscape.png). Vite가 guideCard.ts 변환을 묵혀 첫 확인은 줄이 안 보였고 touch 뒤 확인됨.
Final: minor (deferred): 루트 목록 정류장 행(RouteList.tsx:36-46)에 소지품 표시 없음 — 준비물·호버 카드·다음 미션 띠에는 있음.
Final: minor (deferred): 루트 목록 EX 행(RouteList.tsx:52-57)에 탈출 안내 없음 — 조건부 탈출 조건도 원래 이 행에 없어 기존 동작과 같음.
Final: minor (deferred): "섬 미션 없는 루트는 섬 길을 지나지 않음"이 vitest에 없음(route-check 910회 0건뿐).
Final: minor (deferred): 지뢰밭 시험이 열린 칸의 경계 상자·개수만 봄(물·담장 칸을 여는지는 안 봄; 지금은 462칸 모두 지뢰밭).
Final: minor (deferred): 소지품 표가 목표 id 두 개로 하드코딩 — 데이터 갱신으로 섬에 새 목표가 생기면 소지품 없이 섬으로 가는 루트를 시험이 못 잡음.
Final: Ruling: Declined "섬 길 좌표가 게임 속 안전 통로와 맞는가" — 위치는 대략이라고 결과 문서에 적었고 섬 미션 루트는 닿음 — 틀렸다면 섬 구간 선 모양만 다름.
Final: Ruling: Declined "Armored Train을 루트 끝 후보로 둠(346/910)" — 사용자 판정대로 일반 탈출구, 안내 문구로 도착 시각을 알림 — 틀렸다면 열차 시간 밖에서는 다른 탈출구로 가야 함.
Final: Ruling: Declined "세로 띠에 소지품 줄이 들어간 모양" — 같은 next-sub 줄 구조라 세로에서도 같은 줄로 그려짐(코드 확인), 캡처는 가로만 — 틀렸다면 세로 띠가 한 줄 길어짐.
Final: Ruling: 작업 공간(.superpowers/sdd/2026-11-13-lighthouse-map)은 지우지 않았다 — 결과 문서가 route-check.ts·render.ts를 가리키고, 커스텀처럼 메인 탭이 병합 때 원장을 archive로 옮긴다 — 비용 없음.
