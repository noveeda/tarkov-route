# 게임 로그로 퀘스트 상태 자동 맞추기 + 한 번에 선택 — 구현 계획

> **For agentic workers:** Orca 하위 워크트리 에이전트가 서브에이전트 없이 직접 따라간다(superpowers:executing-plans). 작업 1 끝(로그 형식 확인)과 작업 4 끝(화면)에서 **사용자 확인을 받으러 멈춘다**. 끝나면 같은 워크트리에서 `orca orchestration worker-start --worktree current --agent claude --model claude-opus-5-5`로 검토 워커(보고만 함)를 띄운다(저장소 `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 레이드 전 퀘스트를 검색·클릭으로 고르는 반복을 없앤다. 사이트가 게임 로그 폴더를 (사용자 허락으로) 읽어 퀘스트 받음·완료·실패를 자동으로 "진행 중·완료·실패"에 반영하고, 퀘스트 목록에 **"이 맵 진행 중 퀘스트 전부 선택"** 버튼을 둔다.

**Architecture:** 브라우저의 File System Access API(`showDirectoryPicker`)로 사용자가 로그 폴더를 한 번 고르면, 핸들을 IndexedDB에 저장해 다음 방문에도 쓴다(권한은 브라우저가 묻는다). 탭이 열려 있는 동안 주기적으로 새 로그만 이어 읽는다. 로그 해석은 순수 함수로 둬서 나중에 데스크톱 앱에서도 그대로 쓴다. 서버·설치 없음, 로그는 밖으로 나가지 않는다.

**Tech Stack:** 기존과 같다. 새 의존성 없음(IndexedDB는 기본 API로 감싼다).

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` 2장(사용 흐름 2단계), 9장 4단계. 저장 형식: `docs/superpowers/specs/2026-11-14-quest-availability-results.md`, TarkovTracker 가져오기: `docs/superpowers/specs/2026-11-16-tarkov-tracker-sync-results.md`.

## 전제(2026-11-17 확인)

- 사용자 결정(2026-11-17): 핀 이미지 인식 대신 **로그 기반**, 방법 **A(사이트가 직접 읽기)**. 데스크톱 앱은 필요해지면 나중에.
- 로그 위치(이 PC): `C:\Program Files (x86)\Steam\steamapps\common\Escape from Tarkov\build\Logs`. 세션 폴더 `log_<날짜>_<시각>_<게임 버전>` 238개, 각 폴더에 `push-notifications_000.log`, `backend_000.log`, `application_000.log` 등. 게임 버전 1.3.0.2.48779(Steam판).
- TarkovTracker 문서(docs/eft-log-reference/eft-log-event-dictionary.md): 퀘스트 받음 = `ChatMessageReceived`의 `message.type: 10` + 첫 `message.templateId`가 퀘스트 id, 완료 = type 12, 실패 = type 11. **핀 고정은 로그에 없다.** 날짜는 알림의 원래 `dt`를 쓴다(재전송 시각 아님).
- 메인 탭이 이 PC 로그에서 type 10/11/12 줄이 수백 개씩 있는 것을 확인했다(개수만).
- 사용자는 PvE를 한다(TarkovTracker PvE 토큰). 로그에 PvP·PvE·다른 프로필이 섞일 수 있다.

## Global Constraints

- **개인 정보**: 로그에는 프로필 id, 계정 정보, IP 등이 있다. 에이전트는 로그 값(프로필 id, 닉네임, IP, 채팅 글)을 원장·커밋·캡처·코멘트에 남기지 않는다. 확인용 출력은 개수·키 이름·이벤트 종류만. 시험용 고정 로그는 직접 만든 가짜 줄로 쓴다(실제 로그 복사 금지).
- 사이트는 로그를 **읽기만** 한다. 밖으로 보내지 않는다.
- 브라우저 지원: Chrome·Edge(File System Access API). 지원 안 되는 브라우저에서는 안내만 보인다.
- 기존 진행 상황 저장 형식(`completedTaskIds`, `acceptedTaskIds`, `failedTaskIds`, `profile`)에 합친다. TarkovTracker 가져오기와 함께 쓸 수 있어야 한다.
- 5173(사용자가 쓰는 중인 main 서버)은 건드리지 않는다. 개발 서버는 http://localhost:5187 (`npm run dev -- --port 5187 --strictPort`, Orca 터미널).
- 한국어 문구, A안 PDA 스타일, 세로 1080×1920 동작. 커밋 끝 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, 커밋 뒤 `git push origin <브랜치>`.

## Review Focus

1. **여러 프로필·모드 섞임**: PvP와 PvE, 다른 계정 로그가 섞이면 남의 진행이 들어간다. 프로필별로 나눠 미리보기에서 고르게 한다(마지막으로 고른 프로필 기억). 프로필 id는 화면에 앞 4자만.
2. **와이프·초기화**: 와이프 전 기록이 들어오면 안 된다. "이 시각 이후 기록만"(기본: 가장 최근 와이프 추정 시점 또는 사용자가 고른 날짜)을 둔다.
3. **이벤트 순서**: 같은 퀘스트에 받음→완료, 실패→다시 받음(재시작)이 있으면 마지막 이벤트가 이긴다(dt 기준). 시험으로 막는다.
4. **우리 기록 덮어쓰기**: 기본은 합치기(로그에 있는 것만 반영, 우리 쪽에만 있는 기록은 유지). 미리보기 후 적용.
5. **큰 로그·반복 읽기**: 238개 폴더를 매번 다 읽지 않는다. 파일별 읽은 위치(크기)를 기억하고 새로 늘어난 부분만 읽는다. 첫 가져오기도 진행 표시를 둔다.

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/app/gameLog.ts` | 로그 줄 → 이벤트(`{ dt, profileKey, kind: 'accepted'\|'completed'\|'failed', taskId }`) 해석, 이벤트 묶음 → 퀘스트 최종 상태(순수 함수) |
| `src/app/logFolder.ts` | 폴더 고르기·핸들 저장(IndexedDB)·권한 확인·세션 폴더 훑기·이어 읽기 |
| `src/app/logSync.ts` | 로그 상태 → 우리 진행 상황 차이·합치기(TarkovTracker의 `trackerSync.ts`와 같은 모양, 공통 부분은 함께 쓴다) |
| `src/app/LogSync.tsx` | 진행 상황 창의 "게임 로그 연결" 칸, 미리보기 |
| `src/app/QuestPanel.tsx` | "이 맵 진행 중 퀘스트 전부 선택" 버튼 |

---

### 작업 1: 로그 형식 확인(사용자 확인)

- [ ] 노드 스크립트(저장소 밖 임시 또는 `.superpowers/sdd/...`)로 위 로그 폴더를 읽어 **개수만** 센다: 세션 폴더 수, 날짜 범위, `ChatMessageReceived` 수, type 10/11/12 수, 그 이벤트의 templateId 중 우리 `task-graph.json`에 있는 퀘스트 비율, 서로 다른 프로필 수(값은 출력하지 않음), 모드(PvE/PvP)를 가르는 단서가 있는지(로그 줄의 키 이름만), JSON이 한 줄인지 여러 줄인지.
- [ ] 이벤트 줄의 **구조**(키 이름, 중첩)를 가짜 값으로 바꾼 예시 하나로 원장에 적는다.
- [ ] **멈춤**: 코멘트 `"사용자 확인 필요: 게임 로그 형식 확인 결과"` --unread. 원장에 사용자에게 보일 요약(이벤트 수, 퀘스트 매칭 비율, 프로필 수, PvE 구분 가능 여부)을 둔다.

### 작업 2: 해석(순수 함수)

**Interfaces — Produces:**
```ts
export type LogEvent = { dt: number; profileKey: string; kind: 'accepted' | 'completed' | 'failed'; taskId: string };
export function parseNotificationLog(text: string): { events: LogEvent[]; skipped: number };
export type LogQuestState = Map<string, 'accepted' | 'completed' | 'failed'>; // 퀘스트별 마지막 상태
export function foldEvents(events: LogEvent[], opts: { profileKey: string; since?: number }): LogQuestState;
```
- [ ] 시험(가짜 로그 줄): 한 줄·여러 줄 JSON, type 10/11/12 판정, 퀘스트 아닌 알림 무시, 깨진 줄 건너뛰기, 프로필 나누기, since 이전 무시, 같은 퀘스트 마지막 이벤트 승리(dt), 재시작(실패→받음)
- [ ] 구현 → 통과 → 커밋

### 작업 3: 폴더 읽기와 동기화

- [ ] `logFolder.ts`: `showDirectoryPicker`로 고른 핸들을 IndexedDB에 저장, 다음 방문에 `queryPermission`/`requestPermission`. 세션 폴더(`log_*`)의 `push-notifications_*.log`만 읽는다. 파일별 읽은 크기를 기억해 늘어난 부분만 읽는다(`file.slice`). 첫 읽기는 진행 표시.
- [ ] 주기: 탭이 보일 때 15초마다(보이지 않으면 멈춤). 새 이벤트가 있으면 자동 합치기(합치기 규칙, 미리보기 없이 작은 알림 "로그: 받음 +2, 완료 +1"). 첫 연결과 프로필·기준 시각을 바꿀 때는 미리보기.
- [ ] `logSync.ts`: 로그 상태 → 우리 진행 상황 합치기(받음 → 진행 중, 완료 → 완료(진행 중에서 뺌), 실패 → 실패). TarkovTracker 합치기와 공통 함수를 함께 쓴다.
- [ ] 시험: 이어 읽기(앞부분 다시 안 읽음), 합치기 규칙, 권한 거부 시 아무것도 안 바뀜, 지원 안 되는 브라우저 판정
- [ ] 커밋

### 작업 4: 화면(사용자 확인)

- **진행 상황 창 > 게임 로그 연결**: [로그 폴더 연결] 버튼과 위치 안내(`…\Escape from Tarkov\build\Logs`), 연결 상태(폴더 이름, 마지막 읽은 시각), 프로필 선택(로그에 보이는 프로필, 앞 4자 + 마지막 기록 날짜), "이 날짜 이후 기록만"(기본: 최근 와이프 추정 — 가장 최근 게임 버전 변경 시점 또는 사용자가 고른 날짜), 자동 읽기 켜기/끄기(기본 켬), [연결 끊기].
- **미리보기**(첫 연결·설정 변경 때): "진행 중 +N, 완료 +N, 실패 +N, 우리 데이터에 없는 퀘스트 N" → [합치기] [취소].
- **퀘스트 목록 위**: **[이 맵 진행 중 N개 전부 선택]** 버튼. 누르면 지금 맵의 진행 중 퀘스트가 모두 루트 선택에 들어간다(이미 선택된 건 그대로). 진행 중이 0이면 버튼을 흐리게.
- [ ] 시험(순수 도우미): 버튼 개수·동작, 미리보기 문구
- [ ] Orca 브라우저 확인(5187): 실제 로그 폴더 연결은 브라우저의 폴더 선택 창이 필요하므로, 에이전트는 가짜 로그 폴더(직접 만든 것)로 화면을 확인하고 캡처한다. 실제 폴더 연결은 사용자가 한다.
- [ ] **멈춤**: 커밋·푸시하고 코멘트 `"사용자 확인 필요: 게임 로그 연결 (dev: http://localhost:5187)" --unread`

### 작업 5: 검증, 검토, 보고

- [ ] 사용자 판정 반영
- [ ] 검토 워커(보고만 함, 개인 정보 노출·이벤트 순서·이어 읽기 중점), Critical·Important 수정
- [ ] 결과 문서 `docs/superpowers/specs/2026-11-17-game-log-sync-results.md`(로그 값 없이). 코멘트 `"게임 로그 연결 완료: … 사용자 검증 대기 (dev: http://localhost:5187)" --unread`
