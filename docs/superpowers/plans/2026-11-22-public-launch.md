# 첫 공개 준비(Tarkov Route) — 계획

- 작성: 2026-11-22 · 상태: **사용자 검토 대기**
- 근거:
  - 법적 검토: `docs/legal/2026-11-21-legal-review.md`(필수 F1~F8, 권장 R1~R7)
  - 보안 점검: `docs/security/2026-11-21-security-audit-summary.md`(검증 필요 1~8, 설계 통제 D1~D12, 하드닝 메모)
  - 로그인·저장: `docs/canvases/accounts-sync.md`(4-C)
  - 게임 로그: `docs/canvases/game-log-sync.md`
- 사용자 결정:
  - 사이트 이름 **Tarkov Route**(상표 위험 감수, 2026-11-22)
  - 연락처 `tarkovroute.contact@gmail.com`, 처리방침에는 이메일만
  - Supabase, 로그인 구글(1순위)·디스코드(2순위), 첫 공개에 로그인 포함
  - 무료·비상업 공개, 수익화는 2026-11-28 이후 따로

## 완료 기준

1. 공개 주소(Cloudflare Pages)에서 로그인 없이 루트 플래너 전체가 동작한다.
2. 구글·디스코드 로그인 후 진행 상황·설정·맵별 선택이 다른 기기에서 이어진다. 다른 사람 데이터는 읽을 수 없다(RLS 시험).
3. 법적 필수 F1~F7과 보안 공개 전 필수 3건, 설계 통제 D1~D5·D8·D9·D11·D12가 모두 반영되어 있다. F8은 TarkovTracker를 공개 빌드에서 숨기는 것으로 충족한다.
4. 개인정보 처리방침, 이용약관, 정보(출처·비공식 고지·라이선스) 페이지가 있다.
5. `npm audit`(또는 OSV) 결과를 확인했고, 고칠 수 있는 높음 이상이 없다.

## 공개 버전에 넣는 것 / 빼는 것

| 기능 | 공개 버전 | 이유 |
|---|---|---|
| 루트·지도·미션 카드·체크포인트·상태 필터·직접 입력 | 넣음 | 핵심 |
| 로그인·동기화(4-C) | 넣음 | 사용자 결정 |
| 게임 로그 자동 연결 | **빼고 안내만**("PC 도우미 프로그램 준비 중") | 공개 사이트는 방문자 PC 폴더를 읽을 수 없다. 도우미 프로그램은 다음 단계 |
| TarkovTracker 가져오기 | **숨김** | F8: 운영자 확인 전에는 공개 중계를 두지 않는다 |
| 벽·출입구 편집기, `?debug=floors` | 뺌 | 개발 전용(하드닝 메모) |
| 랩 지도 미리보기(타일) | 뺌 | R6 |

## 작업 묶음(워크트리)

### A. 개발 서버 막기 — `dev-hardening`
보안 1·2·4·5·7·8과 게임 로그 하드닝 메모를 막는다. 사용자가 개발 서버를 계속 쓰므로 공개와 별개로 필요하다. 게임 로그 브랜치 병합을 먼저 한다.
- 개발 전용 플러그인 하나로 맨 앞에서 거부한다:
  - `Sec-Fetch-Site: cross-site` 요청(문서 이동만 예외)
  - 백슬래시·`//`·UNC·장치 경로
- 게임 로그 통로:
  - Origin이 없는 요청은 `Sec-Fetch-Site` 또는 자기 포트로 판정한다.
  - `?dir`은 드라이브 문자 절대 경로만 받는다.
  - `req.socket.remoteAddress`를 확인한다.
  - `nosniff`를 붙인다.
  - `reg.exe`는 절대 경로로 부른다.
  - 확인한 descriptor로 읽는다.
  - 연결을 끊은 뒤 들어오는 쓰기는 버린다.
- 벽 저장 통로: 같은 판정을 쓰고, 본문 크기를 제한하고, 원자적으로 쓴다.
- `vite.config.ts`: `server.fs.deny`에 `data/raw`, `.env*`를 넣는다. `preview.proxy: {}`.
- 시험: 위 거부 조건마다 하나씩.

### B. 공개 빌드 정리 — `public-hygiene`
- **보안 3**: 외부 SVG를 `public/`에 넣기 전에 정리한다. `<script>`, `on*` 속성, `<foreignObject>`, 외부·`javascript:` href를 지우고 시험한다. 빌드 resvg에 자원 정책을 둔다(보안 6).
- **D3**: `public/_headers`에 CSP와 보안 헤더를 둔다. `connect-src`는 Supabase만 허용한다.
- 빌드 정리:
  - 개발 전용 코드를 `import.meta.env.DEV`로 막는다(FloorDebug, 편집기, 게임 로그 통로 원천 A, TarkovTracker 칸).
  - 공개 빌드에서는 게임 로그·TarkovTracker 자리에 안내 문구를 둔다.
- 하드닝:
  - 가이드 링크·썸네일 URL은 허용 접두사만 받는다.
  - 조회에 `Object.hasOwn`을 쓴다.
  - `build-all`을 `execFileSync`로 바꾼다.
  - 토큰 입력칸을 비제어로 바꾼다.
  - quest-locations 문서의 위키 문자열을 인용 처리한다.
  - `quest-locations.json`을 공개 파일에서 뺀다.
- **R1**: IBM Plex를 직접 올리고 OFL 파일을 함께 둔다. Google Fonts 호출을 없앤다.
- **R6**: 랩 타일 미리보기를 공개 빌드에서 뺀다.
- **F1·F2**: 출처 표기를 고친다.
  - 지도: 제작자, 원본 링크, CC BY-NC-SA 4.0 링크, 바꾼 점, 바꾼 결과물의 라이선스
  - 데이터 출처
  - 위키: 문서 링크, CC BY-NC-SA 3.0, 발췌 표시, 사진 권리자
- **F3**: 배포물에 `licenses.txt`를 넣는다(빌드 때 생성).
- **F4**: 모든 화면 하단에 "비공식 팬 사이트, BSG와 무관, 요청 시 즉시 변경·내림" + 연락처를 두고, **정보 페이지**를 만든다.
- **F5·R4**: **개인정보 처리방침**, **이용약관** 페이지(한국어). 들어갈 내용:
  - 처리 항목과 목적
  - 보존 기간과 삭제 방법
  - 위탁·국외 이전(Supabase 리전, Cloudflare)
  - 만 14세 미만 로그인 불가
  - 연락처(이메일만)
  - 로그·토큰은 수집하지 않는다는 점
- 시험: SVG 정리, URL 허용, 빌드 산출물 검사(`dist`에 `service_role`·`eyJ`·개발 전용 문자열 없음, D12).

### C. 로그인·저장(4-C) — `accounts-sync`
캔버스 `docs/canvases/accounts-sync.md`의 O 2~7을 따른다. 보안 설계 통제 D1~D12를 캔버스 S·E 칸에 먼저 반영한다(황금률).
- **RLS(D1)**: `with check`, `default auth.uid()`, cascade, 크기·값 제약(D7).
- **로그인 흐름**: PKCE, 리디렉트 정확 목록(D2), 계정 삭제 함수(D4), 자동 연결 확인(D5), 로컬 기록의 계정 구분(D6).
- **서버로 보내는 필드**: 허용 목록 직렬화(D8), `SECURITY DEFINER` 금지(D9), 형식 검사(D10), 이메일·이름은 표시용으로만(D11).
- **로그인 버튼**: 구글 → 디스코드 순서, 공식 모양(R7).
- **정책 시험**: 다른 사용자 행 접근 거부. Supabase 로컬(Docker 필요)이나 시험용 프로젝트로 한다.

### D. 배포 — 사용자 준비 + `launch`
- **사용자**(안내 문서 `docs/setup/launch.md`, 운영 계정 `tarkovroute.contact@gmail.com`):
  1. Supabase 프로젝트 만들기(**서울 리전**, R2)
  2. Google Cloud OAuth 클라이언트 등록(앱 이름, 처리방침 URL, In production — F7)
  3. Discord 개발자 앱 등록(F7)
  4. Cloudflare 계정 만들기, Pages 프로젝트 `tarkov-route` 만들기
  5. 모든 운영 계정에 2단계 인증
- **에이전트**:
  - GitHub Actions로 빌드·배포한다. 데이터는 빌드 때 만들거나 스냅샷을 쓴다.
  - 환경 변수는 URL·anon 키만 둔다.
  - `npm audit`을 돌린다.
  - 공개 주소에서 확인한다: CSP 동작, 두 브라우저 로그인 동기화, 계정 삭제.
- **공개 주소**: 처음에는 `tarkov-route.pages.dev`(무료). 도메인은 나중에 산다.

## 순서와 병렬

1. 게임 로그 자동 연결 마무리·병합(사용자 확인 → 검토 워커 → 병합)
2. **A와 B를 동시에** 진행한다. A는 개발 서버 파일 위주, B는 빌드·화면 하단·새 페이지 위주라 겹침이 적다.
3. **C는 B 다음**에 진행한다. 화면 하단, 처리방침 링크, CSP connect-src가 B에 있다. C를 시작할 때 사용자 준비 1~3(Supabase·OAuth)이 끝나 있으면 실제 확인까지 간다.
4. D(배포)는 A·B·C 병합 뒤에 한다.

## 사용자에게 필요한 것

- 지금: 이 계획 검토
- C 시작 전: Supabase·Google·Discord 등록(안내 문서를 따라). 이미 만든 운영 Gmail로 한다.
- 공개 직전: 처리방침·약관 문구 확인, 경고 대비 대체 이름 하나
