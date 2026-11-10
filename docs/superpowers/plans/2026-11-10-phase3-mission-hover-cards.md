# 3단계: 미션 호버 카드(장소 사진과 가이드) — 구현 계획

> **For agentic workers:** 이 계획은 Orca 하위 워크트리 에이전트가 서브에이전트 없이 직접 따라간다(superpowers:executing-plans). 구현을 마치면 같은 워크트리에서 `orca orchestration worker-start --worktree current --agent claude`로 검토 워커(보고만 함)를 띄우고, 지적을 고친 뒤 워크트리 코멘트를 갱신한다(저장소 `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 지도에서 미션 마커(루트 정류장, 루트 전 미션 후보)에 마우스를 올리면, 그 미션을 하는 장소의 위키 사진, 캡션, 가이드 설명, 출처가 카드로 뜨게 한다. 클릭하면 카드가 고정된다.

**Architecture:**
- **빌드 시점**: MediaWiki API로 쇼어라인 퀘스트 페이지마다 Guide 섹션의 설명 글과 갤러리(파일명, 캡션)를 받는다. 이어서 이미지 썸네일 주소를 받고, 미션별로 사진을 짝지은 `guides.json`을 만든다.
- **실행 시점**: 사진은 사용자 브라우저가 위키 CDN에서 직접 불러온다(우리 서버에 다시 올리지 않음).
- **화면**: 카드는 지도 칸 안의 React 오버레이로 그린다.

**Tech Stack:** 기존과 같다(Vite, React, TypeScript, Vitest, Leaflet, tsx). 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` 2장 6번, 5.3, 5.5, 7장(호버 카드), 9장 3단계

## 전제(2단계 결과)

- `main`에 2단계가 병합된 상태에서 시작한다. 2단계의 상태는 다음과 같다.
  - 데이터: `public/data/shoreline/quests.json`(`MapData`)이 있다. 퀘스트마다 `wikiLink`가 있고, 미션은 `Objective`(id, description(한국어), candidates)다.
  - 화면: `src/app/MapView.tsx`가 미션 후보 마커(점 박힌 사각형)와 루트 정류장 마커(번호 사각형)를 그린다.
  - 용어: 화면 문구는 "목표" 대신 "미션"을 쓴다.
- 2026-11-10에 확인한 사실은 다음과 같다.
  - 위키 API `https://escapefromtarkov.fandom.com/api.php`의 `action=parse&prop=wikitext`로 퀘스트 페이지 원문을 받을 수 있다.
  - Guide 섹션에는 설명 문단과 `<gallery>`가 있다. `<gallery>`의 각 줄은 `File:이름|캡션` 형식이다.
  - 첫 사진은 대개 위치를 표시한 지도이고(예: "Ambulance locations marked on map"), 그 뒤로 지점별 사진이 미션 순서대로 온다(예: "Ambulance 3 at the health resort").
  - `prop=imageinfo&iiurlwidth=480`으로 썸네일 주소(`static.wikia.nocookie.net`)를 받을 수 있다.
  - 그 썸네일은 앱 페이지에서 일반 `<img>`로 불러올 때 표시된다(400×225 확인). 단 `referrerpolicy="no-referrer"`를 주면 실패하므로 그 속성은 쓰지 않는다.
  - 위키 이미지 CDN을 서버에서 직접 받으면 봇 차단이 걸린다. 이 차단을 우회하지 않는다. 사진 파일은 빌드에서 받지 않고 주소만 저장한다.

## Global Constraints

- **위키 접근**: `api.php`만 쓴다. robots.txt가 `/api.php?action=`을 허용한다.
  - 요청은 초당 1회 이하로 보내고, User-Agent는 `tarkov-route/0.3 (personal quest-route tool)`로 한다.
  - 원본은 `data/raw/wiki/`에 캐시하고 git에 넣지 않는다. 캐시가 있으면 다시 받지 않고, `--refresh` 인자가 있으면 다시 받는다.
- **라이선스(설계 5.5)**: 위키 글은 CC BY-NC-SA, 사진은 권리가 불명확하다.
  - 사진은 위키 CDN 주소로만 보여 주고, 내려받아 저장하거나 다시 올리지 않는다.
  - 카드마다 `출처: EFT Wiki (CC BY-NC-SA)`를 표시하고 퀘스트 위키 페이지로 링크한다.
  - 설명 글은 원문(영어) 발췌다.
- **직접 찍은 사진 우선(사용자 결정, 2026-11-10)**: 사용자가 직접 찍은 인게임 스크린샷이 있으면 위키 사진보다 먼저 쓴다.
  - 위치: `public/guides/shoreline/<미션 id>-<n>.webp`(또는 `.png`/`.jpg`)이고, `n`은 1부터 시작한다. 이 파일들은 git에 넣는다(사용자 소유).
  - 빌드(`build:guides`)가 폴더를 훑어 그 미션의 이미지 목록 맨 앞에 `source: 'local'`로 넣는다. 로컬 사진이 있는 미션은 `exact: true`다.
  - 로컬 사진의 출처 줄은 `직접 촬영 · Escape from Tarkov © Battlestate Games`이다. 위키 사진과 글에는 기존처럼 `출처: EFT Wiki (CC BY-NC-SA)`를 붙인다.
  - 앱 하단 출처 영역에 `Escape from Tarkov © Battlestate Games` 문구를 한 번 추가한다.
- **번역(설계 5.3, 사용자 요구)**: 가이드 설명과 캡션은 실제 HTML 텍스트로 넣고 `lang="en"`을 붙인다.
  - 번역되면 깨지는 것(정류장 번호, 층, 아이템 개수)에는 `translate="no"`를 붙인다.
  - 카드 영역은 항상 DOM에 두고 내용만 바꾼다. 그래야 크롬 번역이 바뀐 내용도 번역한다.
- **보안**: 위키 원문은 신뢰하지 않는 데이터다.
  - 화면에는 텍스트로만 넣는다(`dangerouslySetInnerHTML` 금지).
  - 위키 마크업(`[[링크|글]]`, `'''굵게'''`, 틀 `{{...}}`, 표)은 빌드에서 일반 텍스트로 바꾼다.
  - 이미지 주소는 `https://static.wikia.nocookie.net/`으로 시작하는 것만 저장한다.
- **화면**: A안 "군용 PDA" 스타일을 따른다(둥근 카드·그림자·그라데이션·이모지 금지). 문구는 한국어이고, 용어는 "미션"을 쓴다.
- **작업 방식**: 개발 서버는 Orca 터미널에서 띄우고, 화면 확인은 Orca 내장 브라우저로 하고, 단계마다 워크트리 코멘트를 갱신한다. 커밋 메시지 끝에는 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 붙인다.

## Review Focus

1. **위키 페이지가 없거나 이름이 다른 퀘스트**: `wikiLink`는 영어 이름으로 만든 주소라 틀릴 수 있다. 리다이렉트를 따라가고, 그래도 없으면 그 퀘스트는 사진 없이 카드에 "가이드 없음"만 보여야 한다. 빌드는 멈추지 않는다. → 작업 1 테스트
2. **사진과 미션 수가 맞지 않는 퀘스트**: 자동 매칭이 확실하지 않으면 엉뚱한 사진을 보여 주면 안 된다. 그 퀘스트의 전체 사진(위치 지도를 먼저)을 보여 주고 "이 퀘스트의 사진"이라고 표시한다. → 작업 2 테스트
3. **사진을 불러오지 못하는 경우**: 위키 CDN이 막히거나 느리면 카드가 깨진 이미지가 아니라 "사진을 불러오지 못했습니다"를 보여 준다. 레이드 중 화면을 막지 않는다. → 작업 4
4. **카드가 경로·마커를 가리는 경우**: 카드는 마커 반대쪽(지도 가장자리 쪽)에 뜨고 지도 칸 밖으로 넘치지 않는다. 고정 해제(닫기 버튼, Esc, 다른 마커 클릭)가 확실히 된다. → 작업 4 도우미 테스트
5. **위키 원문에 마크업이나 스크립트 조각이 섞인 경우**: 화면에는 텍스트만 나오고 HTML이 실행되지 않는다. → 작업 1 테스트

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `scripts/build-wiki-guides.ts` | 위키 원문·이미지 정보 받기, 캐시, Guide 섹션 파싱, 매칭, `guides.json` 생성 |
| `src/maps/shoreline-guides.ts` | 자동 매칭을 덮어쓰는 수동 매핑 표(미션 id → 사진 순번) |
| `src/data/types.ts` | `GuideData`, `QuestGuide`, `GuideImage` 타입 추가 |
| `src/engine/questWorkerCore.ts` | `guides.json`을 함께 불러오기(없거나 실패해도 앱은 동작) |
| `src/app/guideCard.ts` | 카드 내용·위치를 정하는 순수 도우미 |
| `src/app/GuideCard.tsx`, `app.css` | 카드 화면 |
| `src/app/MapView.tsx` | 미션 마커 호버/클릭 → 카드 열기·고정 |

---

### 작업 1: 위키 가이드 수집과 파싱

**Files:** Create `scripts/build-wiki-guides.ts`, fixture `tests/fixtures/wiki/` (실제 응답 형식의 작은 JSON). Modify `package.json` (`"build:guides": "tsx scripts/build-wiki-guides.ts"`, `build:data` 끝에 추가). Test `tests/scripts/build-wiki-guides.test.ts`.

**Produces:**
```ts
export type GuideImage = { source: 'local' | 'wiki'; file: string; thumb: string; width: number; height: number; caption: string; isOverview: boolean };
// local: thumb는 '/guides/shoreline/<파일>' 상대 주소, width/height는 파일에서 읽거나 0, caption은 ''.
export type QuestGuide = { taskId: string; pageTitle: string; pageUrl: string; text: string; images: GuideImage[] };
export type GuideData = { builtAt: string; quests: Record<string, QuestGuide>; objectiveImages: Record<string, { images: number[]; exact: boolean }> };
export function parseGuideSection(wikitext: string): { text: string; gallery: Array<{ file: string; caption: string }> };
export function wikiTextToPlain(s: string): string;
```

규칙:
- **대상 퀘스트**: `quests.json`에서 route 미션이 하나 이상 있는 퀘스트만 처리한다.
- **페이지 이름**: `wikiLink`의 마지막 경로를 디코드해서 쓰고, `redirects=1`로 리다이렉트를 따라간다.
- **Guide 섹션**: `==Guide==`부터 다음 `==` 제목까지다. 표(`{| … |}`)는 버린다. 설명 문단은 `wikiTextToPlain`으로 바꾸고 최대 1,200자로 자른다. 갤러리 줄은 `File:이름|캡션` 형식에서 뽑는다.
- **겉보기 지도 사진**: 캡션이 `/\b(map|marked|locations?)\b/i`에 맞으면 `isOverview: true`로 둔다.
- **썸네일**: `prop=imageinfo&iiprop=url|size&iiurlwidth=480`으로 파일 50개씩 묶어 요청한다. 주소가 `https://static.wikia.nocookie.net/`으로 시작하지 않으면 버린다.

- [ ] **Step 1:** 실패하는 테스트를 쓴다.
  - Health Care Privacy - Part 1 원문 조각(위 확인 내용)으로 `parseGuideSection`을 돌리면 갤러리 5개가 나오고, 첫 사진은 `isOverview`이고, 설명 문단은 표 없이 나와야 한다.
  - `wikiTextToPlain("[[MS2000 Marker]] at '''Tunnel''' {{tpl}} <script>x</script>")`는 `"MS2000 Marker at Tunnel x"` 같은 텍스트만 돌려줘야 한다. 꺾쇠 태그는 모두 제거한다.
  - 페이지가 없는 경우(API의 `missing`)에는 그 퀘스트를 건너뛰고 경고를 출력해야 한다.
  - CDN이 아닌 썸네일 주소는 버려야 한다.
- [ ] **Step 2:** 테스트가 실패하는지 확인한다(`npx vitest run tests/scripts/build-wiki-guides.test.ts`).
- [ ] **Step 3:** 구현한다. `main`은 다음을 한다.
  1. 캐시를 쓰거나, 초당 1회로 받는다.
  2. 파싱, 썸네일 조회, 작업 2의 매칭을 거쳐 `public/data/shoreline/guides.json`을 쓴다.
  3. 페이지를 찾은 퀘스트 수, 사진 수, 매칭 결과(정확/대체)를 출력한다.
- [ ] **Step 4:** 테스트가 통과하는지 확인한다.
- [ ] **Step 5:** 실제로 실행한다(`npm run build:guides`). 결과 숫자를 보고서에 적는다.
- [ ] **Step 6:** 커밋한다.

### 작업 2: 미션 ↔ 사진 매칭

**Files:** Modify `scripts/build-wiki-guides.ts` (`matchObjectiveImages` export). Create `src/maps/shoreline-guides.ts`. Test에 추가한다.

**Produces:**
```ts
export function matchObjectiveImages(routeObjectives: Array<{ id: string; descriptionEn: string }>, images: GuideImage[]): Record<string, { images: number[]; exact: boolean }>;
export const SHORELINE_GUIDE_OVERRIDES: Record<string, number[]>; // 미션 id → images 순번(수동 보정)
```

규칙(순서대로 적용, 처음 맞는 규칙 사용):
0. **로컬 사진**: `public/guides/shoreline/<미션 id>-*.webp|png|jpg`가 있으면 그 사진들을 맨 앞에 둔다(`source: 'local'`). 그다음 아래 규칙으로 고른 위키 사진을 뒤에 붙이고, `exact: true`로 둔다. 테스트에서 로컬 폴더는 인자로 받은 경로를 쓴다.
1. **수동 표**: `SHORELINE_GUIDE_OVERRIDES`에 있으면 그대로 쓰고 `exact: true`로 둔다.
2. **개수 일치**: 지도 사진을 뺀 사진 수와 퀘스트의 route 미션 수가 같으면 순서대로 짝짓고 `exact: true`로 둔다. route 미션 순서는 원본 퀘스트의 미션 순서다.
3. **서수·번호 일치**: 미션 영어 설명의 서수(first, second, third, fourth, fifth …)나 번호와 캡션의 숫자(`1`~`9`, `#1`)가 맞으면 그 사진을 쓰고 `exact: true`로 둔다. 영어 설명은 `tasks_en` 사전에서 가져온다(`data/raw/json`에 있음).
4. **대체**: 위 규칙이 모두 안 맞으면 그 퀘스트의 모든 사진(지도 사진을 먼저)을 쓰고 `exact: false`로 둔다.

- [ ] **Step 1:** 실패하는 테스트를 쓴다.
  - 사진 4장 + 지도 1장, 미션 4개 → 순서대로 짝지어지고 `exact`이어야 한다.
  - 사진 2장, 미션 3개 → 대체가 되고 `exact: false`이며, 지도 사진이 먼저 와야 한다.
  - "fourth ambulance"와 캡션 "Ambulance 4 at the cottages"는 서수 일치로 짝지어져야 한다.
  - 수동 표가 있으면 그것이 우선해야 한다.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 확인
- [ ] **Step 5:** `npm run build:guides`를 다시 실행하고, 정확 매칭 비율을 보고서에 적는다. 대체로 끝난 미션 목록도 적는다(나중에 수동 표로 보정할 대상).
- [ ] **Step 6:** 커밋한다.

### 작업 3: 앱에서 가이드 데이터 불러오기

**Files:** Modify `src/data/types.ts`, `src/engine/questWorkerCore.ts` (+ 테스트).

- **불러오기**: `loadData`가 `guides.json`도 받는다. 없거나(404) 파싱에 실패해도 앱은 정상 동작해야 한다. 그때 `guides`는 `null`이고, 콘솔에 한 번 경고를 남긴다. `ready` 메시지에 `guides`를 담는다.
- **테스트**: 받기에 성공한 경우, 404, 깨진 JSON 세 경우를 테스트한다.

- [ ] 테스트 → 실패 확인 → 구현 → 통과 확인 → 커밋

### 작업 4: 미션 카드 화면

**Files:** Create `src/app/guideCard.ts`(순수 도우미 + 테스트 `tests/app/guideCard.test.ts`), `src/app/GuideCard.tsx`. Modify `src/app/MapView.tsx`, `src/app/app.css`.

**Produces:**
```ts
export type CardContent = { title: string; missionKo: string; floor: string; stopNo: number | null; images: GuideImage[]; exact: boolean; text: string; pageUrl: string | null };
export function cardContent(objectiveId: string, guides: GuideData | null, index: DataIndex, route: QuestRoute | null): CardContent;
export function cardPlacement(marker: { x: number; y: number }, box: { w: number; h: number }, card: { w: number; h: number }): { left: number; top: number };
```

화면 요구사항:
- **열기**: 미션 마커(루트 전 미션 후보, 루트 정류장, 흐린 다른 후보)에 마우스를 올리면 카드가 열린다. 마우스를 떼면 0.3초 뒤에 닫히는데, 카드 위로 옮기면 닫히지 않는다. 마커를 클릭하면 고정된다. 고정은 닫기 버튼, Esc, 지도 빈 곳 클릭으로 풀리고, 다른 미션 마커를 클릭하면 그 마커로 바뀐다.
- **내용**: 위에서부터 다음 순서로 둔다.
  1. 정류장 번호(있으면), 미션 설명(한국어), 층
  2. 큰 사진 1장(폭 320px)
  3. 사진이 여러 장이면 아래 썸네일 줄. 썸네일을 클릭하면 큰 사진이 바뀐다.
  4. 캡션(`lang="en"`)
  5. `exact: false`면 "이 퀘스트의 사진" 표시
  6. 가이드 원문(`lang="en"`). 기본은 3줄로 접혀 있고 "더 보기"로 펼친다.
  7. 출처 줄: 보고 있는 사진이 로컬이면 `직접 촬영 · Escape from Tarkov © Battlestate Games`, 위키면 `출처: EFT Wiki (CC BY-NC-SA)` 링크(새 탭). 가이드 원문 옆에는 항상 위키 출처를 붙인다.
- **사진**: `<img loading="lazy">`로 넣고 `referrerpolicy`는 지정하지 않는다. 불러오기에 실패하면 "사진을 불러오지 못했습니다"를 보여 준다. 가이드가 없으면 "위키 가이드 없음"을 보여 준다.
- **위치(`cardPlacement`)**: 카드는 마커 반대쪽에 뜬다. 마커가 지도 오른쪽 절반에 있으면 왼쪽에, 위쪽 절반에 있으면 아래쪽에 뜬다. 지도 칸 밖으로 나가지 않게 잘라 맞춘다.
- **번역**: 카드 컨테이너는 항상 DOM에 두고(닫혀 있을 때는 숨김) 내용만 바꾼다. 번호, 층, 개수에는 `translate="no"`를 붙인다.
- **스타일**: PDA 스타일을 따른다. 바탕 `#121110`, 앰버 테두리 1px, 각진 모서리, 그림자 없음.

- [ ] **Step 1:** `cardContent` / `cardPlacement` 테스트를 쓴다.
  - 가이드 없음, 정확 매칭, 대체, 정류장 번호 표시를 확인한다.
  - 네 귀퉁이 마커에서 카드가 지도 안에 남는지 확인한다.
- [ ] **Step 2~4:** 실패 확인 → 구현 → 통과 확인
- [ ] **Step 5:** 검사를 실행한다. `npx tsc -b && npm test && npm run lint && npm run build`
- [ ] **Step 6:** 커밋한다.

### 작업 5: 검증, 검토, 보고

- [ ] **Step 1:** `npm run build:data`를 실행한다(가이드 포함). Orca 터미널에서 개발 서버를 띄우고, Orca 내장 브라우저에서 확인한다.
  - 의료 개인 정보 보호 - 파트 1: 구급차 미션 4개에 각기 다른 사진이 떠야 한다.
  - 사진 짝을 맞추지 못한 퀘스트 하나: "이 퀘스트의 사진"이 표시돼야 한다.
  - 카드 고정과 해제, 크롬 번역(페이지 번역을 켰을 때 캡션과 가이드가 번역되는지)을 확인한다.
  - 캡처를 남긴다.
- [ ] **Step 2:** 검토 워커(보고만 함)를 띄운다. Critical·Important 지적을 고치고 검사를 다시 돌린다.
- [ ] **Step 3:** 보고서 `docs/superpowers/specs/2026-11-10-phase3-results.md`를 쓴다. 매칭 통계, 대체로 끝난 미션 목록, 캡처, 남은 문제를 적는다. 그다음 워크트리 코멘트를 "3단계 완료: … 사용자 검증 대기"로 바꾸고 `--unread`를 붙인다.
