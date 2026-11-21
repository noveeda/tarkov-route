# 보안 점검 요약 (2026-11-21)

공개 배포 전에 Cloudflare가 공개한 보안 스킬 `security-audit`(cloudflare/security-audit-skill c1c8a8c)을 **전체 점검 모드**(standard)로 6단계까지 돌린 결과다. 사람이 읽을 요약이며, 원본 기록은 저장소 밖 `~/security-audit-skill/tarkov-route/run-1/`에 있다(REPORT.md, findings.json, NEEDS-VALIDATION.md, coverage-ledger.json).

## 대상과 방법

- **대상**
  - main `d40a6ff` 전체
  - 병합 전 브랜치 `noveeda/game-log-sync` `11a4e42`: 게임 로그 통로 플러그인, 경로·Host/Origin 검사, IndexedDB 저장
  - `noveeda/streets-map` `78c15ea`의 공용 변경: 벽·출입구 저장 플러그인, WallEditor, vite.config, 빌드 스크립트
  - `docs/canvases/accounts-sync.md`: 구현 전이라 설계 검토로만 봤다
- **실행 제한**: 이 Windows PC에서는 OS 수준 샌드박스를 보장할 수 없다. Docker 데몬이 꺼져 있고, Windows Sandbox가 없고, WSL은 격리되지 않는다. 그래서 대상 코드(시험, 개발 서버, 빌드 스크립트)는 **하나도 실행하지 않았다**. 확인은 모두 소스 읽기다. 설치된 `node_modules`의 Vite·Leaflet·React·resvg 소스도 포함한다. tarkovtracker.org, tarkov.dev, Supabase 같은 외부 서비스에는 요청을 보내지 않았다.
- **에이전트**: 정찰 4, 점검 8(2회), 범위 점검 3, 후보 검증 9, 최종 기록 검증 8. 같은 후보를 서로 다른 에이전트가 두 번 따로 확인했다.
- 실제 토큰 값과 로그 값은 이 문서와 보고서 어디에도 적지 않았다. 변수 이름만 적었다.

## 결론

- **확정된 취약점은 없다**: 심각 0 · 높음 0 · 중간 0 · 낮음 0. 대상 코드를 실행하지 못했기 때문에, 스킬 규칙상 실제 동작을 관찰해야 하는 "확정"은 나올 수 없었다.
- **검증 필요 8건**: 소스로 경로가 확인된 후보다. 확정을 막는 것은 실행 환경과 브라우저·Windows 정책 사실뿐이다. 스킬 규칙에 따라 심각도는 매기지 않고 **우선순위**만 단다.
- **공개 전 필수 3건**: 아래 표의 1·2·3번이다.
- 정적 사이트 쪽 코드(위키 글·이미지·링크 표시, Leaflet 마커, TarkovTracker 토큰 처리, 응답 검증)에서는 문제가 나오지 않았다.
- 문제는 대부분 **개발 서버**(로컬 통로)와 **외부 원본을 그대로 쓰는 빌드**에 있다.

## 발견 사항(검증 필요 8건)

심각도 열이 "미확정"인 것은 스킬 규칙 때문이다(확정되지 않은 기록에는 심각도를 붙이지 않는다). 우선순위 P1은 바로, P2는 공개 준비 중에 하면 된다. 위치는 브랜치가 적힌 것 말고는 main 기준이다.

| # | 내용 | 위치 | 영향 | 가장 작은 수정 | 공개 전 필수 | 심각도 / 우선순위 |
|---|---|---|---|---|---|---|
| 1 | 게임 로그 통로의 localhost 확인이 **Origin 없는 교차 사이트 GET**을 통과시킨다 | game-log-sync `scripts/vite-game-log-plugin.ts:118-126` (`isLocalRequest`, 120행 `origin === undefined → true`) | 개발 서버가 켜진 동안 사용자가 방문한 아무 사이트가 `<img>`·이동으로 `/game-log/*`를 부를 수 있다. dir·session·name을 마음대로 골라 개발 서버의 파일 작업을 일으킨다. 응답은 못 읽지만 상태 코드(200/404/400)로 로컬 상태를 추측할 여지가 있다. 2번이 웹에서 닿는 통로가 이것이다 | `sec-fetch-site`가 있는데 `same-origin`·`none`이 아니면 403. `serverFetch`(`src/app/useGameLog.ts:44`)가 사용자 정의 헤더(예: `x-tarkov-route: 1`)를 보내고 서버는 그 헤더를 요구한다. 거부 시험을 추가한다 | **예**. 캔버스상 공개 때 같은 통로를 도우미 프로그램이 제공한다. game-log-sync 병합 전에 고치는 게 가장 쉽다 | 미확정 / **P1** |
| 2 | `?dir=`가 **UNC·장치 경로**(`\\host\share`, `\\?\…`)를 받아 검사 전에 `statSync`·`readdirSync`를 한다 | game-log-sync `scripts/vite-game-log-plugin.ts:81-87, 152` (`hasSessionFolders`는 `isAbsolute`만 본다) | Windows가 그 호스트에 SMB/WebDAV로 접속하면서 개발자의 Windows 로그온 인증(NTLM 응답)을 보낼 수 있다(오프라인 크래킹·릴레이). 1번을 거치면 아무 사이트나 일으킬 수 있다 | `root()`에서 요청으로 온 dir은 드라이브 문자 경로(`/^[A-Za-z]:[\\/]/`)일 때만 받는다. 아니면 fs 호출 없이 null. UNC·`\\?\`·`\\.\` 시험을 추가한다 | **예**(1번과 같은 이유) | 미확정 / **P1** |
| 3 | 외부 지도 SVG를 **걸러내지 않고 `public/`에 복사**해 사이트 출처에서 내보낸다 | `scripts/build-maps.ts:19-27, 104, 136`, `scripts/build-cost-grid.ts:331-353`, `scripts/build-floor-grids.ts:242-243` | assets.tarkov.dev의 SVG에 스크립트가 들어오면(원본 변조나 주인 변경) 누군가 `https://<사이트>/data/<맵>/map.svg`를 직접 열었을 때 사이트 출처에서 실행된다. 그러면 TarkovTracker 토큰과, 계획된 Supabase 로그인 세션을 읽을 수 있다. 앱 안에서는 `<img>`로만 그려서 안전하다. 지금 캐시 25개에는 스크립트 표시가 없다(잠재 위험) | 빌드에서 script·foreignObject·iframe·object·embed, on* 속성, DOCTYPE/ENTITY, `#`이 아닌 href가 있으면 실패하게 한다. svgSource마다 sha256을 고정한다. 호스트를 정하면 `/data/*.svg`에 스크립트를 막는 헤더(`Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`)를 붙인다 | **예** | 미확정 / **P1** |
| 4 | 벽·출입구 **저장 통로가 호출자를 확인하지 않는다**(CSRF) | `scripts/vite-walls-plugin.ts:20-45`(세 브랜치 모두), streets-map `/__ground-walls/<id>`(`vite.config.ts:8-10`) | 방문한 아무 사이트가 text/plain POST로 git이 추적하는 `src/maps/shoreline-resort-walls.json`(streets-map은 `streets-of-tarkov-walls.json`도)을 스키마에 맞는 임의 내용으로 덮어쓴다. git diff에서 못 보면 다음 빌드 때 공개 경로 데이터에 들어간다. 코드 실행은 없다(숫자·고정 값만) | 1번과 같은 Host/Origin(+`sec-fetch-site`) 확인을 넣는다. `Content-Type: application/json`을 요구하고 WallEditor가 그 헤더를 보낸다. 교차 출처 거부 시험을 추가한다 | 아니오. 개발 PC 위험이지만 공개 데이터 무결성과 이어지니 바로 권장 | 미확정 / **P1** |
| 5 | 개발 서버가 `data/raw`의 **외부 원본 캐시(XML·SVG)를 같은 출처 문서로** 내보낸다 | `vite.config.ts:12`(`server.fs.deny` 없음), 캐시를 쓰는 곳: `scripts/eftlibrary.ts:129-132`, `scripts/build-maps.ts:24` | 원본에 스크립트가 들어오면 교차 사이트에서 `http://localhost:5173/data/raw/...`로 이동시켰을 때 개발 출처에서 실행된다. 토큰을 읽고 `/tt-api`·`/game-log`를 쓸 수 있다. 잠재 위험이다 | `server.fs.deny`에 Vite 기본값 6개와 `'**/data/raw/**'`를 둔다(배열이 통째로 바뀌므로 기본값을 다시 적는다). 또는 캐시를 프로젝트 루트 밖으로 옮긴다 | 아니오(권장, 한 줄 수정) | 미확정 / P2 |
| 6 | 그리드 빌드가 외부 SVG의 `<image href>`를 **resvg가 로컬·UNC 경로로 열게** 둔다 | `scripts/build-cost-grid.ts:165, 236, 262`(`paintSubtree`가 속성을 다 복사하고, `new Resvg`에 자원 정책이 없다). 호출하는 곳: `build-floor-grids.ts:99,125`, `draft-resort-walls.ts:276,286`, streets-map `draft-ground-walls.ts:54` | 원본 SVG가 UNC href를 넣으면 빌드할 때 NTLM 응답이 새어 나갈 수 있다. 로컬 이미지 경로를 넣으면 그 그림의 윤곽이 `cost-grid.bin`에 섞여 공개된다. 지금 캐시에는 image 요소가 없다(잠재 위험) | 파싱 직후 `image`·`feImage` 요소나 `#`으로 시작하지 않는 href가 있으면 throw(조용히 지우지 말고 실패시킨다). 고정 시험을 추가한다 | 아니오(권장) | 미확정 / P2 |
| 7 | **Vite 8.3.7 자체**가 요청 경로로 UNC `statSync`를 한다 | `node_modules/vite/dist/node/chunks/node.js:18016-18019`(`checkLoadingAccess`가 거부 전에 `isFileReadable`), 진입: `/@id//<host>/share/x.svg?import` | 게임 로그 플러그인이 없는 main·streets-map에서도, 교차 사이트 `<img>`가 개발 서버를 공격자 SMB 호스트에 접속시킬 수 있다(2번과 같은 결과, 뿌리는 다르다) | 개발 전용 작은 플러그인: configureServer 미들웨어에서 해석한 경로에 백슬래시가 있거나 `/@id/`·`/@fs/` 뒤가 `//`로 시작하면 400. 같은 플러그인에서 `sec-fetch-site: cross-site` 비문서 요청을 거부한다. Vite에 업스트림 보고도 검토한다 | 아니오(권장) | 미확정 / P2 |
| 8 | Vite가 허용 범위 밖 파일이 **있으면 403, 없으면 200**이라 파일 존재 여부를 알려 준다 | `node.js:18016-18031`(denied와 fallback이 갈린다), 진입: `/@fs/C:/<경로>` | 브라우저가 403과 200을 구별하게 해 주면, 방문한 사이트가 개발 PC의 파일 존재 여부(사용자 이름 추측 등)를 알 수 있다. 내용은 새지 않는다 | 7번과 같은 교차 사이트 거부 미들웨어 | 아니오(권장) | 미확정 / P2 |

### 한 번에 막는 방법

1·4·7·8번은 모두 "방문한 다른 사이트의 요청이 로컬 개발 서버까지 온다"는 같은 문을 쓴다. 2번도 1번을 거쳐 그 문을 쓴다. 개발 전용 플러그인 하나로 `Sec-Fetch-Site: cross-site` 요청(문서 이동 제외)과 백슬래시·`//` 경로를 맨 앞에서 거부하면 이 다섯 건의 웹 진입이 한꺼번에 막힌다. 개별 수정(1·2·4번)도 해 두는 것이 좋다. Fetch Metadata를 보내지 않는 브라우저가 있을 수 있기 때문이다.

### 확정하려면(사용자 확인 사항)

- **브라우저**: 평소 쓰는 브라우저와 버전, 그리고 그 브라우저의 Local Network Access(공개 사이트 → localhost 요청 허락 창) 동작. Chrome/Edge 최신판에서 이 요청이 막히거나 허락을 묻는다면 1·4·5·7·8번의 웹 진입은 그 브라우저에서 크게 줄어든다. 주소 이동은 예외일 수 있다.
- **Windows**: 2·6·7번이 실제 인증 유출로 이어지는지. `Get-Service WebClient`, 바깥으로 나가는 TCP 445 차단 여부(방화벽·ISP), `Get-SmbClientConfiguration | Select BlockNTLM`, "Restrict NTLM: Outgoing NTLM traffic to remote servers" 정책.
- **격리 실험**: 인터넷이 없는 일회용 VM에서 가짜 데이터로 재현한다. 단계는 NEEDS-VALIDATION.md의 각 항목에 있다.

## 보안 문제가 아니라고 판정한 것

- **게임 로그 자동 읽기가 가장 최근 프로필을 미리보기 없이 합친다**(game-log-sync `src/app/useGameLog.ts:60, 153-158, 295-300`). 프로필을 직접 고르지 않으면, 같은 Logs 폴더에 다른 프로필(PvE/PvP, 다른 Windows 계정)의 새 기록이 생겼을 때 그 프로필의 퀘스트 상태가 조용히 합쳐진다. 완료한 퀘스트가 다시 열릴 수도 있다. 권한 경계를 넘지 않으므로 보안 문제는 아니다. 로그를 쓰는 쪽은 게임이고 영향은 내 진행 상황뿐이다. 하지만 캔버스 Safeguard(`docs/canvases/game-log-sync.md:81`, "다른 프로필 이벤트를 적용하지 않는다")를 어기는 **기능 버그**다. 수정: `applyPreview`에서 미리보기한 프로필을 `settings.profileKey`로 저장한다. 자동 읽기에서 프로필이 바뀌면 바로 적용하지 않고 미리보기를 연다. 토스트에 다시 연 퀘스트 수를 넣는다.

## 설계 검토: 계정 동기화(accounts-sync, 구현 전)

코드가 없어서 발견 사항이 아니라 **구현할 때 지킬 통제**로 정리했다. 캔버스상 첫 공개에 들어가므로 "예" 항목은 공개 전에 갖춰야 한다.

| # | 위험 | 필요한 통제 | 공개 전 필수 |
|---|---|---|---|
| D1 | RLS가 빠지거나 반쪽이다. UPDATE에 `WITH CHECK`가 없으면 `user_id`를 남의 값으로 바꿔 쓸 수 있다 | 세 테이블 모두 RLS를 켠다. select·insert·update·delete마다 `to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))`. `user_id … default auth.uid() references auth.users on delete cascade`. anon에는 정책을 주지 않는다. A 토큰으로 B 행 4종 작업이 모두 거부되는지, anon만으로는 0행인지 시험한다 | 예 |
| D2 | OAuth 리디렉트 허용 목록에 와일드카드를 넣으면(예: `*.pages.dev`) 계정을 가로챌 수 있다 | Site URL은 공개 주소 하나. Redirect URLs는 공개 주소와 고정 개발 포트만 정확히 적는다. 클라이언트는 `flowType: 'pkce'`. 미리보기 배포 주소는 넣지 않는다 | 예 |
| D3 | supabase-js는 세션 토큰을 localStorage에 둔다. 같은 출처의 스크립트 하나만 돌아도 계정을 탈취당한다(3번 SVG와 이어진다) | 공개 호스트에 CSP를 건다(`public/_headers`): `script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`, `connect-src`는 Supabase·필요한 곳만 | 예 |
| D4 | 계정 삭제 함수가 본문의 `user_id`를 믿는다 | `verify_jwt`, POST만, `auth.getUser(jwt)`의 id만 지운다. FK cascade. CORS는 공개 주소만. service_role은 함수 환경 변수에만 둔다. 되돌릴 수 없다는 확인을 받는다 | 예 |
| D5 | 같은 이메일의 구글·디스코드 계정이 자동으로 연결된다 | 자동 연결이 **인증된 이메일**에만 일어나는지 확인한다. 불확실하면 수동 연결만 허용한다 | 예(확인) |
| D6 | 로그아웃해도 로컬 기록이 남는다. 다음 사람이 로그인하면 이전 사람 기록이 합쳐진다 | 로컬 기록에 마지막 동기화 계정 id를 적는다. 다른 계정이면 미리보기와 선택을 강제한다. 로그아웃할 때 지울지 묻는다 | 권장 |
| D7 | `data jsonb`·`map_id`에 크기 제한이 없어 무료 할당량이 채워질 수 있다 | `check (pg_column_size(data) < 65536)`, `map_id`를 알려진 맵으로 제한, `mode in ('default','pve','pvp')` | 권장 |
| D8 | 토큰·로그·프로필 id를 빼는 목록으로 처리하면 새 필드가 생길 때 샌다 | 서버로 보낼 필드만 넣는 목록으로 직렬화한다. payload에 토큰·24자 hex가 없다는 시험을 둔다 | 예 |
| D9 | `SECURITY DEFINER` 함수·뷰는 RLS를 우회한다 | 쓰지 않는다. 배포 전에 Security Advisor 경고 0을 확인한다 | 예 |
| D10 | 손상된 서버 행이 화면을 깬다(권한 경계는 아님) | `state.ts`의 로컬 복원과 같은 형식 검사를 거친다 | 권장 |
| D11 | 제공자에게서 받는 이메일·이름(개인 정보) | 표시용으로만 쓰고 테이블에 복사하지 않는다. 안내 페이지에 저장 항목·보존 기간·삭제 방법을 적는다 | 예 |
| D12 | service_role이 `VITE_` 변수로 들어가 번들에 실린다 | `.env`에는 URL·anon 키만 둔다. 배포 전에 dist에서 `service_role`·`eyJ`를 검색한다 | 예 |

## 하드닝 메모(발견 사항 아님, 고르면 좋은 것)

- **공개 호스트 보안 헤더**: CSP·`_headers`가 어디에도 없다. D3·3번과 함께 공개 준비 때 넣는다(사실상 필수).
- `?debug=floors`(FloorDebug)가 프로덕션 번들에 들어간다(`src/app/MapView.tsx:75`). `import.meta.env.DEV`로 막는다.
- 가이드 링크·썸네일 URL을 클라이언트에서 다시 확인하지 않는다(`src/app/guideCard.ts:42`). 지금은 React의 `javascript:` 차단만 있다. 허용 접두사 검사를 넣는다.
- `npm run preview`도 `/tt-api` 중계를 띄운다(Vite가 `preview.proxy`를 `server.proxy`로 채운다). 원치 않으면 `preview.proxy: {}`.
- `VITE_TT_API_BASE`의 scheme을 검사하지 않는다. 공개용 중계를 쓰면 중계 운영자가 모든 사용자 토큰을 본다는 점을 문서에 적는다.
- 토큰 입력칸이 제어 컴포넌트라 React가 value 속성에 값을 비춘다(`src/app/TrackerSync.tsx:46-55`). 비제어 입력(ref)으로 바꾼다.
- `graph.tasks[id]`·`ROUTE_MAPS[id]` 조회를 `Object.hasOwn`으로 바꾼다(`constructor` 같은 이름 방지).
- `scripts/build-all.ts:9-11`이 `--map` 값을 셸 문자열로 넘긴다(`execSync`). `execFileSync` 배열 인자로 바꾼다.
- streets-map 브랜치의 `.gitignore`에는 `.env` 규칙이 없다(오래된 기준). 그 워크트리에 `.env`를 두기 전에 main을 병합한다.
- Google Fonts CSS가 방문자 IP를 Google에 넘긴다. 이미 하는 Pretendard처럼 IBM Plex도 직접 올린다.
- 게임 로그(game-log-sync):
  - realpath 검사 뒤 경로로 다시 연다(TOCTOU). 연 descriptor로 확인하고 읽는다.
  - Host 헤더만으로 로컬을 판정한다. `req.socket.remoteAddress`도 본다.
  - localhost의 모든 포트 Origin을 허용한다. 자기 포트만 허용한다.
  - `X-Content-Type-Options: nosniff`를 붙인다.
  - `reg`를 절대 경로(`%SystemRoot%\System32\reg.exe`)로 부른다.
  - 연결 끊기 뒤에도 진행 중이던 읽기가 IndexedDB에 다시 쓴다. 세대 번호로 버린다.
  - IndexedDB 데이터를 형식 검사 없이 쓴다.
  - 연결을 끊어도 `logsDir`(사용자 폴더 경로)가 남는다.
- 벽 통로: 좌표가 Infinity로 넘친다(`src/engine/walls.ts:96-118`). 본문 크기 제한이 없다. 쓰기가 원자적이지 않다.
- Vite 내장 `/__open-in-editor`를 교차 사이트에서 부를 수 있다. 에디터만 열고, UNC는 거부된다.
- `scripts/build-quest-locations.ts`가 위키 문자열을 그대로 `docs/superpowers/specs/2026-11-16-quest-locations.md`에 넣는다. 에이전트가 이 문서를 지시로 읽을 수 있으니 따옴표나 코드 블록으로 감싼다.
- `public/data/quest-locations.json`은 클라이언트가 쓰지 않는데 공개 파일에 실린다.

## 점검 범위와 한계

- 점검 단위 24개: 이상 없음 11, 후보 9(→ 검증 필요 8, 기각 1), 막힘 1, 보류 2, 해당 없음 1(설계 문서).
- **막힘**: 의존성 162개의 알려진 취약점(CVE) 여부. 네트워크가 금지되어 `npm audit`을 못 했다. 신뢰할 수 있는 환경에서 `npm audit`(또는 오프라인 OSV 검사)을 한 번 돌려야 한다. 특히 vite 8.3.7, vitest 5.1.0, fast-xml-parser 5.12.0, esbuild를 본다.
- **보류(예산)**: Vite가 `data/raw` 캐시 파일의 sourcemap 주석을 따라 내용이 지정한 경로(로컬·UNC)를 읽는지는 범위 점검자가 찾았지만 이번 예산(에이전트 36회)으로는 다루지 못했다. 5번 수정(`data/raw`를 fs.deny하거나 루트 밖으로 옮기기)이 그 입구를 막을 것으로 보지만 확인하지 않았다. 다음 점검의 1순위다.
- **보류(예산)**: 교차 사이트 요청 문자열이 Vite 로그(공개 경로 경고, 잘못된 URI 경고, 접근 거부 로그 등)를 거쳐 제어 문자가 지워지지 않은 채 개발 서버 터미널(Orca 터미널)에 찍히는 문제. 터미널 이스케이프 시퀀스가 주입될 수 있다(`node_modules/vite/dist/node/chunks/node.js:20275, 20394-20402`). 빌드 스크립트가 위키·tarkov.dev 문자열을 콘솔에 찍는 경로도 같다. 최종 범위 점검자가 찾았다. 위의 교차 사이트 거부 미들웨어와, 찍기 전에 제어 문자를 지우는 처리로 막힌다. 다음 점검 2순위다.
- 범위 밖: 컴파일된 네이티브 코드 내부(rolldown 해석기, resvg 내부), 배포 환경(아직 없음).
- 최종 범위 점검(final-clean critic): 단위 1개를 더 찾았다(위의 터미널 보류 건). 그래서 이번 점검은 "깨끗한 범위 점검"으로 끝나지 않았다. 남은 기록은 모두 독립 검증 두 번(후보 검증, 최종 기록 검증)을 통과했다.
- 이번이 첫 점검이다(이전 기록 없음). 한 번의 점검으로 모든 문제를 찾았다고 보장하지 않는다.

## 산출물

- 저장소 밖: `C:\Users\User\security-audit-skill\tarkov-route\run-1\`
  - `REPORT.md`: 전체 보고서
  - `NEEDS-VALIDATION.md`: 8건의 추적 경로·근거·막힌 이유·재현 계획
  - `findings.json`: 스킬 스키마 기록 9건(검증기 통과)
  - `coverage-ledger.json`: 점검 단위 24개(검증기 통과)
  - `architecture.md`, `run-metadata.json`
- 저장소 안: 이 문서
