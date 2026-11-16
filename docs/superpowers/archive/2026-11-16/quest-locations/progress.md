# quest-locations 원장 (2026-11-16)
- [x] scripts/build-quest-locations.ts, npm run build:locations, tests/scripts/build-quest-locations.test.ts
- [x] build-wiki-guides.ts: cachedApi export만 추가
- [x] 실행: 퀘스트 503 · 일치 300 · 불일치 46 · 위키 없음 157(위키 상자 location 비어 있음 152 포함) · 받기 실패 0
- 모르는 값: Arena, BEAR: Reserve, USEC: Lighthouse
- 검증: tsc, vitest 685 통과, lint 통과

## 2026-11-16 위키 없음 157 진단·수정 (메인 탭 요청)
- 진단(캐시된 위키텍스트 + 실제 위키 재확인): 리다이렉트 0건(받을 때 redirects=1로 이미 따라감). 상자 틀 이름 분포: Infobox quest 131 · Historical content 19 · Multiple choice 1 · Infobox skill 1(시작 틀 기준). location 필드 형식 변형(대소문자·줄바꿈·중첩 틀) 0건 — location 필드가 있는 151쪽 모두 값이 빈 채. 대표 예: Aid Stations, Ice Cream Cones, Grenadier. 실제 위키 최신본(2026-10-27판)도 `|location =` 가 비어 있음 → 파서가 놓친 게 아니라 위키 정보 상자 자체가 빔(본문에 맵 링크가 있는 쪽은 22/152뿐이고 정보 상자 대용으로 쓰면 오탐이 많아 쓰지 않음).
- 파서 수정 없음(고칠 형식 없음). 대신 위키 없음에 이유 필드(missingReason) 추가: 정보 없음 156 · 파싱 불가 1(Immunity, 정보 상자 없음) · 페이지 없음 0 · 받기 실패 0.
- 진영별 맵: "BEAR: Reserve"→reserve-bear(리저브(BEAR)), "USEC: Lighthouse"→lighthouse-usec(등대(USEC)). 대조는 진영을 뗀 맵으로. Arena는 맵이 아니라 맵 목록·모르는 값에서 빼고 "아레나(맵 아님)" 절에 따로 표시. 모르는 값 0.
- 불일치 46 이유별(문서 요약 위): 위키에만 9 · dev에만 14 · 양쪽 다름 12 · 아레나 11. (이전 7/14/25는 아레나 11 · 진영별 2건이 섞여 있었음)
- 결과: 일치 300 · 불일치 46 · 위키 없음 157 · 받기 실패 0. 시험 13개(위치 파서), tsc·vitest·lint 통과.

## 2026-11-16 세 출처 교차 검증 (사용자 요청: tarkov wiki · eftlibrary · tarkov.dev)
- 구현: scripts/eftlibrary.ts(robots·사이트맵·사실만 캐시·도전 페이지 감지), build-quest-locations.ts(본문 Objectives 맵 찾기, 등급 판정, 문서 재작성). 시험 eftlibrary.test.ts 새로, build-quest-locations.test.ts 갱신. compareMaps/diffKind/match는 등급 판정으로 대체해 제거.
- EFT Library 접근: robots.txt에 Disallow 없음. 서버 응답 HTML(퀘스트 페이지)에 목표 구역과 `/map-of-tarkov/<slug>` 링크가 들어 있어 우회 없이 읽음(도전 페이지 없음, 헤드리스·쿠키·숨은 API 안 씀). 맵 slug만 data/raw/eftlibrary/quests/<slug>.json에 캐시(HTML·글·그림 저장 안 함, git 무시). 요청 ≥1.2초 간격, User-Agent `tarkov-route/0.3 (personal quest-route tool)`.
- 처음 구현은 퀘스트 정보 없는 페이지(the-huntsman-path-administrator, 일반 제목 껍데기 응답) 한 쪽에서 전체를 멈췄음 → 도전·HTTP 차단은 즉시 멈추고, 내용 없는 쪽은 그 퀘스트만 가져올 수 없음, 연속 5쪽이면 멈추도록 고침.
- slug 변형(night-factory·infected-factory→factory, ground-zero-21·ground-zero-tutorial→ground-zero, the-lab-dark·infected-lab→the-lab)은 본 맵으로 접음. 처음엔 중복 표시와 infected-lab 미인식으로 가짜 불일치가 있었음(모두 다름 8→5).
- 퀘스트 매칭: 우리 normalizedName = EFT Library slug 442, 진영 꼬리표(-bear/-usec) 뗀 이름으로 일부 더, 사이트맵에 없는 것 40(not-found), 내용 없는 응답 21.
- 진영 맵은 진영을 떼고 비교하되 추천 맵에는 진영 표시를 붙임(해석: 진영을 붙여 비교하면 BEAR 리저브 vs dev 리저브가 가짜 불일치가 됨).
- 위키 본문: Objectives 절 문장에서 맵 이름, 링크는 대상 전체가 맵 이름일 때만(열쇠 이름 속 'Customs' 오탐 방지), 장소만 있으면 못 찾음. 상자 빈 157건 중 본문이 채운 것은 5건뿐(대부분 장소 이름만).
- 결과: 퀘스트 503 · 위키 상자 346 · 위키 본문 305 · EFT Library 442 · 모두 같음 429 · 다수 일치 40 · 모두 다름 5 · 출처 하나 29 · 모르는 값 0.
- 검증: tsc, vitest 699 통과, lint 통과.

## 2026-11-16 위키 기준 퀘스트 맵 앱 적용 (사용자 결정, 설계 5.3-2, main fdb561e 병합)
- 구현
  - scripts/quest-maps.ts 새로: REGIONS(build-quest-regions에서 옮기고 거기서 다시 내보냄), 맵 id↔지역 키, loadQuestMaps(파일 없음·옛 형식이면 경고 후 null → tarkov.dev로 동작).
  - build-quest-locations: 등급(gradeSources) → 관계(relate: 같음/포함 좁음/포함 넓음/겹침/완전히 다름/아무 지역/위키 없음). 위키 기준 맵 = 상자 ∪ 본문(wikiMapsOf), 진영 판정. 기록에 faction·wikiMaps·relation·questMaps·questMapsSource 추가(grade·recommendedMaps 제거). EFT Library는 표에 "대조만" 열로 남김. 문서 요약·관계별 표·맵별 표 재작성, "앱 반영 영향" 절(appImpact·renderImpact) 추가. 출력은 그대로 public/data/quest-locations.json.
  - build-quest-data(buildMapData): 옵션 questMaps. 이 맵 퀘스트 = 위키 맵에 이 맵. 목표: maps 없음 / 이 맵 / "위키 맵 아닌 곳에만 있는 목표"는 이 맵 목표로 두고, 다른 맵 좌표가 있으면 kind route·후보 없음·noWalk "위치 정보 없음(위키 참고)"(NO_LOCATION_NOTE) → 기존 noWalk 표시(퀘스트 줄, 목표 줄, 루트 "도달 불가")를 그대로 씀. 다른 위키 맵 목표·이 맵 변형(밤 공장 등) 목표는 지금처럼 다른 맵 목표.
  - build-quest-regions: questMaps가 있는 퀘스트는 그 지역에만.
- [판단] 위키에 맵이 없는(dev로 대신) 퀘스트는 questMaps를 앱에 넘기지 않는다(loadQuestMaps가 wiki만 읽음). 처음엔 모두 넘겼더니 dev 퀘스트가 지역 단위(GZ-21→GZ, 밤 공장→공장)로 판정돼 팩토리·GZ에 dev 퀘스트 6개가 새로 들어왔음 → 기존 동작과 달라 막음.
- [판단] 진영: 위키 상자에 진영별 맵이 있으면 다른 진영 몫의 맵은 본문에 나와도 뺀다. 처음엔 본문 합집합이 진영 판정을 되돌려 Huntsman Path - Administrator(BEAR/USEC가 한 위키 쪽)가 리저브·등대 둘 다에 들어갔음.
- [판단] 위키 "Any"(아무 지역)인 퀘스트(1개: Wounded Beast)는 맵 목록·목표는 tarkov.dev 그대로, 지역 분류만 아무지역. 아무 지역 관계는 위키 또는 dev가 아무 지역(11개, 대부분 dev 맵 없음 + 위키 맵 있음 → 위키 맵에 새로 들어감).
- [판단·사용자 확인 필요] 위키는 이 맵이라는데 tarkov.dev 목표가 모두 다른 위키 맵에 있는 퀘스트는 목록에 넣되 이 맵 목표 0개(미션 0개, 다른 맵 목표만)로 둔다: 커스텀·우드 Slaughterhouse, 인터체인지 Slaughterhouse·떡밥 뿌리기. 영향 표 "이 맵 목표 없음" 열로 따로 셈.
- 실행 결과(build:locations, 캐시): 관계 같음 304 · 좁음 13 · 넓음 8 · 겹침 0 · 완전히 다름 4 · 아무 지역 11 · 위키 없음 163. 모르는 값 0.
- 앱 반영 영향(문서 "앱 반영 영향" 절에 퀘스트별 이유):
  | 맵 | 퀘스트 | 새로 | 빠짐 | 위치 정보 없음 퀘스트(목표) | 루트 후보에서 빠진 목표 | 이 맵 목표 없음 |
  |---|---|---|---|---|---|---|
  | 쇼어라인 | 79→75 | 3 | 7 | 1(1) 공세적 정찰 | 0 | 0 |
  | 커스텀 | 81→74 | 1 | 8 | 0 | 1 (Hot Wheels, 위키 리저브) | 1 |
  | 우드 | 79→80 | 7 | 6 | 0 | 0 | 1 |
  | 리저브 | 64→62 | 2 | 4 | 1(1) Hot Wheels | 0 | 0 |
  | 등대 | 67→61 | 1 | 7 | 0 | 0 | 0 |
  | 인터체인지 | 43→40 | 3 | 6 | 0 | 0 | 2 |
  | 팩토리 | 42→42 | 4 | 4 | 0 | 0 | 0 |
  | 그라운드 제로 | 30→30 | 2 | 2 | 0 | 0 | 0 |
- 기준 시험(공용 코드 변경 판정): 생성물 해시 이전(현 코드로 build:data) → 이후
  - quests.json(builtAt 제외): 8맵 모두 바뀜(의도: 위 영향). customs c0e46986fb70d5b5→75b0a92d6a2dc895, shoreline e8ed837f64ae5f9d→da2189838b2a1a9a, woods dc12c0b7471176e4→a67ec739a59e0843, reserve dbe04ac8dd6b6cae→0329c8d30c6b86c6, lighthouse f931b21d2fb6e520→913607e71bda4404, interchange fad6f8fffbd73c63→8b1f02b70079adbf, factory 0931fc31340940a6→1fabe420d9b27fa3, ground-zero 9af871576ec44a11→936bfa74f5c656e2.
  - distance-matrix.bin: 커스텀만 바뀜 3dca4ba0e38a8863→05b5479bb6192f6b(Hot Wheels 커스텀 목표 지점이 빠짐). 나머지 7맵 같음(새 퀘스트·위치 정보 없음 목표는 지점이 없음).
  - cost-grid.bin: 8맵 모두 같음.
  - quest-regions.json: 63075c2e361815be→b7b466311039f40a(지역 수 변화는 문서 "지역 분류").
  - 시험: customs·shoreline 기준 시험은 tarkov.dev 기준(questMaps 없음) 해시를 그대로 두고(대체 동작이 안 바뀜을 확인), 위키 기준 해시 시험을 더함(quest-locations.json 없으면 건너뜀).
- 루트 검사(route-check.ts, 이 폴더. 쇼어라인 층 격자는 점의 층 격자로 보도록 고침): 8맵 모두 막힌 칸 0. 도달 불가는 새 위치 정보 없음 2개(쇼어라인 공세적 정찰, 리저브 Hot Wheels) + 기존 우드 Train Depot 4. 리저브 탈출구 없음 976은 기존(조건부 탈출구만 있는 맵). 결과 route-check.log.
- 화면: dev http://localhost:5174 리저브 퀘스트 목록 — 새로 들어온 규제품목·방해 보임, Hot Wheels 줄과 목표에 "위치 정보 없음(위키 참고)" 표시(reserve-hot-wheels.png). 확인 중 실수로 누른 Hot Wheels "받음"은 "받음 취소"로 되돌리고 맵을 팩토리로 돌려 놓음.
- 검증: tsc, vitest 712 통과, lint, build 통과.

### 검토 워커(Claude, cc8cc16) 결과와 조치
- [높음, 고침] 본문 "(Excluding Factory)"를 맵으로 읽어 생존가의 길 - 지브치크·수리부엉이가 7개 맵에서 빠지고 팩토리에만 들어감 → parseObjectiveMaps가 부정 문맥(excluding·except·other than·not on/in/at·besides·apart from·outside of, 같은 문장 조각 안)의 맵을 넣지 않음. 시험 추가. 재실행 결과 바뀐 퀘스트는 이 2개뿐(완전히 다름 4→2, 위키 없음 163→165 → dev로 대신).
- [중간, 사용자 확인 필요] 퍼니셔 - 파트 6: 위키 상자 없음, 본문만으로 [GZ·등대·리저브·쇼어라인·랩]. "아무 보스 처치" 목표의 dev 맵(13개)이 사라져 커스텀·우드·인터체인지·팩토리 목록에서 빠짐. 규칙(위키 기준)대로 두고 보고함.
- [중간, 주석으로 처리] 위키 기준 해시 시험은 git 무시 파일(public/data/quest-locations.json)을 읽음 → 파일이 없으면 건너뛰고, build:locations 재실행으로 위키 값이 바뀌면 코드 그대로여도 해시가 바뀐다는 것을 시험 주석에 적음. tarkov.dev 기준 해시 시험은 그대로라 대체 동작 회귀는 계속 막힘.
- [낮음, 고침] 경계 시험 추가: 좌표 없는 옮긴 목표(위치 정보 없음 아님), 변형 맵 목표(옮기지 않음), 위키 Any 퀘스트의 다른 맵 목표(옮기지 않음), 이 맵 목표 0개 퀘스트, 원본 진영 전달.
- [낮음, 고침] loadQuestMaps가 지역 표에 없는 맵 id를 경고하고 뺌(맵이 안 남으면 dev로).
- 참고(규칙상 결과): Job for a Patriot은 dev 목표 문구가 "등대·커스텀·리저브"인데 위키 맵 [GZ·쇼어라인·스오타]에 옮긴 목표(좌표 없음 → 가는 길에)로 보임. 위키 Any(Wounded Beast)는 지역 분류만 아무지역(quest-regions.json은 지금 화면에서 읽지 않음).

### 고친 뒤 최종 수치(앞 절 표를 대신함)
| 맵 | 퀘스트 | 새로 | 빠짐 | 위치 정보 없음 퀘스트(목표) | 루트 후보에서 빠진 목표 | 이 맵 목표 없음 |
|---|---|---|---|---|---|---|
| 쇼어라인 | 79→77 | 3 | 5 | 1(1) | 0 | 0 |
| 커스텀 | 81→76 | 1 | 6 | 0 | 1 | 1 |
| 우드 | 79→82 | 7 | 4 | 0 | 0 | 1 |
| 리저브 | 64→64 | 2 | 2 | 1(1) | 0 | 0 |
| 등대 | 67→63 | 1 | 5 | 0 | 0 | 0 |
| 인터체인지 | 43→42 | 3 | 4 | 0 | 0 | 2 |
| 팩토리 | 42→40 | 2 | 4 | 0 | 0 | 0 |
| 그라운드 제로 | 30→32 | 2 | 0 | 0 | 0 | 0 |
- 관계: 같음 304 · 좁음 13 · 넓음 8 · 겹침 0 · 완전히 다름 2 · 아무 지역 11 · 위키 없음 165.
- 해시(이전 → 최종): quests.json 8맵 모두 바뀜 — customs →2541a81fe076edc0, shoreline →2b6047b88bf9363e, woods →9a3cf28fb5bc2096, reserve →bc781fb9b2214bb0, lighthouse →2883dc021b351ed0, interchange →1bbacfa5c7c14c60, factory →6b68c71c9c21b4a1, ground-zero →c32aedcea7b30a8b. distance-matrix.bin은 커스텀만 →05b5479bb6192f6b, cost-grid.bin 8맵 같음. quest-regions →18097635785e03e4. customs·shoreline 위키 기준 시험 해시 갱신.
- 루트 검사(route-check2.log): 8맵 막힌 칸 0. 도달 불가는 위치 정보 없음 2(공세적 정찰, Hot Wheels) + 기존 Train Depot 4.
- 검증: tsc, vitest 719 통과, lint, build 통과.

### 손 표로 위치 지정 (사용자 사실 2026-11-16): 공세적 정찰·Hot Wheels
- 원인 확인(스크립트): Hot Wheels 첫 목표(673f507029…)와 Let's Try Again 목표는 "위치 정보 없음"이 아니었다. 리저브 zone Btr_wheels(100.4, -6.3, 27.7)가 지도 안 지상 후보(179·180)로 들어 있었다(우리 코드 버그 아님). 다만 White Pawn(-104, 93)에서 약 214 m 떨어져 사용자 사실(White Pawn 차고)과 맞지 않았다. 리저브 "위치 정보 없음 1(1)"은 Hot Wheels 두 번째 목표(673f5065…, 커스텀 zone 19개, 위키 맵 아님 → 리저브에서는 옮긴 목표)였다.
- 공세적 정찰(67dbe0f5…)은 dev visit 목표가 미궁 맵 zone이라 쇼어라인 좌표가 없었다(옮긴 목표 → 위치 정보 없음).
- 구현: src/maps/quest-overrides.ts의 QUEST_OBJECTIVE_OVERRIDES(퀘스트 id·목표 id·맵·위치[게임 좌표|트랜짓 id|라벨]·층·출처·근사). buildMapData가 위키 기준 규칙·dev 좌표보다 먼저 적용(후보는 그 위치 하나, 옵션 overrides로 비울 수 있음). Objective.approximate → 퀘스트 목록·미션 카드에 "근사 위치".
  - 공세적 정찰: 쇼어라인 트랜짓 43(Transit to Labyrinth, -195.13/-9.83/-82.93), 층 지하. 루트 후보.
  - Hot Wheels 둘: 리저브 White Pawn 라벨 위치, 지상, 근사 위치. 루트 후보.
  - 남음: Hot Wheels 두 번째 목표는 사용자 지시대로 커스텀 루트 후보에서 빠지고, 리저브에서는 위치 정보 없음(도달 불가 1) 그대로.
- build:locations 문서 "앱 반영 영향": 쇼라 위치 정보 없음 1(1)→0, 리저브 1(1) 유지, 쇼라·리저브 절에 "손 표로 위치 지정" 3줄. "이전"은 손 표 없는 dev 기준.
- 기준 해시 갱신 이유: 손 표 적용으로 shoreline(공세적 정찰 후보 추가)·reserve(Hot Wheels 두 후보 위치 이동) quests.json과 reserve distance-matrix가 바뀜. 시험은 손 표를 넘기지 않아(기본 표) 해시가 바뀌면 아래 검증에서 확인.
- 루트 검사(route-check3.log): 8맵 막힌 칸 0. 도달 불가는 우드 Train Depot 4(기존)와 리저브 Hot Wheels 두 번째 목표 1. 쇼어라인 도달 불가 0.
- 검증: tsc, vitest 725 통과, lint, build 통과. 쇼어라인 위키 기준 해시 2b6047b88bf9363e → 1aa62add87cf31e4(공세적 정찰 후보 추가, 위 이유). 개발 서버 http://localhost:5174.
