# SDD ledger — plan: docs/superpowers/plans/2026-11-16-tarkov-tracker-sync.md

Pre-flight: T1 produces TrackerProgress → T2 diffProgress consumes it (same shape, ok). T2 produces SyncDiff/applyMerge/applyFollow + failedTaskIds → T3 UI consumes. No conflicts.

## Task 1 — live check (2026-11-16, 1 read used)
- GET /progress (PVE token from main .env, not copied): 200, application/json, ETag present. Top keys: success, data, meta(self, gameMode).
- data keys: tasksProgress, taskObjectivesProgress, hideoutModulesProgress, hideoutPartsProgress, tradersProgress, displayName, userId, playerLevel(number), gameEdition(number), pmcFaction(USEC|BEAR).
- tasksProgress: 15 items, complete 13, failed 0, invalid 0; item keys seen: id, complete.
- CORS: OPTIONS 204, Access-Control-Allow-Origin is fixed to https://tarkovtracker.org for every Origin tried (localhost:5184, localhost:5173, example.com, null). Allow-Headers Content-Type,Authorization,If-None-Match; Expose ETag, Retry-After, X-RateLimit-*.
- BLOCKED: browser calls from localhost:5184 (and any non-tarkovtracker.org origin, incl. future static host) will fail CORS. Per plan, stopped; proxy option needs user decision.

## 사용자 판정 (2026-11-16) — CORS 막힘
- 제안 1번 채택: **개발 서버(Vite) 중계**. `/tt-api/*` → `https://api.tarkovtracker.org/*` (changeOrigin, 앞부분 제거, Authorization·If-None-Match 전달, ETag·Retry-After·X-RateLimit-* 반환, UA 'tarkov-route/... (personal quest-route tool)', 토큰 로그 금지).
- 앱 기본 주소: 개발 서버 `/tt-api`, 빌드 사이트는 "연동은 개발 서버에서만 됩니다" 안내만(호출 없음). `VITE_TT_API_BASE`(지금은 비움)로 공개용 중계 주소를 나중에 넣는다.
- 공개 사이트용 중계(Cloudflare 등)·TarkovTracker 허용 요청은 공개 준비(2026-11-28 이후) 때 정한다.
- 이번 범위: 중계 → 작업 1 나머지 → 작업 2 → 작업 3, 작업 3 끝에서 멈춤. 쓰기 API는 부르지 않는다.

## Task 1 — 중계·호출 (2026-11-16)
- scripts/tt-proxy.ts + vite.config.ts server.proxy. Origin·Referer·Cookie는 떼고 UA 'tarkov-route/0.0 (personal quest-route tool)'.
- 실제 확인(읽기 1회 추가, 누적 2): 5184 dev 서버 /tt-api/progress → 200, content-type·etag·x-ratelimit-{limit,remaining,reset} 헤더 통과. keys success,data,meta; tasks 15, complete 13, failed 0. dev 터미널 로그에 토큰 없음.
- src/app/tarkovTracker.ts: apiBase(설정값 > DEV /tt-api > null), fetchProgress, writeTaskState, tokenMode, maskToken, errorText. 오류 종류에 'unavailable'(빌드 사이트) 추가.
- 시험 15개 통과.

## Task 2 — 차이·적용 (2026-11-16)
- state.ts: failedTaskIds(옛 형식 []), applyProgress 액션, Progress 타입 export, TRACKER_KEY 설정 load/saveTracker.
- availability.ts: questState(…, failed) — 실패 기록은 잠김(이유 kind 'failed', "실패한 퀘스트"), complete > failed > active. failed 조건 충족에 실패 기록 반영. questFilter·ProgressSettings에 failedTaskIds 연결.
- trackerSync.ts: diffProgress/applyMerge/applyFollow/previewLines/hasChanges. 합치기는 우리 완료 유지, 완료>실패, 진행 중에서 닫힌 것 제거.
- 시험 257개 통과(tests/app).

## Task 3 — 화면 (2026-11-16) — 사용자 확인 대기에서 멈춤
- TrackerSync.tsx: TrackerSection(토큰 가림 앞 4자, PvE/PvP 표시, 안내·링크, 가져오기, 자동 가져오기·쓰기 체크 기본 꺼짐, 마지막 시각, 빌드 사이트 안내), TrackerPreview(합치기/따르기/취소, Escape는 미리보기만 닫음), Toast.
- Planner: 수동 가져오기는 ETag 없이(늘 미리보기), 자동은 페이지당 1회·ETag 사용·변화 없으면 알림만. 적용 후 ETag·시각 저장. 쓰기 켜짐 시 완료/완료 취소/레이드 완료 기록에서 writeTaskState(이미 그 상태면 안 씀), 실패는 알림.
- 브라우저 확인(5184, 읽기 1회 추가, 누적 3): 미리보기 "완료 +13, 우리에만 0, 실패 +0, 레벨 미입력→32, 진영 미입력→USEC"(모르는 id 0). 합치기 후 상태 개수 진행 중0·수락 가능300·잠김203·완료0 → 0·242·231·13. 콘솔·dev 로그에 토큰 없음. 쓰기 API 미호출.
- 열린 질문: 일괄 쓰기 엔드포인트 미확인 → 연쇄 완료(선행 포함)는 퀘스트마다 POST(쓰기 한도 100/일). 사용자 판정 필요.
- 전체 시험 52 파일 / 756개(+토큰 helper 1) 통과, tsc·oxlint·build 통과.

## 사용자 판정 (2026-11-17) — 작업 3 확인
1. 쓰기 기능은 **꺼 둔다(a)**: 기록은 TarkovMonitor가 하고 이 사이트는 가져오기만 한다. 숨기기가 아니라 **제거**: 화면의 "완료를 TarkovTracker에도 기록" 체크, `writeTaskState`, Planner의 쓰기 연동(writeThrough), 설정의 `writeEnabled`(옛 저장값은 읽을 때 버림). 안내 문구 "기록은 TarkovMonitor가 합니다(TarkovTracker 토큰 + Monitor 설치)" + 링크 https://github.com/the-hideout/TarkovMonitor 추가. 403 문구는 "이 토큰에 읽기 권한(GP)이 없습니다".
   - 계획서의 쓰기 관련 항목(Goal의 "TarkovTracker에도 기록", Global Constraints "쓰기 기본 꺼짐", 작업 1 `writeTaskState` 인터페이스·시험, 작업 3 "쓰기 켜짐" 칸·동작, 작업 3 열린 질문 "일괄 쓰기 엔드포인트")은 **사용자 결정으로 제외**.
2. 화면은 승인.

## Task 4 — 판정 반영 (2026-11-17)
- 위 제거 반영. 시험 52 파일 / 755개 통과(writeTaskState 시험 1개 제거), tsc·oxlint·build 통과.
- 검토 워커(Opus 5.5, 보고만): Critical 0, Important 1, Minor 5. 토큰 노출·Review Focus 1~4 통과.
  - 고침: Important(그래프 null에서 가져오기 막음, 따르기 안내 수 `followUncompletes`), Minor(import.meta.env 칸만 읽기, 중계 GET만, 토큰 변경 경쟁, 쓰기 흔적 주석·시험·계획서 표).
  - 남김: 실패 기록은 따르기로만 풂(설계대로), 미사용 오류 종류 'cors'.
- 시험 52 파일 / 757개, tsc·oxlint·build 통과. dev 5184에서 POST /tt-api/... → 404 확인. 결과 문서 작성.
