# TarkovTracker 연동(4-B) — 결과

계획서: `docs/superpowers/plans/2026-11-16-tarkov-tracker-sync.md` · 원장: `.superpowers/sdd/2026-11-16-tarkov-tracker-sync/progress.md` · 브랜치 `noveeda/tarkov-tracker`

## 만든 것

- **가져오기만 한다.** 진행 상황 창의 "TarkovTracker 연동" 칸에서 API 토큰(이 브라우저 로컬 저장소 `tarkov-route.v1.tarkovTracker`에만 저장, 화면에는 앞 4자만)을 넣고 [가져오기]를 누르면 미리보기(완료 +N, 우리에만 완료 N, 실패 +N, 레벨·진영, 우리 데이터에 없는 퀘스트 N)를 보이고 [합치기(추천)] / [TarkovTracker 그대로 따르기] / [취소]를 고른다.
- 합치기는 우리 완료를 지우지 않는다(우리 ∪ TarkovTracker). 따르기는 미리보기에서 고를 때만, "우리 완료 중 N개를 완료에서 풉니다"를 applyFollow와 같은 기준으로 보인다.
- 실패한 퀘스트는 `failedTaskIds`로만 저장하고 4-A 판정에 넣는다(실패 = 잠김 "실패한 퀘스트", 그 실패를 요구하는 분기는 열림). 완료 > 실패 > 진행 중.
- "사이트를 열 때 자동으로 가져오기"(기본 꺼짐): 페이지당 1회, ETag 사용, 바뀐 것이 없으면 알림만.
- 오류(401·403·429·연결 실패·응답 모양)에서는 진행 상황을 건드리지 않고 문구만 보인다. 429는 Retry-After를 분으로.
- 퀘스트 그래프를 못 읽은 상태에서는 가져오기를 막는다(따르기가 우리 기록을 모두 푸는 것을 막음).

## 사용자 결정

- **쓰기 기능 제거(2026-11-17)**: 기록은 TarkovMonitor(https://github.com/the-hideout/TarkovMonitor)가 하고 이 사이트는 가져오기만 한다. `writeTaskState`, "완료를 TarkovTracker에도 기록" 체크, Planner의 쓰기 연동, `writeEnabled` 설정을 없앴다(옛 저장값은 읽을 때 버림). 화면에 "기록은 TarkovMonitor가 합니다(TarkovTracker 토큰 + Monitor 설치)" 안내와 링크. 계획서의 쓰기 관련 Review Focus·시험은 사용자 결정으로 제외. 개발 서버 중계도 GET(·HEAD·OPTIONS)만 넘기고 그 밖은 404.
- **CORS 중계(2026-11-16)**: TarkovTracker API는 `Access-Control-Allow-Origin`이 https://tarkovtracker.org로 고정이라 브라우저가 직접 부를 수 없다. 개발 서버(Vite)가 `/tt-api/*` → `https://api.tarkovtracker.org/*`로 중계한다(Origin·Referer·Cookie 제거, UA `tarkov-route/0.0 (personal quest-route tool)`, 헤더·토큰 로그 없음). 빌드 사이트는 "연동은 개발 서버에서만 됩니다" 안내만 하고 부르지 않는다.
- **공개 사이트에서는 CORS 때문에 중계가 필요하다(2026-11-28 이후 결정).** 공개용 중계(Cloudflare Worker 등) 또는 TarkovTracker 쪽 허용 요청을 그때 정하고, 주소는 `VITE_TT_API_BASE`로 넣는다(지금은 비움).

## 확인

- 실제 API 호출: 읽기 3회(응답 모양·CORS 확인 1, 중계 확인 1, 브라우저 미리보기 1). 쓰기 0회. 토큰 값·displayName은 저장소·원장·로그·캡처에 남기지 않았다.
- 브라우저(5184): 미리보기 "완료 +13, 우리에만 0, 실패 +0, 레벨 미입력→32, 진영 미입력→USEC", 합치기 후 상태 개수 진행 중·수락 가능·잠김·완료 0·300·203·0 → 0·242·231·13. 화면은 사용자 승인(2026-11-17).
- 중계: `POST /tt-api/progress/task/x` → 404(넘기지 않음).
- `npx tsc -b`, `npx vitest run`(52 파일 / 757개), `npm run lint`, `npm run build` 통과. 빌드 번들에 `VITE_*` 값·토큰 없음(`import.meta.env` 전체 대신 `DEV`·`VITE_TT_API_BASE`만 읽음).

## 검토(Opus 5.5 워커, 보고만)

Critical 0, Important 1, Minor 5.
- 고침 — Important: 그래프 없음(null)에서 가져오기·따르기 가능, 따르기 안내 수가 실제보다 적음 → 가져오기 막음, `followUncompletes`로 수 계산(시험 추가).
- 고침 — Minor: `import.meta.env` 전체 참조(VITE_* 번들 유입 위험), 중계가 모든 메서드를 넘김, 가져오는 중 토큰 변경 경쟁(이전 토큰 결과 버림), 쓰기 흔적 주석·시험 예시·계획서 표.
- 남김 — 실패 기록을 합치기로 풀 수 없음(풀려면 따르기). 설계대로. 쓰이지 않는 오류 종류 `'cors'`(브라우저가 CORS와 네트워크를 구분해 주지 않음)는 그대로 둠.

## 남은 일

- 공개 사이트용 중계(2026-11-28 이후 결정).
- 사용자 검증: http://localhost:5184
