# TarkovTracker 연동(4-B) — 구현 계획

> **For agentic workers:** Orca 하위 워크트리 에이전트가 서브에이전트 없이 직접 따라간다(superpowers:executing-plans). 작업 3 끝에서 **사용자 확인을 받으러 한 번 멈춘다**. 끝나면 같은 워크트리에서 `orca orchestration worker-start --worktree current --agent claude --model claude-opus-5-5`로 검토 워커(보고만 함)를 띄우고 지적을 고친다(저장소 `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 사용자가 TarkovTracker API 토큰을 넣으면, 완료·실패한 퀘스트와 레벨·진영을 가져와 우리 진행 상황(4-A의 상태 필터)에 반영한다. 선택하면 우리 사이트에서 "완료"를 누를 때 TarkovTracker에도 기록한다.

**Architecture:** 브라우저가 `https://api.tarkovtracker.org`를 직접 부른다(사이트는 정적, 서버 없음). 토큰은 사용자 브라우저 로컬 저장소에만 둔다. 가져오기는 "바뀌는 점 미리보기 → 적용" 두 단계다. 순수 함수(응답 → 우리 진행 상황 차이)와 화면(설정 창의 연동 칸)으로 나눈다.

**Tech Stack:** 기존과 같다. 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` 9장 4-B. 4-A 저장 형식: `docs/superpowers/specs/2026-11-14-quest-availability-results.md`.

## 전제(2026-11-16 확인)

- API(TarkovTracker-API v0.1.2 OpenAPI, `docs/api.md`):
  - `GET /progress`: `Authorization: Bearer <토큰>`. 응답 `data`에 `tasksProgress: [{ id, complete, failed?, invalid? }]`, `taskObjectivesProgress: [{ id, complete, count?, invalid? }]`, `playerLevel`(1~79), `gameEdition`, `pmcFaction`('USEC' | 'BEAR'), `displayName` 등.
  - 쓰기: `POST /progress/task/{taskId}` 본문 `{ state: 'completed' | 'uncompleted' | 'failed' }`. 여러 개를 한꺼번에 쓰는 엔드포인트도 있다(OpenAPI 확인).
  - 권한: `GP` 읽기, `WP` 쓰기, `TP` 팀. 토큰은 게임 모드별(PVP_ / PVE_ / SZN_ 접두사).
  - 무료 한도: 하루 읽기 1,000, 쓰기 100. `ETag`와 `If-None-Match`로 304를 받을 수 있다(그래도 1회로 셈). `User-Agent`가 없으면 거부하는데, 브라우저는 자동으로 붙인다.
  - TarkovTracker에는 "받은(진행 중) 퀘스트" 상태가 없다(completed / uncompleted / failed만). 그래서 우리 "진행 중"은 계속 우리가 표시한다.
- 퀘스트 id는 tarkov.dev와 같다(TarkovTracker도 json.tarkov.dev를 쓴다).
- 사용자가 저장소 폴더에 `.env`(`TARKOV_TRACKER_PVE_TOKEN`)를 만들어 두었다. `.env`는 git 무시 대상이다(3eff516 다음 커밋). **사용자 토큰은 PvE용**이다.

## Global Constraints

- **토큰을 저장소·로그·캡처·원장에 남기지 않는다.** 에이전트가 실제 응답 모양을 확인할 때는 `.env`에서 읽어 쓰고, 출력은 키 이름과 개수만 남긴다(값·displayName 금지).
- 토큰은 브라우저 로컬 저장소(`tarkov-route.v1.tarkovTracker`)에만 둔다. 화면에 "이 브라우저에만 저장" 안내를 붙인다. 앱 번들에 `.env` 값을 넣지 않는다.
- 쓰기(우리 → TarkovTracker)는 **기본 꺼짐**. 사용자가 켜야 한다.
- 사용량: 자동 가져오기는 사이트를 열 때 한 번(켜 둔 경우)과 "가져오기" 버튼뿐이다. 레이드 중에 반복해서 부르지 않는다.
- 한국어 문구, A안 PDA 스타일, 세로 1080×1920 동작.
- 개발 서버 http://localhost:5184 (`npm run dev -- --port 5184 --strictPort`, Orca 터미널).
- 커밋 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 뒤 `git push origin <브랜치>`.

## Review Focus

1. **우리 기록을 덮어써서 잃음**: 가져오기가 우리 쪽에서만 완료한 퀘스트를 지우면 안 된다. 기본은 합치기(TarkovTracker 완료 ∪ 우리 완료)다. "TarkovTracker를 그대로 따르기"는 미리보기에서 사용자가 고를 때만 한다. 시험으로 막는다.
2. **실패 퀘스트**: `failed`인 퀘스트는 분기 퀘스트 판정(4-A `failedBy`)에 들어가야 한다. 실패를 완료로 바꾸지 않는다. `failedTaskIds`를 따로 둔다.
3. **모드 불일치**: PvE 토큰인데 우리 데이터는 PvP(regular)다. 퀘스트 id는 대부분 같지만 PvP 전용 퀘스트([PVP ZONE] 등)가 있다. 우리 그래프에 없는 id는 세고 무시하며, 미리보기에 "우리 데이터에 없는 퀘스트 N개"를 보인다.
4. **CORS·네트워크 실패**: 브라우저에서 API가 막히면(CORS, 401, 403, 429) 진행 상황을 건드리지 않고 이유를 보여 준다. 429는 `Retry-After`를 보여 준다.
5. **토큰 노출**: 화면에서는 토큰을 가린다(앞 4자만). 오류 메시지·콘솔 로그에 토큰을 찍지 않는다.

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/app/tarkovTracker.ts` | API 호출(`fetchProgress`; `writeTaskState`는 2026-11-17 사용자 결정으로 제외), 응답 검증, 오류 분류 |
| `src/app/trackerSync.ts` | 응답 → 우리 진행 상황 차이 계산, 합치기·따르기 적용(순수 함수) |
| `src/app/state.ts` | `failedTaskIds` 추가, 연동 설정 저장(토큰, 모드, 자동 가져오기, 쓰기 켜기, 마지막 ETag·시각) |
| `src/app/availability.ts` | 실패 퀘스트를 판정에 반영 |
| `src/app/ProgressSettings.tsx` | "TarkovTracker 연동" 칸, 미리보기 창 |

---

### 작업 1: API 호출과 응답 모양 확인

**Interfaces — Produces:**
```ts
export type TrackerMode = 'pvp' | 'pve';
export type TrackerProgress = {
  completed: string[]; failed: string[]; level?: number; faction?: 'USEC' | 'BEAR';
};
export type TrackerError = { kind: 'cors' | 'auth' | 'forbidden' | 'rate' | 'network' | 'shape'; retryAfterSec?: number; status?: number };
export async function fetchProgress(token: string, etag?: string): Promise<{ ok: true; progress: TrackerProgress; etag?: string } | { ok: true; notModified: true } | { ok: false; error: TrackerError }>;
export async function writeTaskState(token: string, taskId: string, state: 'completed' | 'uncompleted' | 'failed'): Promise<{ ok: true } | { ok: false; error: TrackerError }>;
export function tokenMode(token: string): TrackerMode | 'unknown'; // 접두사 PVP_/PVE_
```
- [ ] **실제 확인(한 번만)**: 노드 스크립트로 `.env`의 토큰을 읽어 `GET /progress`를 한 번 부르고, 응답의 최상위 키, `tasksProgress` 길이, complete·failed 개수만 원장에 적는다(값 금지). `Access-Control-Allow-Origin`이 `http://localhost:5184`에서 허용되는지 OPTIONS로 확인해 적는다. CORS가 막히면 멈추고 코멘트로 알린다(우회용 프록시는 사용자 확인 뒤).
- [ ] 시험(가짜 fetch): 200 → TrackerProgress(invalid=true는 빼기, complete·failed 나누기), 304, 401→auth, 403→forbidden, 429→rate+Retry-After, 응답 모양이 다르면 shape, 토큰이 오류 객체·메시지에 들어가지 않음
- [ ] 구현 → 통과 → 커밋

### 작업 2: 차이 계산과 적용

**Interfaces — Produces:**
```ts
export type SyncDiff = {
  addCompleted: string[]; onlyOurs: string[]; addFailed: string[]; unknownIds: number;
  level?: { from?: number; to: number }; faction?: { from?: 'USEC' | 'BEAR'; to: 'USEC' | 'BEAR' };
};
export function diffProgress(ours: { completed: Set<string>; failed: Set<string>; profile: Profile }, theirs: TrackerProgress, graph: TaskGraph): SyncDiff;
export function applyMerge(state: Progress, diff: SyncDiff): Progress;   // 합치기: 우리 완료 유지, 새 완료·실패 더함, 레벨·진영은 TarkovTracker 값
export function applyFollow(state: Progress, theirs: TrackerProgress, graph: TaskGraph): Progress; // 따르기: 완료·실패를 TarkovTracker와 같게
```
- 가져온 완료 퀘스트는 진행 중(`acceptedTaskIds`)에서 뺀다.
- [ ] 시험: 합치기가 우리만 완료한 것을 지우지 않음, 따르기는 같게 만듦, 실패는 failed로만, 우리 그래프에 없는 id는 개수만, 레벨·진영 덮어씀, 진행 중에서 완료된 것 빠짐
- [ ] `state.ts`: `failedTaskIds` 추가(옛 형식은 빈 목록), 연동 설정 저장 키 `tarkov-route.v1.tarkovTracker`(토큰, 자동 가져오기, 쓰기 켜기, 마지막 ETag, 마지막 가져온 시각). 시험: 옛 형식 읽기, 저장 왕복.
- [ ] `availability.ts`: `failedTaskIds`를 판정에 넣는다(실패한 퀘스트는 완료 아님·수락 불가, 그 실패를 요구하는 분기는 열림). 시험 추가.
- [ ] 커밋

### 작업 3: 화면(사용자 확인)

- **진행 상황 창 > TarkovTracker 연동 칸**:
  - 토큰 입력(가림, 앞 4자만 보임), 모드 표시(토큰 접두사로 PvP/PvE), "이 브라우저에만 저장됩니다" 안내, 토큰 만드는 곳 링크(https://tarkovtracker.org/settings)
  - [가져오기] 버튼, "사이트를 열 때 자동으로 가져오기"(기본 꺼짐), "완료를 TarkovTracker에도 기록"(기본 꺼짐; 켜면 쓰기 권한이 필요하다는 안내), 마지막 가져온 시각
- **미리보기 창**(가져오기 누르면): "완료 +N(TarkovTracker에만 있음)", "우리에만 완료 N(그대로 둠)", "실패 +N", "레벨 a → b", "진영", "우리 데이터에 없는 퀘스트 N". 버튼 [합치기(추천)] [TarkovTracker 그대로 따르기] [취소].
- **쓰기 켜짐**: 행의 "완료"·"완료 취소"와 레이드 중 퀘스트 완료 기록 때 `writeTaskState`. 실패하면 작은 알림(진행 상황은 우리 쪽에 그대로 남김).
- **오류**: 401 "토큰이 맞지 않습니다", 403 "이 토큰에 권한이 없습니다(읽기 GP·쓰기 WP)", 429 "오늘 사용량 초과, n분 뒤", CORS·네트워크 "TarkovTracker에 연결할 수 없습니다".
- [ ] 시험(순수 도우미): 미리보기 문구, 토큰 가림, 모드 표시
- [ ] Orca 브라우저 확인(5184): 사용자의 실제 토큰으로 가져오기 미리보기까지(캡처에는 토큰·이름이 보이지 않게, 숫자만), 합치기 적용 후 상태 필터 개수가 바뀌는지. 쓰기는 실제로 부르지 않는다(사용자 확인 전).
- [ ] **멈춤**: 커밋·푸시하고 코멘트 `"사용자 확인 필요: TarkovTracker 가져오기 (dev: http://localhost:5184)" --unread`

### 작업 4: 검증, 검토, 보고

- [ ] 사용자 판정 반영
- [ ] 검토 워커(보고만 함), Critical·Important 수정
- [ ] 결과 문서 `docs/superpowers/specs/2026-11-16-tarkov-tracker-sync-results.md`(토큰 값 없이). 코멘트 `"TarkovTracker 연동 완료: … 사용자 검증 대기 (dev: http://localhost:5184)" --unread`
