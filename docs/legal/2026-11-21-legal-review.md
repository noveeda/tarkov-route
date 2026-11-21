# 공개 전 법적 검토

- 작성 2026-11-21 · 기준 코드 main `d40a6ff` · 요청: 사용자(2026-11-21)

> **이 문서는 법률 자문이 아니다.** 공개 배포 전에 걸릴 수 있는 것을 사실(원문·출처)로 조사하고 위험을 정리한 것이다. 판단은 작성자(Claude)의 것이며 변호사 검토를 대신하지 않는다. 수익화를 시작하거나 권리자에게서 연락이 오면 전문가에게 확인한다.

**읽는 법**
- **위험 정도**
  - **높음**: 지금 그대로면 권리자나 기관이 문제 삼을 근거가 분명하고, 결과(내림 요청, 계정 종료, 과태료)가 크다.
  - **중간**: 문언상 걸릴 수 있지만 실제 조치 사례가 없거나 해석이 갈린다.
  - **낮음**: 조건만 지키면 문제 될 근거가 약하다.
- **분류**
  - **공개 전 필수**: 첫 공개 전에 한다.
  - **권장**: 공개 전에 하면 좋다.
  - **나중**: 수익화나 보류 작업을 시작할 때 한다.
  - **유지**: 이미 지키고 있으니 계속 지킨다.
- **조사 방법**: 원문(라이선스 본문, 공식 약관, 법령)을 2026-11-21에 직접 읽었다.
  - 봇 검사나 접근 차단이 있는 곳은 우회하지 않고 "확인 못 함"으로 적었다.
  - 게임 공식 사이트(escapefromtarkov.com)의 약관 화면은 자바스크립트로 그려진다. 그래서 그 화면이 쓰는 공개 JSON 주소에서 같은 본문을 읽었다.
  - 뉴스·커뮤니티 글은 1차 자료가 없을 때만 썼고 "2차 자료"로 표시했다.

---

## 요약표

| # | 항목 | 무료 공개 때 위험 | 수익화 후 위험 | 공개 전 해야 할 일 | 분류 |
|---|---|---|---|---|---|
| 1-1 | tarkov.dev 지도 SVG + 비용 격자 | **낮음**(표기를 보완하면). 지금 표기는 라이선스 조건 일부가 빠짐 | **높음**(비영리 조건) | 제작자, 원본 링크, 라이선스 링크, 바꾼 점을 표기한다. 우리가 고친 지도와 비용 격자에 CC BY-NC-SA 4.0을 표시한다 | **필수 F1** |
| 1-2 | tarkov.dev 데이터(json.tarkov.dev) | 낮음 | 낮음~중간 | 데이터 출처를 지도 라이선스와 나눠 적는다(F1에 포함) | 필수(F1) |
| 1-3 | 위키 가이드 글 | **낮음**(표기를 보완하면) | **높음**(비영리 조건) | CC BY-NC-SA **3.0** 링크와 "발췌" 표시를 더한다 | **필수 F2** |
| 1-4 | 위키 사진(원본 주소로 불러오기) | 낮음 | 중간 | 사진 권리자 문구를 더한다(F2에 포함) | 필수(F2) |
| 1-5 | Fandom 자동 수집 조항 | 낮음~중간 | 같음 | 빌드 때만, 느리게, 정직한 User-Agent로 | 유지 |
| 1-6 | EFT Library | 낮음 | 낮음 | 사실만 쓴다 | 유지 |
| 1-7 | TarkovTracker API | **중간**(공개 중계를 넣을 때) | 중간 | 공개용 중계는 운영자 확인 뒤에 넣는다. 확인 전에는 공개 빌드에서 숨긴다. User-Agent를 보내고 토큰은 기록하지 않는다 | **필수 F8**(조건부) |
| 1-8 | 글꼴(Pretendard, IBM Plex) | 낮음 | 낮음 | IBM Plex를 사이트 파일에 넣어 Google Fonts 호출을 없앤다 | 권장 R1 |
| 1-9 | npm 의존성 | 낮음(빌드 결과물에 라이선스 고지가 없음을 확인함) | 낮음 | React(MIT), Leaflet(BSD-2) 고지 파일을 함께 배포한다 | **필수 F3** |
| 1-10 | 랩 지도 타일(tarkov.dev 래스터) | 낮음~중간(라이선스 표기 없음) | 중간 | 공개 빌드에서 빼거나 tarkov.dev에 확인한다 | 권장 R6 |
| 2 | BSG 저작권·상표 | 낮음~중간 | **중간~높음** | 비공식 표기, 권리 고지, 연락처(권리자가 요청하면 내림). 이름·도메인에 "Tarkov"를 쓰지 않는다 | **필수 F4** |
| 3-1 | 게임 로그 읽기(개발 서버, 향후 도우미 프로그램) | 낮음~중간(사용자 게임 계정) | 같음 | 연결 화면에 "BSG가 공식 허용한 기능이 아님, 로그는 이 기기 밖으로 나가지 않음"을 알린다 | 권장 R5 |
| 3-2 | 스크린샷 파일 이름 좌표, SPT(보류 중인 자체 지도) | 해당 없음(보류) | 중간 | SPT는 쓰지 않는다. 좌표를 쓸지는 사용자가 정한다 | 나중 |
| 4-1 | 개인정보 처리방침 | **높음**(없으면 과태료 대상, 로그인 제공자 약관 위반) | 높음 | 처리방침을 써서 첫 화면과 로그인 버튼 옆에 둔다 | **필수 F5** |
| 4-2 | 계정 삭제, 열람·삭제 요청 창구 | 중간 | 중간 | 공개 때 [계정 삭제]가 실제로 동작하게 하고 요청 연락처를 둔다 | **필수 F6** |
| 4-3 | 위탁·국외 이전(Supabase, 호스팅) | 중간 | 중간 | 처리방침에 적는다(F5). Supabase는 서울 리전으로 | F5 + 권장 R2 |
| 4-4 | 만 14세 미만 | 낮음~중간 | 같음 | 처리방침에 "만 14세 미만은 로그인하지 않는다"를 적는다(F5) | 필수(F5) |
| 4-5 | GDPR(EU 이용자) | 낮음(한국어 전용, EU를 겨냥하지 않음) | 중간(광고, 영어판) | — | 나중 |
| 5 | Google·Discord 로그인 정책 | 중간(설정이 빠지면 로그인 불가나 정지) | 중간(광고망 데이터 공유 금지) | 두 콘솔에 처리방침 URL 등록, Google은 In production, 앱 이름에 Tarkov·Google·Discord를 넣지 않는다 | **필수 F7**. 버튼 모양은 권장 R7 |
| 6 | 호스팅 무료 요금제 | 낮음 | Vercel Hobby는 상업 이용 불가 | 광고에 대비해 Cloudflare Pages를 고른다 | 권장 R3 |
| — | 이용약관 | 낮음(법적 의무 없음) | 중간 | 짧은 약관(보증 없음, 비공식, CC 자료 조건) | 권장 R4 |
| 7 | 수익화(2026-11-28 이후) | — | **높음** | 7장 목록 | 나중 |

**공개 전 필수 8건**(F1~F8), **권장 7건**(R1~R7). 맨 끝 "공개 전 체크리스트" 참고.

---

## 1. 자료 라이선스

### 1-1. tarkov.dev 지도 SVG와 비용 격자

**사실**

- **원본**: [the-hideout/tarkov-dev-svg-maps](https://github.com/the-hideout/tarkov-dev-svg-maps)
  - README와 `LICENSE.md`가 **CC BY-NC-SA 4.0**이다. GitHub API에는 라이선스가 "Other"로 표시된다.
  - README에 CC 밖의 조항이 따로 있다. 원문: "Use of these assets in software designed to facilitate cheating or gaining an unfair advantage in the game *Escape from Tarkov* is EXPLICITLY DISALLOWED" (레이더, ESP, 치트용 개조 지도, 자동화 스크립트). 원문: "Any use of these assets in such software constitutes an immediate and automatic revocation of the license".
  - 기여자는 Shebuka(129), thaddeus, Razzmatazzz 등이다. README에는 제작자 이름이 없다. tarkov.dev 지도 화면에는 지도마다 "By: <작성자>" 링크가 있다(조사 에이전트가 사이트 번들에서 확인).
- **우리가 배포하는 것**(공개 빌드에 들어가는 `public/data/<맵>/`):
  - `map.svg`: 원본에서 일부 층 그룹을 숨긴 것(`scripts/build-maps.ts`의 `withHiddenGroups`)
  - 쇼어라인 층별 `map-floor-*.svg`
  - 지도 레이어로 만든 `cost-grid.bin`, `floor-*.bin`, `distance-matrix.bin`
  - 화면에서는 지도에 세피아·어둡게 효과를 입힌다.
- **지금 화면 표기**(`src/app/MapView.tsx:72`, `src/app/MapPreview.tsx:16`): `지도·데이터: tarkov.dev (CC BY-NC-SA 4.0) · Escape from Tarkov © Battlestate Games`
- **CC BY-NC-SA 4.0 본문**([legalcode](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en)):
  - **3(a)(1)** 출처 표시. 원작자가 제공한 경우 다음을 유지한다.
    - 제작자 표시, 저작권 고지, 이 라이선스에 대한 고지, 보증 부인 고지
    - 원문: "a URI or hyperlink to the Licensed Material to the extent reasonably practicable"
    - **(B)** 원문: "indicate if You modified the Licensed Material"
    - **(C)** 원문: "include the text of, or the URI or hyperlink to, this Public License"
  - **3(a)(2)**: 매체와 맥락에 맞는 합리적인 방법이면 되고, 필요한 정보가 있는 페이지로 링크하는 것도 된다.
  - **1조 Adapted Material(2차 저작물)**: 원문: "translated, altered, arranged, transformed, or otherwise modified in a manner requiring permission"
  - **2(a)(4)**: 다른 매체·형식에서 쓰려고 기술적으로 꼭 필요한 변경만 한 것은 2차 저작물이 아니다.
  - **3(b) 같은 조건**: 2차 저작물을 공유하면 BY-NC-SA 4.0(또는 이후 판, 호환 라이선스)을 적용해야 한다. 원문: "may not offer or impose any additional or different terms or conditions on, or apply any Effective Technological Measures to, Adapted Material".
  - **1조 NonCommercial(비영리)**: 원문: "not primarily intended for or directed towards commercial advantage or monetary compensation".
- **CC FAQ**([faq](https://creativecommons.org/faq/))
  - 상업 여부는 원문 "will depend on the specifics of the situation and the intentions of the user"라고만 한다.
  - 광고 사이트를 직접 판정한 공식 항목은 없다.
  - 콘텐츠에 담긴 사실과 아이디어를 쓰는 데는 라이선스 조건이 붙지 않는다. 다만 데이터베이스 구조의 저작권을 건드리면 예외다.
  - 오타 수정이나 글자 크기 변경 같은 사소한 변경은 표시하지 않아도 된다.
- **상업 이용 문의**: 둘 다 2026-11-21 현재 열려 있고 댓글 0개다.
  - [#5](https://github.com/the-hideout/tarkov-dev-svg-maps/issues/5): 우리가 2026-11-13 올림
  - [#4](https://github.com/the-hideout/tarkov-dev-svg-maps/issues/4): RaidAtlas가 2026-11-12 올림
- **설계서 10-2 정정**: 설계서는 "일부 지도는 외부 제작자 그림"의 근거로 [tarkov-dev #152](https://github.com/the-hideout/tarkov-dev/issues/152)를 들었다.
  - 그 이슈는 Re3mr의 **3D 렌더 지도**(래스터)를 tarkov.dev에 올리는 허락에 관한 것이다. 원문: "I have received written approval for them".
  - 우리가 쓰는 SVG는 the-hideout 기여자들이 그린 것이다. 래스터 타일 쪽은 1-10에서 다룬다.

**판단**

- **무료 공개 자체는 라이선스가 허락한다.** 다만 지금 표기에는 다음이 빠졌다.
  - 원본 링크(저장소)
  - 라이선스 본문 링크
  - 바꾼 점(층을 숨김, 색을 바꿈, 비용 격자를 만듦)
  - 제작자 표시. 저장소 README에는 이름이 없지만, tarkov.dev가 지도마다 작성자를 밝히므로 그 이름을 적는 편이 안전하다.
- **"지도·데이터 (CC BY-NC-SA 4.0)"는 데이터도 그 라이선스인 것처럼 읽힌다.** 데이터에는 라이선스 표기가 없다(1-2). 둘을 나눠 적는다.
- **층을 숨긴 SVG와 비용 격자가 2차 저작물인지**는 공식 답이 없다.
  - 층 숨기기는 README가 권하는 쓰는 법이고, 사소한 변경으로 볼 여지가 있다.
  - 비용 격자는 그림의 도형(그린 사람이 고른 선과 경계)을 칸 단위로 옮긴 것이라 단순한 "사실 추출"로 보기 어렵다.
  - **[판단]** 둘 다 2차 저작물로 보고 CC BY-NC-SA 4.0을 표시한다. 그러면 우리 이용약관에 이 파일들의 재사용을 막는 조건을 넣으면 안 된다(3(b)).
- **치트 금지 조항**: 우리 앱은 적 위치를 보여 주지 않고 게임을 조작하지 않는다. tarkov.dev, TarkovTracker도 같은 지도를 레이드 중 세컨드 모니터 용도로 쓴다.
  - 다만 원문 "unfair advantage"가 넓다. 레이드 중 실시간 위치 추적 같은 기능을 넣으면 시비 가능성이 커진다.
- **위험**: 무료 공개는 **낮음**(F1을 하면). 광고를 붙이면 **높음**이다. 이미 설계서 10-2에 있는 대로 허락을 받거나 자체 지도로 바꿔야 한다.

**할 일(F1)**: 지도 출처 표기를 다음처럼 고친다. 화면이 좁으면 "출처·라이선스" 페이지로 링크하는 방식도 3(a)(2)상 된다.

```
지도: Escape from Tarkov SVG Maps(the-hideout, tarkov.dev 기여자[맵별 작성자]) — github.com/the-hideout/tarkov-dev-svg-maps
CC BY-NC-SA 4.0(라이선스 링크). 일부 층을 숨기고 색을 바꿨으며, 이 지도로 이동 비용 격자를 만들었습니다.
이 사이트가 배포하는 바뀐 지도와 비용 격자도 CC BY-NC-SA 4.0입니다.
데이터: tarkov.dev API(json.tarkov.dev) · Escape from Tarkov © Battlestate Games
```

### 1-2. tarkov.dev 데이터(json.tarkov.dev)

**사실**

- 이용약관, 라이선스, 상업 이용에 관한 문구는 사이트에 없다(조사 에이전트 확인).
- [tarkov.dev/api](https://tarkov.dev/api/)
  - "Is it free?"에 "Yes"
  - JSON API rate limit: "No"
  - 원문: "Data is cached until new data is available"
- [tarkov.dev/about](https://tarkov.dev/about)
  - 원문: "We offer a 100% free and publically accessible API for all your Tarkov development needs"
  - 원문: "The API is also freely available for you to build your own tools and services related to EFT."
- **데이터 출처**([api-graphql](https://tarkov.dev/api-graphql/)): 원문: "We use data from: Tarkov Changes, Escape from Tarkov Wiki, TarkovTracker/tarkovdata, Our network of scanners".
- **코드 라이선스**: `tarkov-api`는 GPL-3.0, `tarkov-dev`는 MIT다. 둘 다 코드에 대한 것이고 API 응답 데이터에 대한 표기는 없다.
- **우리가 받는 방식**: 스냅샷을 받아(`scripts/build-quest-data.ts`) 가공한 파일을 배포한다. 사용자마다 API를 부르지 않는다(설계서 4장).
- **한국 저작권법**: 제93조는 데이터베이스의 "전부 또는 상당한 부분"의 복제·배포를 데이터베이스 제작자의 권리로 정한다. 개별 소재는 상당한 부분으로 보지 않는다.
  - [저작권법](https://www.law.go.kr/법령/저작권법)
  - 판례: 대법원 2022. 5. 12. 선고 2021도1533
  - CC FAQ도 이런 권리가 있는 나라의 예로 한국을 든다.

**판단**

- 운영자가 "직접 도구를 만들라"고 공개적으로 허락하고 있다.
- 같은 데이터를 출처 표시하고 쓰는 사이트도 있다. EFT Library는 광고를 붙이고 쓴다(1-6).
- 비영리 공개는 **낮음**이다. 상업 이용은 명시적 허락이 없으니 **낮음~중간**이고, #5 답을 기다린다.
- **알아둘 점**: tarkov.dev 데이터의 일부는 출처 목록상 데이터마이닝 사이트(Tarkov Changes)와 자체 스캐너에서 온다.
  - 설계서 4장의 "게임 클라이언트 파일과 그 파생 데이터는 쓰지 않는다"는 우리가 직접 추출하지 않는다는 뜻이다. 그렇게 지키고 있다.
  - 다만 좌표 등 일부 데이터의 근원은 게임 데이터일 수 있다. BSG가 tarkov.dev를 상대로 조치한 기록은 찾지 못했다(2장).
- **할 일**: 출처 표기를 지도와 나눈다(F1에 포함).

### 1-3. 위키 가이드 글

**사실**

- **라이선스**: 위키 하단 표기는 원문 "Community content is available under CC BY-NC-SA unless otherwise noted"다.
  - MediaWiki API의 `rightsinfo`도 `CC BY-NC-SA`이고 링크는 `https://www.fandom.com/licensing`이다(2026-11-21 직접 조회).
- **버전**: 위키에는 버전 표기가 없다. 연결된 [fandom.com/licensing](https://www.fandom.com/licensing)은 **BY-NC-SA 3.0** 본문으로 링크한다. 설계서 5.5의 "3.0과 4.0 중 어느 쪽인지 미확인"에 대한 답이다.
- **비영리 조건의 면제**: Fandom 라이선스 페이지 원문 "cannot be used for commercial purposes by Fandom users"
  - 비영리 조건의 면제는 Fandom 자신에게만 적용된다. 원문: "waive such restriction with respect to Fandom's use".
- 위키는 지금도 "The Official Escape from Tarkov Wiki"로 표시되고, 2026-11-20에도 업로드가 있었다.
- **우리가 배포하는 것**: 8개 맵의 `guides.json`. 퀘스트 문서 Guide 절의 글과 캡션을 발췌한다.
  - 화면 표기(`src/app/guideCard.ts:49`): `출처: EFT Wiki (CC BY-NC-SA)`. 퀘스트 위키 문서로 링크된다(`GuideCard.tsx:197`).

**판단**

- 문서 링크는 이미 있다. 빠진 것은 다음이다.
  - 라이선스 버전과 라이선스 본문 링크
  - 발췌·변경 표시
  - 저작자 표시. 위키 관례로 "Escape from Tarkov Wiki 기여자"와 문서 링크(편집 이력)면 된다.
- 3.0도 저작자, 제목, 원문 URI, 라이선스 URI 표시를 요구한다(3.0 legalcode 제4조).
- 우리가 가공한 글은 같은 조건이나 그 이후 판(4.0 가능)으로 공개해야 한다.
- 위험: 무료 공개는 **낮음**(F2를 하면). 광고를 붙이면 **높음**이다. 직접 쓴 가이드로 바꿔야 한다(설계서 10-2).

**할 일(F2)**: 카드 아래 표기를 다음처럼 고친다. 같은 문구를 출처 페이지에도 둔다.

```
이 글은 Escape from Tarkov Wiki(Fandom)의 「<문서 제목>」(링크)에서 발췌했습니다 · 위키 기여자 · CC BY-NC-SA 3.0(링크)
```

### 1-4. 위키 사진

**사실**

- 우리는 사진을 내려받지 않고, 위키 CDN 주소(`static.wikia.nocookie.net`)를 그대로 화면에 띄운다(`src/data/types.ts:66`).
- Fandom 원문: "Non-text media on Fandom should not be assumed to be available under the same license as the text."
- 조사한 사진 파일 문서에는 라이선스 태그가 없었다. 대부분 게임 스크린샷이라 권리는 BSG나 올린 사람에게 있다.
- Fandom 약관과 도움말에서 다른 사이트가 CDN 주소를 직접 쓰는 것(핫링크)에 관한 규정은 찾지 못했다.
- **한국 판례**: 대법원 2009. 11. 26. 선고 2008다77405는 직접 링크가 복제나 전송이 아니라고 봤다.
  - 대법원 2021. 9. 9. 선고 2017도19025 전원합의체는 **침해물**인 줄 알면서 링크하면 침해를 돕는 것(방조)이 될 수 있다고 봤다.
  - 위키 사진은 권리자가 직접 올렸거나 허용 범위에서 올린 것으로 보이므로, 이 법리가 걸릴 가능성은 낮다.

**판단**

- 비영리 공개에서 링크 방식은 **낮음**이다. 광고를 붙이면 BSG 콘텐츠를 상업적으로 쓰는 문제와 겹쳐 **중간**이 된다(2장, 7장).
- **할 일(F2에 포함)**: 사진 아래에 "사진: Escape from Tarkov Wiki(원본 링크) · 권리는 각 권리자(대부분 Battlestate Games)"를 적는다. 사진을 우리 서버에 다시 올리지 않는 원칙(설계서 5.5)은 유지한다.

### 1-5. Fandom 약관의 자동 수집 조항

**사실**

- [Fandom Terms of Use](https://www.fandom.com/terms-of-use)(최종 개정 2025-12-19) 원문: "not use any robot, spider, scraper or other automated means to access the Services for any purpose without our express written permission"
- 같은 조항은 라이선스 페이지가 허용한 텍스트 사용을 예외로 든다. 원문: "Except as expressly permitted… (for example… text content… as permitted… at our licensing page)".
- 우리 빌드 스크립트(`scripts/build-wiki-guides.ts`, `build-quest-locations.ts`)는 MediaWiki API를 빌드할 때만 부른다. 요청 간격은 1초 이상이고, 설명을 담은 User-Agent를 붙인다.

**판단**

- API로 글을 받는 것이 금지된 "자동 수단"인지는 문언상 모호하다. 텍스트 재사용은 라이선스 페이지가 허용한다.
- 위험은 **낮음~중간**이다. 실제로 일어날 수 있는 결과는 접근 차단 정도다.
- 지금 방식(빌드 때만, 느리게, 캐시, 봇 검사 우회 안 함)을 **유지**한다.

### 1-6. EFT Library

**사실**

- 모든 페이지 하단: 원문 "Maps © 2024-2026 TKL | CC BY-NC-ND 4.0 The automated data API is sourced from tarkov.dev, with additional content by TKL. • Escape from Tarkov © Battlestate Games"
- [이용약관](https://eftlibrary.com/terms)(최종 2025-05-05)
  - 제4조 3호가 금지하는 것: "서비스를 통해 얻은 정보를 회사의 사전 승낙 없이 복제, 유통, 출판하는 행위"
  - 준거법은 한국법이다.
- **우리가 쓰는 것**: 퀘스트별 맵 이름 대조(빌드 스크립트, 캐시는 배포하지 않음)와 탈출구 조건이다. 탈출구 조건은 사실만 옮겨 우리 말로 다시 썼다(`src/maps/*.ts`의 출처 주석).

**판단**

- 사실(어느 맵인지, 탈출 조건)은 저작물이 아니다. 8개 맵의 탈출 조건 정도는 데이터베이스의 "상당한 부분"으로 보기도 어렵다.
- 약관 제4조 3호가 넓게 쓰여 있지만, 다시 쓴 사실까지 막는다고 보기는 어렵다.
- 위험은 **낮음**이다. 지금 원칙(사실만, 글·그림 사용 안 함)을 **유지**한다.
- 탈출 조건은 가능하면 tarkov.dev 데이터(`switches`, `transferItem`)나 게임에서 확인한 것으로 교차 확인한다(나중).

### 1-7. TarkovTracker API

**사실**

- **어느 서비스인가**: 현재 유지되는 것은 **tarkovtracker.org**다. 원문: "Use TarkovTracker.org. It is the only version that receives updates" ([.org vs .io 안내](https://tarkovtracker.org/resources/tarkovtracker_org_vs_io)).
- **[OpenAPI](https://api.tarkovtracker.org/openapi.json) v2.5.0**
  - 원문: "free: 1,000 reads/day and 100 writes/day"
  - 원문: "Poll read endpoints at 60-second intervals or slower and always send the previous `ETag`"
  - 원문: "a 5-200 character User-Agent header identifying the client application is required"
- **[이용약관](https://tarkovtracker.org/terms-of-service)(2026-10-07)**
  - §5.1 원문: "Use any robot, spider, scraper, or other automated means to access the Service without our express written permission"
  - §5.1 원문: "bypassing rate limits"
  - 제3자 앱이 토큰을 중계하거나 상업적으로 쓰는 것에 관한 조항은 없다.
- **[개인정보처리방침](https://tarkovtracker.org/privacy)(2026-09-29)**: 토큰, User-Agent 등 API 접근 기록을 수집한다.
- **CORS**: OPTIONS 응답의 `Access-Control-Allow-Origin`이 `https://tarkovtracker.org`뿐이다. 다른 사이트의 브라우저에서는 부를 수 없다.
- **지금 우리 구현**
  - 개발 서버 중계(`scripts/tt-proxy.ts`)를 거친다.
  - 토큰은 브라우저 localStorage(`tarkov-route.v1.tarkovTracker`)에 있다.
  - 가져오기만 한다.

**판단**

- API는 제3자 도구용으로 만들어졌다. TarkovMonitor가 같은 API를 쓴다.
- 다만 공개용 중계 서버를 두면 다음 문제가 생긴다.
  - 모든 사용자의 요청이 우리 서버 IP 하나로 모인다. 한도 우회로 보일 수 있다(§5.1).
  - 남의 토큰이 우리 서버를 지나간다(보안·개인정보).
- 위험은 **중간**이다(중계를 넣을 때).
- **할 일(F8, 조건부)**: 공개 빌드에 가져오기를 넣으려면 다음을 지킨다.
  1. TarkovTracker 운영자(GitHub, Discord)에게 공개 중계 방식을 먼저 알리고 확인을 받는다.
  2. User-Agent를 보낸다(필수 헤더).
  3. 중계 서버는 토큰과 응답을 기록하지 않는다.
  4. 처리방침에 적는다.

  확인 전에는 공개 빌드에서 이 기능을 숨긴다.

### 1-8. 글꼴

**사실**

- **Pretendard**: SIL OFL 1.1이다. `public/fonts/pretendard/`에 woff2와 `LICENSE.txt`가 함께 있어 배포물에 고지가 들어간다.
  - 원문: "can be bundled, embedded, redistributed and/or sold with any software provided that any reserved names are not used by derivative works"
- **IBM Plex Mono와 IBM Plex Sans KR**: OFL 1.1([IBM/plex](https://github.com/IBM/plex))이다.
  - `index.html`이 `fonts.googleapis.com`에서 불러온다. 그래서 방문자 브라우저가 Google에 IP를 보낸다.

**판단**

- 라이선스 위험은 **낮음**이다.
- Google Fonts 원격 호출은 개인정보 쪽 문제다. 독일 법원 판결이 있다(4-5). 한국에서도 처리방침에 적어야 할지가 애매해진다.
- **할 일(R1)**: IBM Plex를 `public/fonts/`에 넣는다(OFL `LICENSE`를 함께). 그러면 이 문제가 사라진다.

### 1-9. npm 의존성

**사실**

- `package-lock.json`의 패키지는 162개다.
- **배포 묶음에 들어가는 것**(dependencies)은 4개뿐이다.
  - `leaflet@1.9.4`: BSD-2-Clause
  - `react@19.3.1`, `react-dom@19.3.1`, `scheduler@0.28.0`: MIT
- **개발용**: MIT 108, Apache-2.0 23, **MPL-2.0 25**, ISC 1, BSD-3-Clause 1.
  - MPL-2.0은 `@resvg/resvg-js`, `lightningcss` 계열이다. 빌드 도구라 배포물에 들어가지 않으므로 의무가 없다.
- MIT는 저작권 고지와 허락 문구를 "all copies or substantial portions"에 포함하라고 한다. BSD-2는 바이너리 배포 때 고지를 문서 등에 재현하라고 한다.
- **확인**: main 빌드 결과물 `dist/assets/index-*.js`(2026-11-21 16:42)에는 `license`, `Copyright` 문자열이 하나도 없다. 압축 과정에서 라이선스 주석이 지워졌다.
- 앞으로 넣을 `@supabase/supabase-js`도 MIT다.

**판단**: 위험은 **낮음**이지만, 지금은 라이선스 조건을 지키지 못하고 있다.

**할 일(F3)**: 다음 중 하나를 한다.
- 배포물에 `licenses.txt`(또는 "오픈소스 라이선스" 페이지)를 넣는다. React·Leaflet의 고지와 본문, Pretendard·IBM Plex OFL을 담는다.
- 빌드 설정에서 라이선스 주석을 보존한다.

### 1-10. 랩 지도 타일(tarkov.dev 래스터)

**사실**

- 랩은 SVG가 없다. 퀘스트가 없는 맵의 미리보기(`MapPreview`)가 `assets.tarkov.dev/maps/labs_v4/...` 타일을 직접 불러온다.
- 코드 주석과 설계서 10-2에 따르면 타일 그림의 라이선스 표기를 찾지 못했다.
- tarkov.dev의 일부 래스터 지도는 외부 제작자(Re3mr)가 tarkov.dev에 올리는 것을 허락한 것이다(#152). 제3자 재사용까지 허락했는지는 알 수 없다.

**판단**: 표기가 없으면 기본은 "모든 권리 보유"다. 링크 방식이라 위험은 **낮음~중간**이다.

**할 일(R6)**: 공개 빌드에서 랩 미리보기를 빼거나, tarkov.dev에 확인한다. 랩은 루트 대상도 아니다.

---

## 2. BSG(Battlestate Games) 지식재산

**사실 — 약관**

- **사용권 계약서**: [License Agreement](https://www.escapefromtarkov.com/legals/license_agreement), "Version dated October 30th, 2026"
  - 별도의 Terms of Use는 없다. 준거법은 잉글랜드·웨일스법이다(12.4).
  - **1.1** 게임 요소: 원문 "any names, including names of places … texts of characters … visual sequence, interfaces, characters"
  - **4.2.2** 금지: 원문 "To distribute, for commercial or non-commercial purposes, audio-visual elements, images or other intellectual property present in or produced by the Game (unless permitted by the Licensor)"
  - **4.2.4** 금지: 원문 "To copy elements of the Game, unless this is expressly envisaged by this Agreement or the Key Documents."
  - **10.6**: 원문 "All use of intellectual products or part thereof posted in the Game is prohibited without prior written permission … other than in cases specified herein."
  - **10.7**: 원문 "The trade marks "Escape From Tarkov" and "Battlestate Games" are registered and protected in different jurisdictions"
- **[Rules of the Game](https://www.escapefromtarkov.com/legals/rules_of_the_game)**(같은 날 판, 계약서의 "Key Documents"): 팬 사이트에 가장 가까운 공식 규정이다.
  - **2.6.5**: 원문 "The User has the right to create user websites in relation to any of the Games of Battlestate Games Limited in observance of the conditions set forth in these Rules of the Game."
  - **2.6.6~2.6.7**: BSG가 "for use on user websites"로 따로 지정한 콘텐츠(Content for user websites)는 고지 유지 등의 조건으로 팬 사이트에 쓸 수 있다. 지정된 자료가 실제로 어디 있는지는 찾지 못했다.
  - **2.6.7.5**: 원문 "you do not have the right to use or utilise trade marks that are confusingly similar to the Content for user websites."
  - **2.6.7.8**: 원문 "you do not have the right to use or attempt to use the Content for user websites or commercial purposes or to gain a profit (such as by selling subscriptions to your user website) without the direct written permission"
  - **2.6.3.3**: 서면 허락 없이 "to use the Content for commercial purposes (i.e., to gain a profit)"를 금지한다.
  - **2.6.10.6**: 사용자 자료가 BSG의 승인이나 지원을 받은 것처럼 내세우면 안 된다.
  - **2.6.8**: 어기면 계정을 닫을 수 있다.
- **팬 콘텐츠 정책**: 별도의 팬 콘텐츠·팬 사이트·크리에이터 정책은 찾지 못했다.
  - 프레스킷(Google Drive) 링크는 있지만 이용 조건 문서는 보이지 않았다.
  - 검색한 곳: 법적 문서 전체, 사이트 경로·번역 데이터, 프레스킷 폴더, 웹 검색.

**사실 — 상표**

| 상표 | 번호 | 류 | 권리자 | 출처 |
|---|---|---|---|---|
| ESCAPE FROM TARKOV | 미국 Reg 4838974(2015-10-27) | 9, 14, 25, 28, 41, 42 | Buianov Nikita(개인) | [USPTO TSDR](https://tsdr.uspto.gov/#caseNumber=79161402&caseType=SERIAL_NO&searchType=statusSearch) |
| TARKOV(단독) | 미국 Reg 5625660(2018-12-11) | 9, 25, 28 | 같음 | [USPTO TSDR](https://tsdr.uspto.gov/#caseNumber=87727351&caseType=SERIAL_NO&searchType=statusSearch) |
| ESCAPE FROM TARKOV | 국제등록 1238164. **한국은 2025-01-16 9류(게임 프로그램 등) 보호 인정** | — | 같음. 2026-08-26 권리자 변경이 기록됨(새 권리자는 확인 못 함) | [WIPO Madrid Monitor](https://www3.wipo.int/madrid/monitor/en/) |

KIPRIS(한국 국내 출원), EUIPO, WIPO Global Brand Database는 자바스크립트나 키가 필요해 **확인 못 함**.

**사실 — 권리 행사 기록**

- **SPT(2026-08)**
  - GitHub `sp-tarkov` 조직의 저장소 21개가 모두 archived 상태다(1차 자료). 마지막 push는 2026-08-01~08-11이다.
  - 2차 자료 [Insider Gaming 2026-08-04](https://insider-gaming.com/sp-tarkov-shutting-down-legal-action-battlestate-games/): 유출된 BSG 메일은 원문 "immediate shutdown of any Tarkov branding"을 요구했다. 도메인 sp-tarkov.com이 원문 "incorporates our trademark 'Tarkov'"이라며 도메인을 바꾸라고 했다.
- **DMCA**: 2020년 GitHub DMCA 통지가 여러 건 있다. 대상은 에뮬레이터와 디컴파일한 코드다([github/dmca 2020-04-20](https://github.com/github/dmca/blob/master/2020/04/2020-04-20-tarkov.md)).
  - BSG는 SPT 계열을 원문 "pirated version"이라고 불렀다.
- **2023-06**: 데이터마이닝에 관여하거나 그 정보를 공유한 계정을 정지하겠다고 발표했다. 2차 자료 [PC Gamer](https://www.pcgamer.com/escape-from-tarkov-studio-threatens-to-ban-anyone-who-shares-information-gained-from-illegal-datamining)를 참고했고, 원 게시물(X)은 402로 확인 못 함.
- **찾지 못한 것**: tarkov.dev, tarkov-market, TarkovTracker, 지도·오버레이 사이트를 상대로 한 상표·DMCA 조치(없다는 증명은 아님). 이 사이트들은 이름이나 도메인에 "Tarkov"를 쓴다.

**판단**

- **팬 사이트 자체는 Rules 2.6.5가 허락한다.** 다만 다음은 서면 허락 없이는 금지로 읽힌다.
  - 계약서 4.2.2: 게임 이미지 배포
  - Rules 2.6.7.8, 2.6.3.3: 상업 이용
- 위키, tarkov.dev, EFT Library 같은 팬 사이트가 스크린샷과 이름을 널리 쓰고, BSG가 이를 상대로 조치한 기록은 없다. 그래서 비영리 공개는 **낮음~중간**, 수익화 후는 **중간~높음**으로 본다.
- **약관은 운영자 본인에게 걸린다.** 운영자는 게임 계정을 가진 사용자라 계약서와 Rules의 당사자다. 위반 시 결과는 내림 요청보다 **게임 계정 종료**가 먼저 온다(Rules 2.6.8, 3.1).
- **이름**
  - 미국에서는 "TARKOV" 단독도 9·25·28류에 등록되어 있다.
  - SPT 사례에서 BSG가 문제 삼은 것은 이름과 도메인의 "Tarkov"였다.
  - 사이트 이름과 도메인에 "Tarkov"를 넣지 않는다는 결정(설계서 5.5)은 근거가 확인됐다. 그대로 **유지**한다.
  - Supabase 프로젝트, Google·Discord 앱 이름처럼 사용자에게 보이는 이름에도 넣지 않는다.
- **설계서 6.5 정정**: 현행 계약서(2026-10-30)에는 **4.2.13이 없다**(4.2.1~4.2.11만 있음). 자동 수집은 4.2.10, 데이터 추출 금지는 4.3.4의 번호 없는 항목이다. 4.2.4, 4.2.5, 10.6은 그대로 있다.

**할 일(F4)**: 사이트 하단(또는 "정보" 페이지)에 둔다.

```
비공식 팬 사이트입니다. Battlestate Games와 관계없으며 승인이나 후원을 받지 않았습니다.
Escape from Tarkov와 관련 이름·이미지는 Battlestate Games Limited의 상표 또는 저작물입니다.
권리자의 요청이 있으면 해당 자료를 바로 내립니다. 연락: <운영 전용 이메일>
```

- EFT 로고는 쓰지 않는다.
- "문제 제기 시 즉시 내리기"(설계서 10-2)를 실제로 할 수 있게 연락 창구를 둔다. 처리방침의 연락처(F5)와 같은 주소를 써도 된다.

---

## 3. 게임 약관과 이용 규칙(로그, 스크린샷, SPT)

**사실**

- **사용권 계약서 4.3.4**의 금지 항목 원문: "use of outside software that captures, collects, counts or otherwise "retrieves" information reproduced or stored by the Game Launcher Application or the Game"
  - 같은 항목에 BSG가 원문 "permit use of certain outside user interfaces"할 권리가 있다고 적혀 있다.
- **4.2.10**: 원문 "To use automated scripts for collecting information or for any other type of action with the Game and its elements."
- **4.2.5**: 원문 "alter the functional of the Game Client"
- **4.3.4**: 원문 "any connection to an unsanctioned server that emulates or attempts to emulate the operation of the Game"
- **Rules 2.2.8**: 원문 "The Game may be used exclusively in interactive (online) mode"
- **로그나 스크린샷을 읽는 도구에 대한 BSG 공식 입장**: 허용도 금지도 찾지 못했다.
- **[TarkovMonitor](https://github.com/the-hideout/TarkovMonitor)**(the-hideout, GPL-3.0, 2026-11 활동 중)
  - 원문: "TarkovMonitor simply watches the log files that the game creates"
  - 원문: "We don't have any official word from BSG, but it would be silly for TarkovMonitor to be considered a cheat." (조사 에이전트 확인)
  - 스크린샷을 찍으면 그 위치와 방향을 tarkov.dev 지도에 보여 주는 기능이 있다(README).
- **[BattlEye FAQ](https://www.battleye.com/support/faq/)**: 원문 "we only ever ban for the use of actual cheats/hacks". 이런 도구 때문에 정지됐다는 사례는 찾지 못했다.
- **SPT**
  - 2026-08에 개발이 끝나고 인프라가 내려갔다(2장).
  - SPT 서버 README: 원문 "replicate responses to the modified Escape From Tarkov client"
  - 공식 대안: "PvE Zone"(유료 업그레이드 또는 Unheard Edition)이 있다. "Practice Co-op Mode"는 Unheard Edition 혜택 목록에 있다.
  - PvE에서도 스크린샷 파일 이름에 좌표가 기록되는지는 확인 못 함.

**판단과 비교**

| | 우리 게임 로그 연결 | TarkovMonitor | 스크린샷 좌표(자체 지도, 보류) | SPT로 찍기(보류) |
|---|---|---|---|---|
| 읽는 것 | 로그 두 종류(퀘스트 받음·완료·실패, 프로필) 읽기만 | 로그 전체 감시, 스크린샷 파일 이름 | 스크린샷 파일 이름의 위치·방향 | 개조 클라이언트 + 에뮬레이터 서버 |
| 게임 파일·메모리 접근 | 안 함 | 안 함 | 안 함 | 클라이언트를 바꿈 |
| 계약서에 걸리는 조항 | 4.3.4 "retrieves"(문언상 걸릴 수 있음), 4.2.10 | 같음 | 같음 | 4.2.5, 4.3.4(에뮬레이터), Rules 2.2.8 — **명백** |
| 실제 제재 사례 | 없음 | 없음(널리 쓰임) | 없음(tarkov.dev 기능) | BSG가 법적 대응(2026-08) |
| 위험 | 낮음~중간(사용자 게임 계정) | — | 낮음~중간 | **중간 이상**(개조본으로 찍은 자료는 "클린룸" 근거도 약해짐) |

- **게임 로그**
  - 문언상 4.3.4에 걸릴 수 있다. 하지만 같은 방식의 TarkovMonitor가 tarkov.dev 생태계에서 수년간 쓰였고 제재 사례가 없다.
  - 개발 서버(로컬)나 향후 도우미 프로그램이나 성격은 같다.
  - 위험을 지는 것은 각 **사용자의 게임 계정**이다. 그래서 알리는 것이 맞다.
  - 도우미 프로그램은 지금 원칙을 그대로 지킨다: 로그 파일 읽기만, 게임 프로세스·메모리·클라이언트 파일 접근 안 함, localhost에서만, 로그 값은 밖으로 보내지 않음.
- **스크린샷 좌표**: 게임이 플레이어에게 주는 결과물이고 tarkov.dev도 같은 기능을 쓴다. 계약서상 위치는 로그와 같다. 쓸지는 사용자가 정한다(자체 지도 설계 7장 정할 것 1).
- **SPT**: 쓰지 않는다. 찍기가 필요하면 공식 PvE나 일반 레이드를 쓴다.
- **자체 지도에서 알아둘 점**: 클린룸으로 tarkov.dev **그림**의 권리는 피할 수 있다. 하지만 게임 세계(레벨 디자인) 자체는 BSG의 창작물이다. 자체 지도 설계 2장의 "지형 자체는 게임 세계의 사실"은 저작권상 그대로 성립하지 않을 수 있다.
  - Rules 2.6.3.2는 Content의 "create derivatives"를 금지한다.
  - 지금 모든 팬 지도(tarkov.dev, EFT Library, 위키)가 같은 위치에 있다. EFT Library는 직접 그린 지도에 광고를 붙이고 있다.
  - 그래서 자체 지도는 tarkov.dev 비영리 조건을 푸는 수단이다. BSG 쪽 위험까지 없애 주지는 않는다(7장).

**할 일**
- **R5**: 게임 로그 연결 칸에 한 줄을 둔다. "이 기능은 게임이 만든 로그 파일을 읽기만 합니다(TarkovMonitor와 같은 방식). BSG가 공식 허용한 기능은 아니며, 로그는 이 기기 밖으로 나가지 않습니다."
- **나중**: 자체 지도를 다시 시작할 때 SPT를 쓰지 않는다. 스크린샷 좌표 사용 여부를 정한다.

---

## 4. 개인정보

### 4-1. 적용 여부와 받는 정보

**사실**

- **개인정보 보호법**: 법률 제21445호, 시행 2026-09-11([법령](https://www.law.go.kr/법령/개인정보보호법)). 시행령은 시행 2026-11-10.
  - **제2조 제5호**: 원문 "“개인정보처리자”란 업무를 목적으로 개인정보파일을 운용하기 위하여 스스로 또는 다른 사람을 통하여 개인정보를 처리하는 공공기관, 법인, 단체 및 개인 등을 말한다."
  - **PIPC 질의응답 모음집(2025.12.) Q12**([개인정보포털](https://www.privacy.go.kr/front/bbs/bbsView.do?bbsNo=BBSMSTR_000000000049&bbscttNo=20861))
    - 원문: "‘업무’란 직업상 또는 사회생활상의 지위에 기하여 계속적으로 종사하는 사무나 사업의 일체를 의미하는 것으로 보수 유무나 영리 여부와는 관계가 없으며"
    - 순수한 개인 활동이나 가사 활동은 제외된다.
  - **제58조 제3항**(2026-03-10 개정): 동창회·동호회 같은 친목 단체 운영에는 제15·30·30조의3·31조를 적용하지 않는다. 공개 웹 서비스는 친목 단체 운영으로 보기 어렵다.
  - **제6장(정보통신서비스 제공자 특례)**: 2023-03-14에 삭제되어 일반 규정이 적용된다.
- **로그인으로 받는 정보**
  - [Google OIDC](https://developers.google.com/identity/openid-connect/openid-connect): `sub`, `email`, `email_verified`, `name`, `picture`(때로 `given_name`, `family_name`, `locale`)
  - [Discord](https://docs.discord.com/developers/resources/user) `identify` + `email`: `id`, `username`, `global_name`, `avatar`, `locale`, `mfa_enabled`, `flags`, `email`, `verified`
  - Supabase Auth의 기본 요청 범위(supabase/auth 소스)는 Google `email profile`, Discord `email identify`다. 받은 값은 `auth.identities.identity_data`와 사용자 메타데이터에 저장된다.
- **우리가 저장하는 것**(캔버스 accounts-sync): 진행 상황, 화면 설정, 맵별 선택 퀘스트(JSON)
- **서버에 올리지 않는 것**: 게임 로그와 그 해석 결과, TarkovTracker 토큰, 레이드 중 상태
- **브라우저에 저장하는 것**: localStorage(`tarkov-route.v1.*`), 게임 로그 연결 상태(IndexedDB), TarkovTracker 토큰(localStorage), 로그인 세션(`sb-<project-ref>-auth-token`, localStorage, 기본 영구)

**판단**

- 불특정 다수에게 계속 공개하는 로그인 서비스이므로 **개인정보처리자로 보고 의무를 지키는 것이 안전하다.** 비영리라서 빠진다는 근거는 없다.
- 로그인하지 않으면 사이트가 개인정보를 모으지 않는다. 다만 호스팅과 Supabase가 처리하는 접속 IP는 남는다.

### 4-2. 필요한 문서와 최소 내용

**사실**

- **제30조 제1항**: 처리방침에 넣을 것
  - 처리 목적, 처리·보유 기간
  - 제3자 제공(해당 시), 파기 절차·방법
  - 위탁(해당 시)
  - 정보주체 권리·행사 방법
  - 보호책임자. 원문: "제31조에 따른 개인정보 보호책임자의 성명 또는 개인정보 보호업무 및 관련 고충사항을 처리하는 부서의 명칭과 전화번호 등 연락처"
  - 제7호 원문: "인터넷 접속정보파일 등 개인정보를 자동으로 수집하는 장치의 설치ㆍ운영 및 그 거부에 관한 사항(해당하는 경우에만 정한다)"
- **시행령 제31조**: 처리 항목, 국외 이전, 안전성 확보조치를 더한다. 홈페이지에 계속 게시한다.
- **[작성지침](https://www.privacy.go.kr/front/bbs/bbsView.do?bbsNo=BBSMSTR_000000000049&bbscttNo=20885)(2026.4.)**
  - 처리방침을 정하지 않거나 공개하지 않으면 과태료 1천만 원 이하다.
  - 로그인 여부와 관계없이 첫 화면에서 찾을 수 있어야 한다.
  - 개인 웹 서비스 전용 간이 지침은 없다. 소상공인용 예시는 오프라인 대상이다.
- **제22조 제3항**: 동의 없이(예: 계약 이행) 처리하는 정보는 그 항목과 근거를 처리방침에 구분해 적는다.
- **제31조와 시행령 제32조**: 소상공인은 보호책임자를 지정하지 않을 수 있고, 그러면 사업주나 대표자가 책임자가 된다. 개인 운영이면 운영자 본인이 책임자다.
- **이용약관**: 무료 웹 서비스에 약관을 의무로 둔 법 규정은 찾지 못했다. Google 브랜드 인증 요건에도 약관 URL 필수 문구는 없었다.

**판단과 할 일**

- **F5: 개인정보 처리방침**(필수)
  - 첫 화면 하단, 로그인 버튼 옆, Google·Discord 콘솔에 링크한다.
  - 보호책임자란은 법문상 "성명 또는 부서 명칭과 연락처"다. 개인 운영이면 **실명 공개 여부를 사용자가 정해야 한다.** 연락처는 운영 전용 이메일을 권한다.
- **R4: 짧은 이용약관**(권장): 비공식, 보증 없음, 루트는 참고용, CC 자료는 각 라이선스를 따름, 만 14세 미만 로그인 불가, 계정 삭제, 운영 중단 가능성.

**처리방침 최소 항목(이 앱 기준 초안)**

| 항목 | 이 앱에 쓸 내용 |
|---|---|
| 처리 목적 | 로그인한 사용자의 진행 상황·설정·선택 퀘스트를 여러 기기에서 이어 쓰게 함, 계정 식별 |
| 처리 항목 | 로그인 제공자 식별자, 이메일, 이름·닉네임, 프로필 사진 주소, 가입·최근 로그인 시각, 진행 상황·설정 JSON, 접속 IP(호스팅·Supabase 기록) |
| 처리하지 않는 것 | 게임 로그와 그 결과, TarkovTracker 토큰은 이 기기에만 있음. 로그인하지 않으면 서버에 저장하지 않음 |
| 근거 | 제15조 제1항 제4호(사용자가 요청한 동기화를 제공하기 위해 필요). 별도 동의를 받지 않는 항목으로 구분해 적음(제22조 제3항) |
| 보유·파기 | [계정 삭제] 또는 요청 시 지체 없이 행과 계정을 삭제. 백업에 남는 기간은 Supabase 요금제 기준으로 확인해 적음 |
| 만 14세 미만 | 만 14세 미만은 로그인 기능을 쓰지 않음. Google 한국 기준 14세 이상([Google](https://support.google.com/accounts/answer/1350409)), Discord는 13세 이상 + 각국 기준 |
| 제3자 제공 | 없음 |
| 위탁(제26조) | Supabase(DB·인증), Cloudflare 또는 Vercel(호스팅). Google·Discord는 사용자가 직접 로그인하는 별도 서비스라고 설명 |
| 국외 이전(제28조의8 제1항 제3호 가목, 제2항 다섯 항목) | 이전받는 자 Supabase Pte. Ltd.(싱가포르)와 연락처, 국가(서울 리전 + 계정·지원·사용량·CDN은 싱가포르·미국), 시기·방법(이용할 때 네트워크로), 항목, 목적·기간, 거부 방법(로그인하지 않고 이 기기 저장만 사용) |
| 자동 수집 장치 | 쿠키 대신 브라우저 저장소(localStorage·IndexedDB)를 씀. 로그인 세션, 진행 상황·설정, 게임 로그 연결 상태, TarkovTracker 토큰. 목적, 지우는 법(로그아웃, 브라우저 데이터 삭제). 분석·광고 도구 없음 |
| 안전성 확보조치 | RLS(본인 행만), HTTPS, 저장 암호화(Supabase), 서비스 키는 서버 함수에만, 관리자 계정 2단계 인증. 1만 명 미만 개인은 내부 관리계획 생략 가능(고시 제4조 제1항 단서) |
| 권리 행사 | 열람·정정·삭제·처리정지는 [계정 삭제] 버튼과 이메일로. 수집 방법(OAuth 로그인)보다 어렵지 않게(제38조 제4항). 열람은 10일 안(시행령 제41조) |
| 보호책임자 | 운영자 본인(성명 공개 여부는 사용자 결정), 이메일 |
| 변경 | 시행일, 이전 판 비교 |
| 권장 | 권익침해 구제(개인정보분쟁조정위원회, 개인정보침해신고센터) |

### 4-3. 위탁과 국외 이전(Supabase 서버 위치)

**사실**

- Supabase는 서울 리전(`ap-northeast-2`)을 제공한다([regions](https://supabase.com/docs/guides/platform/regions)).
- [데이터 위치 FAQ](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq)(2026-10-06)
  - 원문: "we process data outside that region in four limited categories" (계정, 지원, 사용량, CDN)
  - 원문: "Supabase transfers data to Singapore and to the US under the Standard Contractual Clauses"
- [DPA](https://supabase.com/legal/dpa)(2026-08-01)는 약관의 일부다. 무료 요금제에 적용되는지 명시한 문구는 확인 못 함.
- 하위 처리자 목록은 [subprocessors](https://supabase.com/legal/subprocessors)(2026-10-12)에 있다. 목록 본문은 열어 보지 않았다.
- **제28조의8 제1항 제3호**: 계약 이행에 필요한 처리위탁·보관이면, 제2항 사항을 처리방침에 공개하는 것으로 국외 이전할 수 있다.
- **제26조 제2항**: 위탁 업무와 수탁자를 원문 "정보주체가 언제든지 쉽게 확인할 수 있도록" 공개해야 한다.

**판단과 할 일**
- 서울 리전에 둬도 계약 상대가 싱가포르 법인이고 일부 처리가 해외에서 일어난다. 그래서 위탁과 국외 이전을 둘 다 처리방침에 적는다(F5).
- 호스팅(Cloudflare·Vercel, 미국 회사)의 접속 기록도 같은 형식으로 적는다.
- **R2**: Supabase는 서울 리전으로 만든다. Supabase·GitHub·호스팅 관리자 계정은 2단계 인증을 켠다.

### 4-4. 만 14세 미만

**사실**

- 제22조의2 제1항 원문: "개인정보처리자는 만 14세 미만 아동의 개인정보를 처리하기 위하여 이 법에 따른 동의를 받아야 할 때에는 그 법정대리인의 동의를 받아야 하며, 법정대리인이 동의하였는지를 확인하여야 한다."
- Google 계정의 한국 최소 연령은 14세다.
- Discord 약관: 원문 "at least 13 years old" "and meet the minimum age required by the laws in your country". 한국 기준표는 403으로 확인 못 함.

**판단**

- 우리 근거가 동의가 아니라 계약 이행(제15조 제1항 제4호)이면, 문언상 이 조항이 바로 걸리지는 않는다.
- 그래도 법정대리인 확인 절차를 만들 이유가 없다. 처리방침과 약관에 "만 14세 미만은 로그인 기능을 쓰지 않는다"를 적는 것으로 충분하다고 본다(F5에 포함).
- 로그인 없이 쓰는 기능은 연령과 관계없다.

### 4-5. 쿠키·로컬 저장소 고지와 GDPR(EU 이용자)

**사실**

- **GDPR 제3조 제2항**: EU 밖 사업자도 EU 정보주체에게 재화나 용역을 "제공"하면 적용된다. 원문: "irrespective of whether a payment of the data subject is required".
- **[EDPB Guidelines 3/2018](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-32018-territorial-scope-gdpr-article-3-version_en)**: 원문 "the mere accessibility of the controller's…website in the Union… or the use of a language generally used in the third country where the controller is established, is insufficient"
  - EU를 겨냥했다고 보는 요소: EU 언어·통화, EU 대상 광고, EU 연락처, EU 도메인 등.
- **[EU–한국 적정성 결정](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en)**: 2021-12-17. 1차 검토 2026-07-23에서 유지됐다.
- **ePrivacy 제5조 제3항, [WP29 Opinion 04/2012](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2012/wp194_en.pdf)**
  - 원문: "Persistent login cookies which store an authentication token across browser sessions are not exempted"
  - 화면 설정은 세션 단위만 면제된다. 브라우저 저장소도 같은 규정을 받는다(EDPB 2/2023).
- **[LG München I, 2022-01-20, 3 O 17493/20](https://www.gesetze-bayern.de/Content/Document/Y-300-Z-BECKRS-B-2022-N-612)**: Google Fonts 원격 호출로 방문자 IP를 Google에 넘긴 것을 위법으로 보고 100유로 배상을 명했다. 원문: "Bei der von der Beklagten an Google weitergegebenen dynamischen IP-Adresse handelt es sich um ein personenbezogenes Datum".
- **한국법**: 쿠키 동의를 따로 요구하는 규정은 찾지 못했다. 처리방침에 자동 수집 장치를 적는 것(제30조 제1항 제7호)은 해당한다.

**판단**

- 한국어 전용, 무료, EU 대상 요소가 없으므로 GDPR이 적용될 가능성은 **낮음**이다. 이것은 판단이지 결론이 아니다.
- 영어판을 내거나, EU를 대상으로 광고를 붙이거나, 분석 도구를 넣으면 다시 본다(**나중**). 그때는 영구 로그인 세션 저장에 대한 고지·동의 문제가 실제로 걸린다.
- Google Fonts는 R1로 없앤다.

### 4-6. 계정 삭제 권리, 유출 대응

**사실**

- **제36조**: 정정·삭제
- **제37조**: 처리정지·동의 철회. 철회하면 지체 없이 파기한다(제3항).
- **제38조 제4항**: 원문 "열람등요구의 방법과 절차는 해당 개인정보의 수집 방법과 절차보다 어렵지 아니하도록 하여야 한다."
- **Discord Developer Terms §5(b)**: 원문 "give users an easily accessible way to ask for their API Data to be modified and deleted" (5장).
- **유출(제34조, 시행령 제39·40조)**
  - 정보주체에게 72시간 안에 알린다.
  - 1천 명 이상이거나 "외부로부터의 불법적인 접근"이면(인원 무관) 72시간 안에 PIPC·KISA에 신고한다.

**판단과 할 일**
- **F6**: 캔버스의 [계정 삭제](Edge Function)가 공개 때 실제로 동작해야 한다. 처리방침에 삭제·열람 요청 이메일을 둔다.
  - 한 번 누르면 되는 삭제는 OAuth 로그인보다 어렵지 않다.
- **나중(운영)**: 유출이 의심될 때의 순서(키 교체 → 사용자 공지 → 해당 시 신고)를 한 장으로 적어 둔다.

---

## 5. 로그인 제공자 정책

### 5-1. Google OAuth

**사실**

- **앱 인증**: 원문 "If your app utilizes only non-sensitive scopes, it is not mandatory for your app to complete the app verification process." ([answer/13463073](https://support.google.com/cloud/answer/13463073))
- **브랜드 인증**: 원문 "For External apps in production, you must submit your app for verification in order for your app name and/or logo to be displayed to all users." ([answer/15549049](https://support.google.com/cloud/answer/15549049))
  - 요건([answer/13464321](https://support.google.com/cloud/answer/13464321))
    - 홈페이지가 소유를 확인한 도메인에 있어야 한다(로그인 페이지만으로는 안 됨).
    - 같은 도메인의 처리방침이 홈페이지와 동의 화면에 링크되어야 한다.
    - 승인된 도메인을 Search Console에서 소유 확인해야 한다.
- **Testing 상태**: 원문 "are limited to up to 100 test users" ([answer/15549945](https://support.google.com/cloud/answer/15549945)). 공개에는 **In production**이 필요하다.
- **Supabase 기본 도메인**: 원문 "users will see `<project-id>.supabase.co` which does not inspire trust" ([Supabase Google 로그인](https://supabase.com/docs/guides/auth/social-login/auth-google)). 맞춤 도메인을 권한다(요금은 확인 못 함).
- **[API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy)**(2024-02-15)
  - 원문: "You must publish a privacy policy that fully documents how your application interacts with user data."
  - "Limited Use"는 민감·제한 범위에만 적용된다.
- **[버튼 지침](https://developers.google.com/identity/branding-guidelines)**
  - 권장 문구는 "Sign in with Google" 등이다. 원문: "Localization of this text to match the language of your app or website is permitted and encouraged".
  - 원문: "you can't change the size or color of the Google "G" logo"

### 5-2. Discord

**사실**

- 현재 게시된 [Developer Terms](https://support-dev.discord.com/hc/articles/8562894815383)와 [Developer Policy](https://support-dev.discord.com/hc/articles/8563934450327)는 403이라 **확인 못 함**.
  - 아래는 Discord 공식 저장소(discord/discord-api-docs, 커밋 df75014, 2024-07-08 시행판)의 본문이다. 지금 판과 같은지는 확인 못 함.
- **Terms §5(a)**
  - 원문: "You will provide and adhere to a privacy policy … what data you collect, how you use and share such data … and how users can request deletion of such data."
  - Developer Portal에 처리방침 링크를 걸어야 한다.
- **Terms §5(b)**: 사용자가 요청하면 API 데이터를 지운다. 수정·삭제를 요청할 쉬운 방법을 준다.
- **Terms §1(a)**: 13세 이상, 그리고 각국 최소 연령.
- **Policy #15**: 원문 "Do not use API Data for any purpose outside of what is necessary to provide your stated functionality."
- **Policy #17**: 원문 "Do not disclose API Data to data brokers, advertising networks or services, or any other monetization-related service."
- **Policy #18**: 원문 "Do not sell, license, or otherwise commercialize API Data"
- **[브랜드](https://discord.com/branding)**: Discord이거나 Discord의 후원을 받은 것처럼 보이면 안 된다. 원문: "Please do not edit, change, distort, recolor, or reconfigure the Discord logo." 제품 이름에 Discord를 쓰는 것도 금지다.

### 판단과 할 일

- **F7: 로그인 제공자 설정**(필수)
  1. Google·Discord 콘솔에 처리방침 URL을 등록한다.
  2. Google 앱을 In production으로 게시한다. 승인된 도메인과 홈페이지(앱 설명이 있는 페이지)를 설정한다.
  3. 앱 이름에 "Tarkov", "Google", "Discord"를 넣지 않는다.
  - 브랜드 인증을 받지 않으면 동의 화면에 앱 이름 대신 도메인이 보일 뿐 로그인은 된다. 인증을 받으려면 소유 도메인과 Search Console 확인이 필요하다.
- **R7: 로그인 버튼**(권장)
  - Google: 공식 버튼(밝은·어두운·중립 테마)을 쓴다. "G" 로고는 표준 색 그대로 둔다. A안 앰버 색을 로고에 입히지 않는다.
  - 문구 "Google로 로그인"은 현지화로 허용된다. 정확한 한국어 예시 문구는 지침에 없다.
  - Discord: 로고 색을 바꾸지 않는다.
  - 캔버스 N칸("각 회사 브랜드 지침을 따른다")과 같은 뜻이고, 구체적으로 무엇을 지켜야 하는지 적은 것이다.
- **수익화 때**: Discord 데이터(이메일, 아이디)를 광고망에 넘기지 않는다(Policy #17). Google 로그인 정보도 같은 원칙으로 다룬다.

---

## 6. 호스팅

**사실**

- **Cloudflare**
  - [Self-Serve Subscription Agreement](https://www.cloudflare.com/terms/)(2025-09-12): 무료 요금제의 상업 이용을 금지하는 문구는 찾지 못했다. 광고를 명시적으로 허용하는 문구도 찾지 못했다.
  - [Pages 무료 한도](https://developers.cloudflare.com/pages/platform/limits/): 빌드 월 500회, 사이트당 파일 20,000개, 파일당 25 MiB. 우리 데이터 파일 중 가장 큰 것은 `cost-grid.bin` 1.6 MB다.
- **Vercel**
  - [약관](https://vercel.com/legal/terms)(2026-10-19) §4: 원문 "You shall only use the Services under a Hobby plan for your personal or non-commercial use."
  - 지금 Fair Use Guidelines에는 "commercial" 정의가 보이지 않는다.
  - 예전 정의(2차 자료)는 원문 "any Deployment that is used for the purpose of financial gain of anyone involved"였다.
  - Pro 요금은 월 20달러다.
- **Supabase 무료**([가격](https://supabase.com/pricing))
  - 원문: "Free projects are paused after 1 week of inactivity."
  - 활성 프로젝트 2개, 월 활성 사용자 5만 명, DB 500 MB.
  - 약관에서 무료 요금제의 상업 이용 제한은 찾지 못했다.

**판단**

- 무료 공개는 어느 쪽이든 **낮음**이다.
- 광고를 붙이면 Vercel Hobby는 약관 §4에 걸린다. 그때 Pro로 옮기거나 다른 호스팅으로 옮겨야 한다.
- Supabase 무료 프로젝트는 일주일 동안 활동이 없으면 멈춘다. 그러면 로그인과 동기화가 안 된다. 사이트는 로컬 우선이라 계속 쓸 수 있다.

**할 일(R3)**: 처음부터 Cloudflare Pages를 쓴다(설계서 4장의 두 후보 중 하나). Supabase가 멈췄을 때 "오프라인 — 이 기기에만 저장 중"이 뜨는지 확인한다(캔버스 N칸 문구).

---

## 7. 수익화(2026-11-28 이후) 때 추가로 걸리는 것

| 걸리는 것 | 사실 | 수익화 전에 할 일 |
|---|---|---|
| 지도 SVG와 비용 격자 | CC 비영리 조건. 광고를 공식적으로 판정한 CC 문서는 없지만, 원문 "primarily intended for … commercial advantage"에 걸릴 위험이 크다 | 허락(#5)을 받거나 자체 지도로 바꾼다. **비용 격자도 함께** 바꾼다 |
| 위키 가이드 글 | CC BY-NC-SA 3.0. 비영리 면제는 Fandom에만 있다 | 직접 쓴 가이드로 바꾼다 |
| 위키 사진, 직접 찍은 스크린샷 | 권리는 BSG·올린 사람. Rules 2.6.7.8과 2.6.3.3은 상업 이용에 서면 허락을 요구한다 | 위키 사진은 뺀다. 직접 찍은 스크린샷은 업계 관행(EFT Library 등)에 기대는 위험이 남는다(중간) |
| BSG 게임 세계(자체 지도 포함) | 3장 "알아둘 점" | 비공식 표기 유지, 이름에 Tarkov 금지 유지, 요청이 오면 바로 내림 |
| tarkov.dev 데이터 | 상업 이용 조건이 없다. 운영자는 "도구를 만들라"고 공개적으로 말한다 | #5 답을 받는다. 출처 표기를 유지한다 |
| TarkovTracker | 상업 이용 조항이 없다 | 운영자에게 확인한다 |
| 호스팅 | Vercel Hobby는 상업 이용 불가 | Cloudflare Pages 또는 Vercel Pro |
| AdSense | 처리방침에 쿠키·제3자 광고 업체 문구가 필요하다([answer/1348695](https://support.google.com/adsense/answer/1348695)). EEA·영국은 2024-01-16부터, 스위스는 2024-07-31부터 인증 CMP가 필요하다([answer/13554116](https://support.google.com/adsense/answer/13554116)). 남의 콘텐츠를 베낀 화면과 저작권 침해 콘텐츠는 금지한다([게시자 정책](https://support.google.com/publisherpolicies/answer/10502938)) | NC 자료를 먼저 바꾼다. 처리방침을 고친다. EU 트래픽이 있으면 CMP를 넣는다. GDPR을 다시 본다(4-5) |
| 로그인 데이터 | Discord Policy #17: 광고망에 넘기지 않는다 | 광고 스크립트에 사용자 식별 정보를 넘기지 않는다 |
| 사업자등록 | [부가가치세법](https://www.law.go.kr/법령/부가가치세법) §2 제3호: 원문 "사업 목적이 영리이든 비영리이든 관계없이". §8 제1항: 사업 개시일부터 20일 안에 신청. 늦으면 가산세(공급가액의 1%). [국세청 1인 미디어 안내](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2480&cntntsId=7802): 원문 "계속적이고 반복적으로 … 수익이 발생하는 경우 … 사업자등록을 하여야". Google 등에서 받은 외화 광고 수입은 과세사업자면 영세율 | 광고 수입이 반복되면 사업자등록(과세·면세, 간이과세 기준 1억 4백만 원). 웹사이트 광고만 다룬 국세청 1차 안내는 **확인 못 함**(위 안내는 영상 창작자 기준). 세무사 확인을 권한다 |
| 소득세 | 계속·반복이면 사업소득, 일시적이면 기타소득(소득세법 §19, §21). 후원금·자율구독료도 원문 "명칭에 상관없이 … 종합소득세 신고납부 대상"([국세청 FAQ](https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?nttSn=1322048&mi=15597)) | 종합소득세 신고 |
| 유료 기능 | [전자상거래법](https://www.law.go.kr/법령/전자상거래등에서의소비자보호에관한법률) §12 제1항: 통신판매업 신고. [면제 고시](https://www.law.go.kr/행정규칙/통신판매업신고면제기준에대한고시) §2 제1항: 직전년도 거래 50회 미만이거나 간이과세자면 면제 | 신고 여부 판단. 결제 대행사를 처리방침 위탁에 더한다. 청약철회 안내 |
| 후원 | [기부금품법](https://www.law.go.kr/법령/기부금품의모집및사용에관한법률) §4 제1항: 1천만 원 이상 "기부금품"을 모집하려면 등록. "기부"는 공익 목적·대가 없음으로 정의(§2) | 개인 창작자 후원에 적용되는지에 대한 1차 해석은 **확인 못 함**. 공익 모금 표현("기부")을 피하고, 후원 플랫폼 약관을 따른다 |

---

## 확인 못 한 것

- **KIPRIS(한국 상표 국내 출원), EUIPO, WIPO Global Brand Database**: 자바스크립트나 키가 필요하다. 한국에 "TARKOV" 단독 상표가 있는지 모른다.
- **국제등록 1238164의 2026-08-26 권리자 변경 뒤 새 권리자**
- **Discord 현재 게시판 약관·정책, 한국 최소 연령표**: 403
- **BSG "Content for user websites"로 지정된 자료의 위치, BSG 지식베이스**: 자바스크립트
- **escapefromtarkov.wiki.gg**: 401. 존재 여부를 모른다.
- **2023 데이터마이닝 발표 원문(X)**: 402
- **기타**
  - Supabase DPA가 무료 요금제에 적용되는지, 하위 처리자 목록 본문, 무료 요금제 백업 보존 기간, 맞춤 도메인 요금
  - 웹사이트 광고 수입에 대한 국세청 1차 안내
  - 기부금품법이 개인 후원에 적용되는지에 대한 해석
  - PvE 모드 스크린샷 파일 이름에 좌표가 있는지
- **EUR-Lex 적정성 결정 본문**: 빈 응답이어서 집행위원회 안내 페이지로 대신했다.

## 설계서와 캔버스에 반영할 것(메인 탭 판단)

이 작업은 문서만 쓰고 설계서와 캔버스는 고치지 않았다. 고칠 후보는 다음과 같다.
- **설계서 5.5**: 위키 글은 **CC BY-NC-SA 3.0**(Fandom 라이선스 페이지 기준).
- **설계서 6.5**: 계약서 조항 번호를 현행판(2026-10-30) 기준으로 정정한다. 4.2.13은 없다.
- **설계서 10-2**: "#152 = 외부 제작자 지도"를 "래스터 지도에 해당, SVG는 the-hideout 기여자 그림"으로 바꾼다. "게임 스크린샷·명칭" 줄에 Rules 2.6.7.8(상업 이용은 서면 허락)을 더한다. 호스팅 줄(Vercel Hobby는 상업 이용 불가)을 더한다.
- **자체 지도 설계 2장**: "지형 자체는 사실"은 BSG 게임 세계에 대한 권리를 없애 주지 않는다는 점을 적는다. SPT로 찍지 않는다는 점도 적는다.
- **캔버스 accounts-sync**
  - S칸 "개인 정보 안내"를 F5 처리방침으로 구체화한다(위탁·국외 이전·만 14세 미만·보호책임자).
  - O 1단계에 콘솔 처리방침 URL 등록, Google In production을 더한다.
  - 보호책임자 실명 공개 여부는 사용자가 정한다.
- **캔버스 game-log-sync**: N칸에 R5 고지 문구를 더한다.

---

## 공개 전 체크리스트

**필수(8)**

- [ ] **F1** 지도 출처 표기를 고친다. 필요한 것:
  - 제작자(the-hideout, tarkov.dev 기여자, 맵별 작성자)
  - 원본 저장소 링크와 CC BY-NC-SA 4.0 링크
  - 바꾼 점(층 숨김, 색 변경, 비용 격자 생성)
  - 바뀐 지도와 비용 격자도 CC BY-NC-SA 4.0이라는 표시
  - 데이터 출처(tarkov.dev API)를 따로 표기
- [ ] **F2** 위키 출처 표기를 고친다. 필요한 것:
  - 글: 문서 제목·링크, 위키 기여자, CC BY-NC-SA **3.0** 링크, "발췌"
  - 사진: 원본 링크, 권리는 각 권리자(대부분 BSG)
- [ ] **F3** 의존성 라이선스 고지(`licenses.txt` 등)를 배포물에 넣는다. React·react-dom·scheduler(MIT), Leaflet(BSD-2), Pretendard·IBM Plex(OFL).
- [ ] **F4** 비공식·권리 고지와 연락처를 하단이나 정보 페이지에 둔다. "BSG와 무관, 승인·후원 없음, 요청 시 내림". 이름·도메인·앱 이름에 "Tarkov"를 쓰지 않는다.
  - **사용자 결정(2026-11-22)**: 사이트 이름은 **"Tarkov Route"** — 이름에 "Tarkov"를 쓰는 위험(상표, BSG의 SPT 경고 선례)을 알고 받아들임. 그래서 이 항목의 비공식·권리 고지와 "요청 시 즉시 변경·내림" 문구를 반드시 넣고, 대체 이름·도메인을 미리 정해 둔다. 연락처 `tarkovroute.contact@gmail.com`.
- [ ] **F5** 개인정보 처리방침을 게시한다. 첫 화면 하단과 로그인 버튼 옆에 링크하고, 4-2 표의 항목을 모두 넣는다. 보호책임자 실명 공개 여부는 사용자가 정한다.
- [ ] **F6** [계정 삭제]가 실제 프로젝트에서 동작하는지, 삭제·열람 요청 이메일이 처리방침에 있는지 확인한다.
- [ ] **F7** 로그인 제공자 설정:
  - 사용자 결정(2026-11-22)에 따라 사이트 이름은 Tarkov Route다. OAuth 앱 이름에 "Tarkov"가 들어가면 Google 브랜드 검토에서 막힐 수 있다 — 막히면 OAuth 앱 표시 이름만 상표 없는 이름으로 바꾼다(사이트 이름은 그대로).
  - Google·Discord 콘솔에 처리방침 URL 등록
  - Google 앱 In production, 승인된 도메인·홈페이지 설정
  - 앱 이름에 Tarkov·Google·Discord 없음
- [ ] **F8** (TarkovTracker 가져오기를 공개 빌드에 넣을 때) 운영자에게 공개 중계를 확인하고, User-Agent를 보내고, 토큰과 응답을 기록하지 않는다. 확인 전에는 공개 빌드에서 숨긴다.

**권장(7)**

- [ ] **R1** IBM Plex를 사이트 파일에 넣고 Google Fonts 호출을 없앤다(OFL 파일 함께).
- [ ] **R2** Supabase를 서울 리전으로 만든다. 관리자 계정(Supabase, GitHub, 호스팅)은 2단계 인증.
- [ ] **R3** 호스팅은 Cloudflare Pages(광고 대비). Supabase가 멈췄을 때 오프라인 문구가 뜨는지 확인한다.
- [ ] **R4** 짧은 이용약관(비공식, 보증 없음, 루트는 참고용, CC 자료 조건, 만 14세 미만 로그인 불가, 계정 삭제).
- [ ] **R5** 게임 로그 연결 칸에 "BSG 공식 허용 아님, 로그 읽기만, 이 기기 밖으로 안 나감"을 알린다.
- [ ] **R6** 랩 지도 타일 미리보기를 공개 빌드에서 빼거나 tarkov.dev에 확인한다.
- [ ] **R7** 로그인 버튼은 Google·Discord 공식 모양(로고 색 변경 없음).

**유지(이미 지킴)**
- 사이트 이름·도메인에 "Tarkov"를 쓰지 않는다.
- 게임 클라이언트 파일·메모리와 그 파생물을 쓰지 않는다.
- 위키 사진을 다시 올리지 않는다.
- EFT Library는 사실만 쓴다.
- 위키·EFT Library 수집은 빌드 때만, 느리게, 설명을 담은 User-Agent로 하고 봇 검사를 우회하지 않는다.
- 게임 로그와 TarkovTracker 토큰은 서버에 올리지 않는다.
- RLS, 서비스 키는 서버 함수에만 둔다.

**나중**
- 수익화 전 7장 표.
- 자체 지도를 다시 시작할 때: SPT를 쓰지 않는다, 스크린샷 좌표 사용 여부를 정한다.
- 영어판·EU 광고·분석 도구를 넣을 때 GDPR을 다시 본다.
- 유출 대응 순서를 한 장으로 적어 둔다.
- 탈출 조건을 EFT Library가 아닌 출처로 교차 확인한다.
