# SDD ledger — plan: docs/superpowers/plans/2026-11-13-customs-map.md

Spec: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (6.1~6.3, 9장 6단계, 10-2)
Setup: data/raw, public/data는 git 무시 대상이라 main 체크아웃(C:/Users/User/orca/projects/tarkov-route)에서 복사했다. npm ci.

## Task 1 baseline (main a87d0c4, npm run build:data, builtAt/questsBuiltAt 제외 sha256 앞 16자)
    1d497cb2b00a3cb5 cost-grid.bin
    e48b67ebd4a1f85f cost-grid.json
    df05c4ec9cdb9155 distance-matrix.bin
    e79ba8efabb4a939 distance-matrix.json
    aff1bd3616827e95 floor-2.bin
    d2316ca35442f3b2 floor-3.bin
    3a87de4bce58de7f floor-U.bin
    6f79296d89035dce floors.json
    39825a5073ae5eae guides.json
    dd8c116797e57574 map-floor-1.svg
    572df44159498bd0 map-floor-2.svg
    52bb3e7f81c5121b map-floor-3.svg
    3512558db55b1d71 map-floor-U.svg
    008445d628c38135 map-ground.svg
    a7c69a6987227b2d map.svg
    7135a01c619e7905 quests.json
    9d246d81a34cb2ed quest-regions.json

Pre-flight: 작업 1 RouteMap → 작업 2·3(customs.ts가 채움), 작업 4(맵별 저장 키가 mapId 사용). 충돌 없음. 작업 3의 층 판정(floorOf)은 RouteMap 인터페이스에 없음 → 작업 3에서 판정.

## Task 1
Task 1: Ruling: 커스텀 Customs.svg viewBox(1062.48×535.17)가 평면(bounds 1070×544)과 가로 0.7%·세로 1.6% 다르다(끝에서 최대 ~9m). tarkov.dev처럼 그림을 평면에 늘여 놓으므로 CUSTOMS config.viewBox = planeSize(registry 항목), build-cost-grid는 원본 viewBox가 평면과 다르면 scale로 늘여 칠한다(stretchTransform, 쇼어라인은 같아서 변화 없음) — 계획의 "1단위 ≈ 1m"를 그대로 쓰면 지점과 격자가 최대 9m 어긋남 — 틀렸다면 격자·마커가 1% 어긋남.
Task 1: Ruling: 시험 `mapFromArgs(['--map','customs'])`가 통하려면 ROUTE_MAPS에 customs가 있어야 해서 작업 1에서 customs.ts를 설정(좌표)만 있고 표는 빈 상태로 넣었다. build-all은 `--map <id>`로 한 맵만 돌릴 수 있게 했고, 작업 1 해시 확인은 `npm run build:data -- --map shoreline`로 했다. 전체 build:data는 작업 3 뒤에 통과한다 — 작업 2·3 사이 화면에서 커스텀을 고르면 데이터 없음 오류가 보인다.
Task 1: Ruling: build-cost-grid는 GRID_OWNS_SVG(build-maps에서 내보냄, 쇼어라인만)일 때만 원본을 map.svg로 복사한다. 커스텀 map.svg는 build:maps가 층을 숨겨 만든 것을 그대로 쓴다(지상 계산과 맞는 그림) — 틀렸다면 커스텀 화면에 위층이 겹쳐 보일 수 있음.
Task 1: Ruling: RouteMap에 계획 인터페이스에 없는 `landmarks`(줌 아웃 마커 합치기)를 더했다. 쇼어라인 = SHORELINE_LANDMARKS, 커스텀 = [] — MapView에서 쇼어라인 전용 상수를 빼려면 필요 — 틀렸다면 필드 하나 추가.
Task 1: Ruling: 워커는 첫 메시지 `{type:'init', mapId}`로 dataDir(mapId)을 읽는다(WorkerRequest = InitRequest | PlanRequest). App은 routeMap.id가 바뀌면 워커를 새로 띄우고, Root는 `key={route.id}`로 App을 새로 만든다.
Task 1: Ruling: 위키 가이드는 parseGuideSection(wikitext, mapName)로 맵 소제목을 고르고, 수동 사진 표는 맵별(GUIDE_OVERRIDES, 쇼어라인만), 직접 찍은 사진은 /guides/<맵>/.
Task 1: 해시 확인: `npm run build:data -- --map shoreline` 후 public/data/shoreline 16개 파일 모두 기준과 같음. quest-regions.json은 builtAt만 다름(나머지 같음, 기준 해시가 builtAt 포함 원본 바이트였음).
Task 1: 화면: Orca 브라우저(dev 5181)에서 쇼어라인 루트(정류장 28, 층 버튼, 랜드마크 합치기) 정상.
Task 1: complete (commits a87d0c4..a1ebc48, tests: npx vitest run →    Duration  949ms (import 34%, transform 33%, tests 20%, worker 14%))

## Task 2
Task 2: Ruling: 실데이터 시험이 구현 전(칠하기 순서 빈 상태)에 통과했다. 막힌 칸 번호(-1)와 덩어리 없음(largest -1)이 같아서였다. 통과 칸인지도 보도록 시험을 고친 뒤 RED(4개 실패)를 확인했다 — 시험 결함 수정.
Task 2: 칠하기 순서는 계획 시작안 그대로(Sniper .danger = 빨간 반투명 저격 위험 구역, Powerlines = 전선이라 칠하지 않음, SVG 확인). 다리: Main Bridge = High_Roads가 강 위를 덮음(게임 -69,6), Junk Bridge = Pavement 두 토막이 강 두 줄기를 덮고 가운데 섬으로 이어짐(게임 -55,47 / -81,40). 다리 레이어 따로 칠할 필요 없음.
Task 2: 결과: 격자 1070×544, 비용 0 271623 · 10 260871 · 15 20430 · 20 29156. 덩어리 25개, 가장 큰 덩어리 = 통과 칸의 98.50%. 나머지는 경계(Limit) 밖 도로 끝 조각(최대 1097칸, Crossroads 탈출구 21m 옆 도로 등). PMC 스폰 120개 모두 30m 안에서 큰 덩어리에 닿음.
Task 2: 사용자 확인 항목: 강(River) 그림이 끊겨 육지로 칠해진 틈 두 곳 — A 게임(-97,-136) 폭 3m, B 게임(-72,-42) 폭 6m. 다리가 아닌데 건널 수 있게 되어 있고, 시험 경로(동쪽·서쪽 스폰 → New Gas 등)가 B를 지난다. 실제로 못 건너면 그 자리를 막는 규칙을 더해야 함.
Task 2: 시험 경로(A*, m): 서쪽(Trailer Park 쪽) → New Gas 725 · Old Gas 627 · Dorms 591 · Big Red 132 / 가운데(Dorms 쪽) → New Gas 150 · Old Gas 432 · Dorms 172 · Big Red 679 / 동쪽(Crossroads 쪽) → New Gas 768 · Old Gas 718 · Dorms 615 · Big Red 147. 주의: tarkov.dev 투영(rotation 180)에서 Trailer Park와 Crossroads는 둘 다 강 건너(화면 오른쪽)라 "서쪽·동쪽"은 게임 좌표 이름일 뿐 둘 다 강 건너 스폰이다.
Task 2: 캡처: data/raw/captures/customs-grid-overlay.png(격자 겹침, 강 틈 표시), customs-grid-paths.png(시험 경로 12개). 임시 확인 화면은 .superpowers/sdd/2026-11-13-customs-map/grid-view.html(dev 서버 5181).
Task 2: 사용자 판정(2026-11-13): 커스텀 비용 격자와 시험 경로가 맞다("커스텀 맞아"). 강 틈 A(게임 -97,-136, 3m)·B(게임 -72,-42, 6m)는 지금처럼 건널 수 있게 둔다. 나중에 막으라고 하면 그때 고친다.
Task 2: complete (commits a1ebc48..79b2f00, tests: npx vitest run →              at least ~291ms faster with isolate: false — reuses workers across files instead of one per file)

## Task 3
Task 3: main 병합(79b2f00, 포트 규칙 4992491). 개발 서버는 http://localhost:5174.
Task 3: Ruling: tarkov.dev 원본은 커스텀의 모든 탈출구(스캐브 것 포함 28개)에 같은 스위치 하나(창고 4 레버, switch_custom_DesignStuff_00034_reserve_electric_switcher_lever)를 붙여 두었다. 그대로면 모든 탈출구가 "스위치 필요"가 되고 조건 없는 탈출구 표 검사가 멈춘다. RouteMap에 exitIgnoredSwitches를 더해 그 id를 조건에서 뺐다(쇼어라인은 빈 표). EFT Library에서 레버가 필요한 곳은 ZB-1013뿐이라 ZB-1013에는 조건 표로 적었다 — 틀렸다면(정말 모든 탈출구에 레버가 필요하면) 조건 없는 탈출구 3개가 조건부여야 함.
Task 3: Ruling: 층 판정(floorOf)을 RouteMap으로 옮겼다. 쇼어라인은 기존 함수 그대로(shorelineFloorOf, quests.json 해시 7135a01c619e7905 그대로 확인), 커스텀은 registry layers의 높이·사각형으로 위층부터(4층→3층→2층→지하) 판정한다. 커스텀에는 4층 범위가 있어 Floor에 '4층'을 더했다(층 버튼 키는 '3', 층 격자 있는 맵에는 나오지 않음) — 틀렸다면 4층 13개 지점의 표시만 달라짐.
Task 3: Ruling: "건물 층은 대략" 표시는 DataIndex.roughFloors(= !routeMap.hasFloors)로 켜고, floorText가 지상이 아닌 층에 붙인다. 정류장 행·다음 미션 띠·미션 카드에 같이 나온다. 문구 순서 "2층 · 건물 층은 대략 · 근사 위치".
Task 3: Ruling: 스폰 묶음 반경을 커스텀만 15 m로 했다. 20 m면 23무리 중 하나가 두 무리(5+5)가 이어져 10개·지름 40.5 m가 된다. 15 m면 24무리 모두 5개, 지름 최대 27.2 m(10 m면 29무리로 쪼개짐) — 틀렸다면 스폰 지점 하나가 둘로 보임.
Task 3: Ruling: exitSides(스폰별 탈출구 표)는 만들지 않았다. EFT Library 커스텀 탈출구 자료에 스폰 쪽 제한 표시가 없다(faction ALL/PMC, 1회용 여부만). 계획의 "무관하면 표를 만들지 않는다"를 따름 — 틀렸다면 반대편 탈출구를 고를 수 있음(사용자 확인 항목).
Task 3: Ruling: 화면에서 커스텀이 "floors.json 불러오기 실패"로 멈췄다. 개발 서버(vite)는 없는 파일에 404 대신 index.html을 200으로 준다. loadData에 hasFloors 인자를 더해 층 격자 없는 맵은 floors.json을 받지 않게 했다(워커가 ROUTE_MAPS[mapId].hasFloors를 넘김). 재현 시험(quest.worker.test) RED→GREEN.
Task 3: 데이터: 퀘스트 81, 목표 178(route 82, offRaid 35, onTheWay 61), 지점 231(스폰 24, 목표 197, 탈출구 10), 맵 이동 4. 행렬: 옮긴 지점 19, 10 m 넘게 6(기숙사 영역 진입점, 구주유소 Rite of Passage), 보정 불가 2(#112 기숙사 영역 진입점 1개 — 같은 영역의 다른 진입점은 됨, #223 Railroad Passage 탈출구 — 원본 위치 z -322.8이 지도 범위(-307) 밖이라 루트에 못 씀). 가이드: 44퀘스트 모두 위키 찾음, 미션 82(정확 27, 대체 55).
Task 3: 층 분포(목표 지점): 지상 142, 2층 32, 3층 10, 4층 13. 지하로 잡힌 탈출구 5개(Boiler Room, ZB-1013, ZB-1011, Old Gas Station, Smugglers' Bunker — tarkov.dev 지하 범위 안).
Task 3: 화면: 5174에서 커스텀, 퀘스트 5개(과거에서 온 배달, 떡밥 뿌리기, 황금빛 스웩, 큰 손, 화학 - 파트 1), Junk Bridge 옆 스폰 → 정류장 8, 총 1504 m, 탈출 ZB-1011. 2층·3층 정류장에 "건물 층은 대략" 표시. 캡처 data/raw/captures/customs-route-landscape.png(1400×788), customs-route-portrait.png(1080×1920).
Task 3: 참고(이번 범위 밖): 지도 처음 맞춤(fitBounds)은 불러올 때 한 번이라 창 크기를 바꾸면 지도가 작게 남는다(쇼어라인도 같음). 창고 7·스트리머 하우스·ZB-1011 이름이 좁은 곳에 겹친다. 브라우저 탭 제목이 "쇼어라인 루트"로 고정.

### 사용자 확인 표(작업 3)
탈출구(출처 EFT Library 2026-11-13, 위치는 tarkov.dev):
| 탈출구 | 표시 | 조건 |
|---|---|---|
| Crossroads | 조건 없음 | |
| Trailer Park | 조건 없음 | |
| ZB-1011 | 조건 없음 | |
| ZB-1013 | 조건부 | 창고 4 레버를 당겨 탈출구 문을 열어야 함 |
| Boiler Room Basement (Co-op) | 조건부 | 협동 탈출 (스캐브 + PMC) |
| Railroad Passage (Flare) | 조건부 | 신호탄 구역 안에서 초록 신호탄 발사 (RSP-30 또는 26x75mm) · 그룹은 한 명만 |
| Dorms V-Ex | 조건부 | 1인당 5,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용 |
| Old Gas Station | 조건부 | 확률 개방 (초록 신호탄 = 열림) |
| Smugglers' Boat | 조건부 | Voron 암호 쪽지 필요 |
| Smugglers' Bunker (ZB-1012) | 조건부 | Voron 암호 쪽지 필요 |
| RUAF Roadblock | 뺌 | EFT Library 목록에 없음 |
맵 이동: 리저브(Military Base CP 옆) · 공장(구주유소 옆) · 인터체인지(Trailer Park 옆 버스) · 해안선(Sniper Roadblock 뒤 버스), 모두 레이드 시작 1분 후.
"조건 확인 필요" 목록:
- ZB-1013: EFT Library 문구 끝의 "(ZB-1013 key)"가 열쇠도 필요하다는 뜻인지 불분명. 지금은 레버만 적음.
- Railroad to Reserve: EFT Library는 모두(ALL) 쓸 수 있다고 하나 tarkov.dev는 스캐브 전용으로 표시. 지금은 넣지 않음.
- Railroad Passage: 원본 위치가 지도 밖이라 루트 탈출구로 못 고름.
- 스폰별 탈출구 제한: EFT Library에 표시 없음 → 모든 스폰에서 모든 탈출구 사용으로 둠.
스폰: PMC 스폰 120개 → 24무리(각 5개, 15 m 묶음, 지름 최대 27 m).
영어로 남긴 지명(통칭 확신 없음): Main Bridge, Junk Bridge, Sniper Hill, Sniper Ridge, Storage, Skeleton, Depot. 한국어로 바꾼 지명: 빅레드, 기숙사, 신주유소, 구주유소, 요새, 크랙하우스, 스트리머 하우스, 트레일러 파크, 정비소, 구 공사장, 창고 3·4·7·17, 군 검문소, 버스 정류장, 송전탑.
Task 3: 사용자 판정(2026-11-13): 커스텀 지명은 모두 영어(tarkov.dev 원래 이름)로 둔다. 한국어로 바꾼 17개를 영어로 되돌렸다(시험: 라벨 텍스트 = registry 텍스트). 쇼어라인 지명은 그대로.
Task 3: 사용자 판정(2026-11-13): 탈출구·스폰 확인 항목(ZB-1013 열쇠, RUAF Roadblock 제외, Railroad to Reserve 제외, 스폰 쪽 제한 없음, Railroad Passage 지도 밖)은 답이 없어 지금 기본값 그대로 두고 결과 문서 "확인 안 된 것"에 남긴다.
Task 3: Ruling: 조건 문구 속 지명도 영어로 바꿨다("창고 4 레버" → "Warehouse 4 레버", "구주유소 탈출구 옆" → "Old Gas Station 탈출구 옆") — 판정의 "지명은 모두 영어"를 라벨 밖 문구에도 적용 — 틀렸다면 문구 두 개만 되돌리면 됨.
Task 3: complete (commits 79b2f00..2d966c1, tests: npx vitest run →    Duration  1.02s (import 40%, tests 30%, transform 20%, worker 10%))

## Task 4
Task 4: Ruling: 저장 항목(선택·스폰·진행 기록·완료 미션·계산 기준)은 원래 키 하나(tarkov-route.v1.state)에 함께 있어서 맵별 키는 tarkov-route.v1.<mapId>.state 하나로 했다(루트 자체는 원래 저장하지 않고 스폰·기준으로 다시 계산). 맵 선택(tarkov-route.v1.map)과 층 자동 보기(tarkov-route.v1.floorAuto)는 맵 상태가 아닌 화면 설정이라 그대로 둔다 — 틀렸다면 floorAuto만 맵별로 나누면 됨.
Task 4: Ruling: 옛 키 옮기기(migrateLegacyState)는 Root가 첫 화면 전에 한 번 부른다. 쇼어라인 키가 이미 있으면 덮어쓰지 않고 옛 키만 지운다. 레이드 확인은 "그 맵 저장 상태에 스폰이 있음"(hasSavedRaid)으로 판단하고 window.confirm으로 묻는다. 취소하면 맵이 그대로다 — 틀렸다면(PDA 스타일 확인 창을 원하면) 화면만 바꾸면 됨.
Task 4: 참고: 작업 3 화면 확인 때 옛 코드가 커스텀 상태를 옛 키에 써 둔 것이 dev(5174) 브라우저에서 쇼어라인 키로 옮겨졌다. 쇼어라인 데이터에 없는 id라 불러올 때 버려진다(시험 '사라진 id는 버린다'). main(5173) 사용자 브라우저의 옛 키는 쇼어라인 상태라 그대로 옮겨진다.
Task 4: Ruling: 화면 확인 전에 build:data 전체를 다시 돌렸다(작업 5 첫 단계를 당김). 쇼어라인·커스텀 모두 distance-matrix가 작업 3에서 다시 만든 quests.json보다 오래되어 "다른 빌드" 오류로 멈췄기 때문. 쇼어라인 해시: 16개 파일 기준과 같음, quest-regions.json은 builtAt 빼고 main 체크아웃(4992491)과 같음(63075c2e361815be).
Task 4: 화면(5174, Orca 브라우저): 쇼어라인 퀘스트 3개 + 스폰 → 정류장 5 · 총 2155 m. 커스텀으로 바꿀 때 확인 창이 뜨고, 취소하면 쇼어라인 그대로(선택 3). 수락 → 커스텀 빈 상태(선택 0) → 퀘스트 3개 + 스폰 → 정류장 4 · 총 1223 m(영어 지명 표시). 쇼어라인으로 돌아오면 선택 3 · 정류장 5 · 2155 m 그대로, 다시 커스텀으로 가면 정류장 4 · 1223 m 그대로. 캡처 data/raw/captures/t4-1-shoreline.png, t4-2-customs.png, t4-3-shoreline-back.png.
Task 4: complete (commits 2d966c1..f09b3c8, tests: npx vitest run →    Duration  1.05s (import 41%, tests 30%, transform 19%, worker 10%))

## Task 5
Task 5: 이어받음(21:02, 앞 에이전트 19:15 API 403으로 멈춤). 6aa21b3(지도 다시 맞춤·탭 제목)은 작업 3 "참고" 두 항목(창 크기 바꾸면 지도 작게 남음, 탭 제목 고정)을 고친 것.
Task 5: 화면(5174, Orca 브라우저): 탭 제목 "커스텀 루트". 뷰포트 700×500 → 1400×788로 바꾸면 지도가 새 칸에 다시 맞춰짐(작게 남지 않음). 6aa21b3 확인 완료.
Task 5: build:data(두 맵, 64 s, exit 0). 쇼어라인 해시: 16개 파일 모두 작업 1 기준과 같음(t5-hashes-2.txt), quest-regions.json은 builtAt 빼고 63075c2e361815be(작업 4와 같음).
Task 5: 실데이터 루트 검사(route-check.ts customs): 퀘스트 81 × 스폰 24 = 1944회(퀘스트 하나씩) + 목표 25·25·25·7 묶음 4개 × 24 = 96회, 합 2040회. 경로 점 1,125,610개 중 막힌 칸(비용 0·격자 밖) 0, 탈출구 없음 0, 못 가는 목표 0. 최대 계산 시간: 하나씩 63.5 ms(화학 - 파트 1, 스폰 10, 목표 2 — 첫 실행 JIT 포함), 목표 25개 묶음 40.6 ms(기준 1500 ms 이내).
Task 5: 캡처(5174, Orca 브라우저, data/raw/captures/): 가로 1400×788 — t5-l1-quests(퀘스트 탭), t5-l2-spawn-pick(퀘스트 6개 선택, 스폰 고르기 화면·준비물), t5-l3-route(Crossroads 옆 스폰 → 정류장 13 · 총 1499 m · 탈출 ZB-1011 · 계산 45 ms), t5-l4-mission-card(기숙사 3층 위키 그림 카드), t5-l5-exits(모든 탈출구). 세로 1080×1920 — t5-p1-route, t5-p2-prep(준비물 탭), t5-p3-quests, t5-p4-mission-card. 세로로 바꿀 때 지도가 새 칸에 다시 맞춰짐.
Task 5: 검토 워커 시작(Opus 5.5, 보고만, dispatch ctx_b8792de823da, 범위 main...HEAD 4992491..6aa21b3, 안내 review-spec.md).
Final review: 검토 워커(Orca, claude-opus-5-5, 보고만) main...6aa21b3 — Critical 0, Important 2, Minor 4, 판정 With fixes (review-findings.md).
Final: Ruling: I-1 진행 기록이 맵별 키에 있어 두 맵에 걸친 퀘스트 28개는 한 맵에서 끝내도 다른 맵에 안 끝난 것으로 남음 — 계획 작업 4는 "진행 기록, 완료 미션 기억"도 맵별로 두라고 했지만, 퀘스트 진행은 계정 단위라 계획대로면 사용자가 같은 퀘스트를 맵마다 두 번 완료해야 한다. 선택·스폰·계산 기준은 맵별 키 그대로, 완료 목표·완료 퀘스트는 맵 공통 키 tarkov-route.v1.progress로 옮겼다. 진행 id는 다른 맵 것일 수 있어 불러올 때 버리지 않는다(쓰는 곳은 모두 집합 포함 검사). 옮기기는 진행 키가 없을 때 옛 키와 맵별 키의 진행을 한 번 합친다 — 틀렸다면(맵별 진행을 원하면) state.ts의 진행 키를 맵별로 되돌리면 됨.
Final: fixed I-1 진행 기록 맵 공통 — state.test '진행 기록(완료 목표·완료 퀘스트)은 맵과 상관없이 하나다'·'이 맵 데이터에 없는 id도 버리지 않는다'·'옮기기: 진행 기록이 아직 없으면 … 합쳐 한 번 만든다' RED(3 실패)→GREEN, 옛 형식 전제 시험 12개를 새 저장 형식으로 고침, suite 514/514 (commit 2d1105d). 화면(5174): 새로고침 뒤 커스텀 루트(정류장 13) 그대로, 진행 키 생김.
Final: fixed I-2 쇼어라인 보호 시험이 같은 배열끼리 비교 — tests/maps/shoreline-baseline.test.ts(설정 전체 해시 a8358d935bb782c8 + 실데이터 있으면 cost-grid.bin 1d497cb2b00a3cb5·quests.json 7135a01c619e7905 재생성 비교). 쇼어라인 spawnClusterMeters 20→21, Forest 15→16으로 바꿔 새 시험이 실패(옛 시험은 통과)함을 확인하고 되돌림. 옛 항등 시험은 지움. suite 516/516 (commit 170a636).
Final: minor (deferred): M-1 다리 시험은 다리가 막혀도 통과(강 틈 A·B로 양쪽 둑이 이미 한 덩어리).
Final: minor (deferred): M-2 커스텀 map.svg는 preserveAspectRatio 기본값(meet)이라 그림은 같은 비율로 가운데 맞춤, 격자는 가로·세로 따로 늘임 → 남북 끝에서 최대 약 2.5 m 어긋남.
Final: minor (deferred): M-3 RaidPanel.tsx:69 탈출구 층이 "건물 층은 대략" 없이 "지하"로 나옴(ZB-1011 등 5곳).
Final: minor (deferred): M-4 쇼어라인 탭 제목이 "쇼어라인 루트" → "쇼라 루트"(registry label), index.html 처음 제목과 달라 첫 화면에서 바뀜.
Final: 검사(고친 뒤): npx tsc -b 통과, npx vitest run 36파일 516개 통과, npm run lint 경고 0, npm run build 성공.
Final: Ruling: 검토가 판단을 미룬 항목 — (1) 6aa21b3은 작업 3 "참고" 두 항목(창 크기·탭 제목)을 고친 것으로 사용자가 이번 이어하기 지시에 작업으로 넣었다 → 그대로 둠. (2) Dorms V-Ex 5,000루블(EFT Library)과 원본 transferItem 20,000루블 차이 → 손 표 우선 규칙, 결과 문서 "확인 안 된 것"에 추가. (3) 사용자 판정 끝난 항목 → 그대로. (4) 커스텀 층 범위(tarkov.dev 원본) → 표시만이라 6-B에서 봄. (5) build-floor-grids·FloorDebug의 쇼어라인 고정 → 계획 Global Constraints(리조트 층 코드는 쇼어라인에만) 그대로, 개발용 플래그 뒤. (6) buildMapData 기본 맵 쇼어라인 → 호출하는 곳은 모두 맵을 넘김. (7) 옛 코드 탭이 열린 채 옛 키에 다시 쓰는 경우 → 병합 직후 한 번, 포트가 달라 저장소 분리. (8) 워커 번들 크기 → 빌드 성공, 재지 않음 — 틀렸다면 각 항목 국소 수정.
Task 5: Ruling: 작업 공간(.superpowers/sdd/2026-11-13-customs-map/) 삭제를 사용자 검증 뒤로 미룸 — 결과 문서가 route-check.ts·원장을 가리키고 사용자 검증 대기 중 — 틀렸다면 폴더 하나 지우면 됨.
Task 5: complete (commits 6aa21b3..bd23317, tests: npx vitest run → 36 files, 516 passed)
