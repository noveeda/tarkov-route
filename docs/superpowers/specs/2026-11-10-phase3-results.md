# 3단계 미션 카드 결과

- 확인일: 2026-11-10
- 대상: 쇼어라인, 브랜치 `noveeda/phase3-mission-cards` (커밋 `0a05e71` 기준)
- 계획: `docs/superpowers/plans/2026-11-10-phase3-mission-hover-cards.md`
- 상태: 구현·자동 검사·브라우저 확인·검토 반영 완료, **사용자 검증 대기**

## 만든 것

- **`npm run build:guides`** (`build:data` 끝에 붙음):
  - 위키 `api.php`만 써서 받는다. 요청은 1.1초에 한 번이고, User-Agent `tarkov-route/0.3 (personal quest-route tool)`를 붙이며, 캐시는 `data/raw/wiki/`에 두고 `--refresh`로 다시 받는다.
  - route 미션이 있는 퀘스트마다 Guide 섹션의 설명 글과 갤러리 사진 주소를 받아 `public/data/shoreline/guides.json`을 만든다.
  - 사진 파일은 받지 않는다. `https://static.wikia.nocookie.net/` 주소만 저장한다.
- **미션 카드**:
  - 지도의 미션 마커(루트 전 후보, 정류장, 흐린 다른 후보)에 마우스를 올리면 카드가 뜨고, 클릭하면 고정된다.
  - 고정은 닫기 버튼, Esc, 지도 빈 곳 클릭으로 풀리고, 다른 미션 마커를 클릭하면 그 마커의 카드로 바뀐다.
- **직접 찍은 사진 우선**: `public/guides/shoreline/<미션 id>-<n>.webp|png|jpg`를 넣고 `npm run build:guides`를 돌리면 그 미션 사진 맨 앞에 들어간다. 출처 줄은 `직접 촬영 · Escape from Tarkov © Battlestate Games`다.
- **출처 표시**: 지도 하단 출처에 `Escape from Tarkov © Battlestate Games`를 추가했다.

## 매칭 통계 (2026-11-10 위키)

| 항목 | 값 |
|---|---|
| 대상 퀘스트(route 미션 있음) | 42개, 위키 페이지 42개 모두 찾음 |
| 사진 | 165장 (쇼어라인 부분만 남긴 뒤). 직접 촬영 0장 |
| 미션 | 82개: 정확 64개(78%), 대체("이 퀘스트의 사진") 18개 |
| 수동 표(`src/maps/shoreline-guides.ts`) | 26개 미션, 위키 파일 이름으로 지정 |

### 계획과 다르게 정한 것

- **수동 표로 고친 미션**: 계획의 "개수 일치" 규칙은 갤러리 순서와 미션 순서가 다른 퀘스트에서 틀린 사진을 짝지었다. Colleagues, Eagle Eye, Nostalgia, Needle in a Haystack이 그랬고, 수동 표로 고쳤다. 대체로 끝나던 Fishing Gear, Wet Job 2·3, I Need More Power, Tarkov-Style Diplomacy, Small Business 3도 수동 표로 정확하게 바꿨다.
- **위키 갤러리가 바뀐 경우**: 수동 표의 파일이 갤러리에서 사라지면 빌드가 경고하고, 그 미션은 자동 규칙으로 돌아간다. 엉뚱한 사진을 정확 매칭으로 보여 주지 않기 위해서다.
- **여러 맵을 다루는 퀘스트**: Guide에 맵별 소제목(`===[[Woods]]===` 등)이 있으면 쇼어라인 부분만 남긴다. Is This a Reference?는 이것으로 68장에서 6장이 됐다.
- **서수 규칙 확장**: 캡션의 서수 낱말도 본다("The first UN truck"). 이것으로 Humanitarian Supplies가 정확 매칭이 됐다.

### 대체로 끝난 미션 (수동 표로 보정할 후보)

이 가운데 대부분은 route 미션이 하나뿐인 퀘스트다. 그 경우 보여 주는 사진이 모두 그 미션의 사진이므로, "이 퀘스트의 사진" 표시만 붙을 뿐 엉뚱한 사진은 아니다.

| 퀘스트 | 미션 | 사진 수 |
|---|---|---|
| The Cult | 실종된 정보원 찾기 | 5 |
| Thirsty - Echo | Locate any information about Thirsty / Obtain the information in Thirsty's hideout | 6 |
| Serious Allegations | 옛 집의 하드 드라이브 (스폰 13곳) | 15 |
| 화물 X - 파트 3 | 테라그룹이 숨긴 화물 찾기 | 3 |
| 청부살인 - 파트 4 | 리조트 세입자 목록 입수 | 4 |
| 이거 혹시 패러디인가? | 뒤집힌 의자 / 화장실에 Wi-Fi 카메라 (캡션 없음) | 6 |
| 청부살인 - 파트 5 | 아르티옴의 일에 대한 정보 입수 | 3 |
| Master Key | 폐쇄 구역 열쇠 획득 | 3 |
| Vitamins | Locate the chemical container on **Factory** (아래 남은 문제 참고) | 2 |
| 화학자의 옷장 | 세니타의 사무실 찾기 | 1 |
| 요충지 탈환 | 스캐브 기지의 PMC 처치 (커스텀·쇼어라인·우즈) | 3 |
| 긴 도로 | 해안·큰길의 스캐브 처치 (등대·쇼어라인) | 2 |
| No Swiping | 밀수꾼 기지 처치 (쇼어라인·인터체인지) | 2 |
| Forge a Friendship | 프라퍼의 화물 (스폰 5곳) | 7 |
| 숨겨진 내막 | 크노소스 단서 / 시설 입구 | 3 |

## 브라우저 확인 (Orca 내장 브라우저, `http://localhost:5174/`, 1600×1000)

| 항목 | 결과 |
|---|---|
| 의료 개인 정보 보호 - 파트 1: 구급차 미션 4개 | 각기 다른 사진(Ambulance 1~4)과 캡션 |
| 짝을 못 찾은 퀘스트(Thirsty - Echo) | "이 퀘스트의 사진" 표시, 썸네일 6장, 위치 지도가 먼저 |
| 루트 정류장 카드 | 정류장 번호(01, 03, 04), 층(지상·지하), 사진 |
| 고정·해제 | 클릭 고정, 마우스를 떼도 유지. Esc, 지도 빈 곳 클릭, 닫기 버튼으로 해제. 다른 마커를 클릭하면 바뀜 |
| 썸네일·더 보기 | 썸네일 클릭으로 큰 사진과 캡션이 바뀜. "더 보기"↔"접기" |
| 사진 실패 | 불러오지 못하면 "사진을 불러오지 못했습니다" |
| 카드 위치 | 마커 반대쪽에 뜬다. 카드가 커져도(사진 교체, 더 보기) 지도 칸 안으로 다시 맞춘다 |
| 번역 준비 | 캡션·가이드 글에 `lang="en"`, 정류장 번호·층에 `translate="no"`. 카드 컨테이너는 늘 DOM에 있다 |
| 콘솔 오류 | 없음 |

캡처는 `data/raw/captures/`에 있다(git에 넣지 않음):
- `phase3-hcp1-ambulance1.png`
- `phase3-route-stop4-fallback.png`
- `phase3-route-stop3-pinned.png`
- `phase3-photo-fail.png`

위키 사진이 찍혀 있어서 "사진을 다시 저장하거나 올리지 않는다"(설계 5.5)에 맞춰 저장소 밖에 둔다.

## 사용자가 확인할 것

1. **크롬 번역**: Orca 내장 브라우저에는 구글 번역이 없어서 실제로 확인하지 못했다. 크롬에서 개발 서버를 열고 페이지 번역을 켠 뒤 다음을 본다.
   - 카드를 고정했을 때 캡션과 가이드 글이 번역되는지
   - 다른 마커로 바꿨을 때 새 내용도 번역되는지
2. **카드 모양**: 내용 순서와 크기가 괜찮은지. 지금 순서는 큰 사진, 캡션, 출처, 썸네일, "이 퀘스트의 사진", 가이드 글이다.
3. **수동 표**: 대체 목록에서 고칠 미션이 있는지.

## 남은 문제 (검토에서 미룬 작은 지적 포함)

- **캡션 표기**: `#1:`로 시작하는 캡션이 `- 1:`로 보인다(Rigged Game).
- **문단으로 맵을 나눈 퀘스트**: "On [[Woods]] … On [[Shoreline]] …"처럼 소제목 없이 맵을 나눈 퀘스트는 다른 맵 사진이 남는다(Viewer, Proper Comeback, 요충지 탈환, 긴 도로, No Swiping). 대체일 때는 "이 퀘스트의 사진"으로 표시된다.
- **좁은 화면**: 지도 칸이 좁고 카드가 매우 길면 두 방향 모두 잘라 맞추게 되어, 카드가 마우스를 올린 마커를 가릴 수 있다.
- **사라진 마커의 카드**: 고정한 카드가 그 마커가 사라진 뒤에도 남는다(퀘스트 선택 해제, 레이드 종료 뒤). Esc로 닫힌다.
- **잘못된 형식의 guides.json**: JSON 형식은 맞지만 구조가 다르면 마우스를 올릴 때 앱이 멈춘다. 지금 빌드가 만드는 파일에서는 생기지 않는다.
- **느린 위키 CDN**: CDN이 응답 없이 오래 걸리면 사진 칸이 빈 채로 있다. 화면은 막지 않는다.
- **카드 안 스크롤**: 카드 안에 세로 스크롤바가 생기면 사진(폭 320px 고정) 때문에 가로 스크롤이 생길 수 있다. "더 보기" 버튼은 150자를 기준으로 어림해서 띄운다.
- **겹친 마커**: 겹친 마커는 위에 그려진 것만 마우스를 받는다.
  - 터널 탈출구 표지가 구급차 2 마커를 덮는다. 확대하면 닿는다.
  - 한 지점을 여러 미션이 같이 쓰면 먼저 나온 미션의 카드만 뜬다. 합친 정류장("3·4")은 다음(없으면 첫) 정류장의 카드를 연다.
- **2단계 데이터 문제**: Vitamins의 Factory 미션("Locate the chemical container on Factory")이 쇼어라인 route 미션으로 들어가 있다. 따로 확인이 필요하다.

## 퀘스트 지역 분류

- 확인일: 2026-11-11 (원본 `data/raw/json/tasks.json`, 퀘스트 503개)
- **`npm run build:regions`** (`scripts/build-quest-regions.ts`, `build:data`에서 `build:quests` 다음): `build:quests`가 받아 둔 원본을 읽어 `public/data/quest-regions.json`을 만든다.
  - 모양: `{ builtAt, regions: [{ key, label, normalizedNames, tasks: [{ id, name, trader, minPlayerLevel }] }] }`. 이름은 한국어(없으면 영어), 트레이더도 한국어 이름이다.
  - 지역 안의 순서는 최소 레벨, 다음 이름, 다음 id다.
- **규칙**: 퀘스트는 `task.map`의 지역과 목표들(`objectives[].maps`)의 모든 지역에 들어간다. 둘 다 없으면 아무지역이다. 여러 지역에 들어갈 수 있고, 503개 가운데 91개가 두 지역 이상이다.
- **지역 표**: `REGIONS`(스크립트 안). 사용자 목록에 없던 미궁(`the-labyrinth`)과 쇄빙선(`icebreaker`)은 터미널 뒤, 아무지역 앞에 덧붙였다. `maps.json`에 표에 없는 맵이 생기거나 퀘스트가 `maps.json`에 없는 맵을 가리키면 빌드가 멈춘다.
- **Vitamins**: 쇼어라인 퀘스트 목록에서는 뺐지만(아래) 지역 분류에서는 빼지 않는다. 그래서 쇼라는 80개이고 쇼어라인 `quests.json`은 79개다.

| 지역 | 맵 (normalizedName) | 퀘스트 수 |
|---|---|---|
| 그라운드 제로 | ground-zero, ground-zero-21, ground-zero-tutorial | 42 |
| 랩 | the-lab, the-lab-dark, infected-lab | 25 |
| 커스텀 | customs | 81 |
| 스오타 | streets-of-tarkov | 79 |
| 인터체인지 | interchange | 43 |
| 리저브 | reserve | 64 |
| 팩토리 | factory, night-factory, infected-factory | 45 |
| 우드 | woods | 79 |
| 등대 | lighthouse | 67 |
| 쇼라 | shoreline | 80 |
| 터미널 | terminal | 0 |
| 미궁 | the-labyrinth | 9 |
| 쇄빙선 | icebreaker | 20 |
| 아무지역 | (맵 없음) | 156 |

터미널은 지금 원본에 퀘스트가 하나도 없다. 합계가 503보다 큰 것은 여러 지역에 든 퀘스트 때문이다.
