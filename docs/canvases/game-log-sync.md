# 캔버스: 게임 로그 연결

- 상태: **자동 연결 구현됨, 사용자 확인 대기(6-2)**(브랜치 `noveeda/game-log-sync`, dev http://localhost:5187). 병합되면 이 줄을 고친다.
- 만든 근거: 계획서 `docs/superpowers/plans/2026-11-17-game-log-sync.md`, 로그 구조 설계 `docs/superpowers/specs/2026-11-17-game-log-structure.md`(근거 개수·오류 표·시험 대응)
- 마지막 동기화: 2026-11-19 (game-log-sync 워크트리, O 6-1)
- **변경(2026-11-19, 사용자)**: 브라우저 폴더 선택 방식은 실제로 막혔다 — Chrome이 `Program Files` 아래 폴더를 "시스템 파일" 폴더로 거부(Steam판 로그 위치가 여기). 연결 고리(junction)로 우회할 수는 있지만 "일반인이 연결 고리 만들고 폴더 찾고 하면 너무 번거롭다"(사용자). → **사람이 아무것도 고르지 않는 자동 연결**로 바꾼다: 지금은 개발 서버가 로그 위치를 자동으로 찾아 읽어 사이트에 넘긴다. 공개 때는 같은 역할을 작은 도우미 프로그램이 맡는다(같은 해석 코드 재사용).

## R — Requirements(풀 문제, 완료 기준)

- 문제: 레이드마다 퀘스트를 검색·클릭으로 하나씩 고르는 반복이 불편하다(사용자, 2026-11-17).
- 해법: 사이트가 게임 로그를 읽어 퀘스트 **받음·완료·실패**를 진행 상황에 자동으로 맞추고, **[이 맵 진행 중 N개 전부 선택]** 한 번으로 이번 레이드 퀘스트를 고른다.
- 완료 기준:
  - **사용자가 아무것도 고르지 않아도** 사이트를 열면 로그가 자동으로 연결된다(로그 위치 자동 탐지). 탐지에 실패할 때만 경로 한 줄을 입력한다.
  - 실제 로그(세션 239개)의 퀘스트 이벤트 1,436개가 모두 프로필에 귀속되고, 우리 그래프 안 퀘스트는 진행 중·완료·실패로 맞춰진다.
  - 탭이 열려 있으면 새 이벤트가 15초 안에 반영된다.
  - 오류 분류 표 E1~E18이 각자 정해진 표시로 드러난다.

## E — Entities(데이터)

| 이름 | 모양 | 비고 |
|---|---|---|
| `RawQuestEvent` | `{ id(_id), dt(UTC 초), at(머리 시각), kind: accepted\|completed\|failed, taskId, version }` | push-notifications 로그의 `new_message` type 10/12/11 |
| `ProfileSelect` | `{ at, profileId }` | application 로그 `PrepareSelectedProfileLocally`/`CompleteSelectedProfile` |
| `ModeHint` | `{ at, mode }` | `wsn-<mode>` 알림 서버 주소 |
| `SessionLog` | 세션 폴더 하나의 selects·events·modes | 폴더 이름 `log_<날짜>_<시각>_<버전>` |
| `LogEvent` | `RawQuestEvent + profileKey` | 귀속 결과 |
| `LogQuestState` | 퀘스트 → 마지막 상태 | `foldEvents` |
| `LogSettings` | `{ autoRead, profileKey, since, folderName, lastReadAt, logsDir, off, connectedTo }` | 로컬 저장소 `tarkov-route.v1.gameLog`. `logsDir` = 탐지 실패 때 직접 입력한 경로(통로에 `dir`로), `off` = 사용자가 끊음(자동으로 다시 안 붙음), `connectedTo` = 읽은 기록의 원천·위치(`server:auto`·`server:<경로>`·`folder:<이름>`, 바뀌면 기록 새로 시작 → 미리보기) |
| `LogSource` | `{ list() → 세션 이름·모르는 폴더 수, files(세션) → [{ name, open() → { size, text(offset) } }] }` | 로그 원천 공통 모양. A `serverSource`, B `dirSource`. 이어 읽기·재시도·위치 기억은 `readSource` 하나 |
| 통로 응답 | status `{ found, source, dir(마지막 두 단계), sessions }`, sessions `{ sessions:[{ name, files:[{ name, size }] }], unknownFolders }`, file = offset부터 끝까지 바이트(text/plain) | 로그 값 없음(이름·크기·개수만) |
| `LogConnection` | `checking` / `server{dir,sessions}` / `folder{name}` / `off` / `missing{canInput,canPick}` | `chooseConnection`(순수): A가 찾으면 A, 못 찾으면 저장한 폴더(B), 없으면 대체 화면. 통로가 없으면(프로덕션) 경로 입력 숨김 |
| 저장(IndexedDB) | 폴더 핸들(B만), 파일별 읽은 위치(두 원천 공통 키 `<세션>/<파일>`), 이벤트·선택·모드(글·닉네임·계정 id 없음) | 이 브라우저에만 |
| 진행 상황 | `completedTaskIds`, `acceptedTaskIds`, `failedTaskIds`, `profile` | 4-A·4-B와 공용 |

## A — Approach(전략)

- **자동 연결(2026-11-19)**: 개발 서버(Vite 개발 전용 플러그인)가 로그 위치를 자동으로 찾아(우선순위: `.env`의 `EFT_LOGS_DIR` → Steam 라이브러리(`libraryfolders.vdf`)의 `steamapps\common\Escape from Tarkov\build\Logs` → BSG 런처 설치 위치(레지스트리 Uninstall\EscapeFromTarkov의 InstallLocation + `Logs`/`build\Logs`) → 기본 경로) 필요한 두 종류 파일만 읽기 전용으로 넘긴다(`/game-log/*`). 사이트는 열리자마자 이 통로로 연결한다. 사람이 고르는 것 없음. 브라우저 폴더 선택(File System Access)은 대체 수단으로만 남긴다(Program Files는 Chrome이 막음). 공개 때는 같은 통로를 작은 도우미 프로그램이 제공한다.
- 필요한 두 종류만 읽는다: push-notifications(퀘스트·모드), application(프로필). 전체 4.86GB 중 75MB.
- 해석은 순수 함수(`gameLog.ts`)로 둬 데스크톱 앱이 생겨도 그대로 쓴다.
- 이벤트 정렬은 `dt`, 같으면 읽은 순서. 프로필은 같은 세션의 "이벤트 시각 이전 마지막 선택". 와이프는 "완료한 퀘스트를 다시 받음"의 첫 증거로 추정.
- 합치기: 로그에 나온 퀘스트만 바꾸고 우리 쪽 기록은 유지. 첫 연결·설정 변경은 미리보기, 자동 읽기는 새 이벤트가 건드린 퀘스트만.

## S — Structure(들어가는 곳)

| 파일 | 책임 |
|---|---|
| `src/app/gameLog.ts` | 로그 해석(레코드 경계, 덜 써진 레코드, 프로필 귀속, 접기, 와이프 추정) |
| `src/app/logFolder.ts` | 로그 원천 추상화(개발 서버 통로 / 브라우저 폴더), 이어 읽기·재시도 |
| `scripts/vite-game-log-plugin.ts` | 개발 전용: 로그 위치 자동 탐지, 세션 목록·파일 구간 읽기(읽기 전용, 두 종류 파일만, 경로 밖 접근 차단) |
| `src/app/logSync.ts` | 로그 상태 → 진행 상황 차이·합치기·미리보기·문구·설정 저장 |
| `src/app/useGameLog.ts` | 열리면 통로에 위치 묻기 → 자동 연결, 15초 주기(탭이 보일 때), 자동 합치기, 경로 입력·폴더 고르기·끊기·다시 연결 |
| `src/app/LogSync.tsx` | 진행 상황 창의 "게임 로그" 칸(자동 연결됨 · 위치 · 세션 수 · 마지막 읽음, [연결 끊기][다시 읽기]; 못 찾으면 경로 입력·[폴더 직접 고르기]), 미리보기 |
| `src/app/QuestPanel.tsx` | [이 맵 진행 중 N개 전부 선택] |
| `vite.config.ts` | `gameLogDevPlugin()` 등록(`apply: 'serve'`, 빌드에 안 들어감) |
| 의존 | `task-graph.json`(퀘스트 그래프), 4-A 진행 상황 저장, `trackerSync.ts`와 같은 합치기 모양 |

## O — Operations(구현 단계, 완료 표시)

1. ✅ 로그 형식 확인(개수만) — 원장 Task 1
2. ✅ 구조 설계서(오류 분류 E1~E18, 근거·비용)
3. ✅ 해석 순수 함수 + 시험(가짜 로그 조각)
4. ✅ 폴더 읽기·이어 읽기·합치기 + 시험 — 실제 로그: 탐지 steam, 세션 240, 이벤트 1,447(원장 1,436 이후 늘어남), 귀속 1,447/1,447, 아무것도 누르지 않고 미리보기 뜸
5. ✅ 화면(연결 칸, 미리보기, 전부 선택)
6. ❌ 사용자 실제 폴더 연결 — Chrome이 Program Files 아래 폴더를 거부(2026-11-19)
6-1. ✅ 자동 연결: 개발 서버 플러그인(위치 자동 탐지, 읽기 전용 통로) + 로그 원천 추상화 + 화면을 "자동 연결됨" 상태로(폴더 선택은 대체 수단) + 시험
6-2. ⬜ 사용자 확인(열기만 하면 연결되는지)
7. ⬜ 검토 워커(개인 정보·이벤트 순서·이어 읽기 중점), 결과 문서, 병합

## N — Norms(공통 규칙)

- 용어는 `docs/glossary.md`(진행 중·수락 가능·잠김·완료·실패, 프로필, 와이프).
- 한국어 문구, A안 PDA 스타일, 세로 1080×1920.
- 프로필 표시는 앞 4자 + 모드 + 마지막 날짜 + 이벤트 수.
- 작은 알림 형식: "로그: 받음 +n, 완료 +n, 실패 +n".

## S — Safeguards(어기면 안 되는 선)

- **로그 값(프로필 id, 계정 id, 닉네임, 채팅 글, IP)을 저장·출력·커밋·캡처하지 않는다.** 분석 출력은 값을 지운 개수·형식만(2026-11-17 다른 플레이어 닉네임 출력 사고 이후 강화).
- 로그는 읽기만, 밖으로 보내지 않는다. 게임 클라이언트 파일·메모리는 읽지 않는다.
- 권한이 없거나 거부되면 진행 상황을 바꾸지 않는다.
- 우리 쪽에만 있는 기록을 지우지 않는다(합치기). 다른 프로필·기준 시각 이전 이벤트는 반영하지 않는다.
- 사용자가 쓰는 main 서버(5173)는 시험 중에 건드리지 않는다.
- 개발 서버 통로는 **읽기 전용**(GET만), 두 종류 로그 파일(push-notifications, application)만, 세션 이름 형식 검사, 탐지한 Logs 폴더 밖 경로(`..`, 절대 경로, 연결 고리·심볼릭 링크로 밖)는 거부, Host(와 Origin이 있으면 Origin)가 localhost일 때만. 브라우저가 넘긴 경로(`dir`)도 log_* 폴더가 있는 절대 경로일 때만 같은 검사로 쓴다. `.env`에 쓰지 않는다. 서버 콘솔에 로그 내용을 찍지 않는다. 브라우저 폴더 선택(대체 수단)은 Chrome·Edge만.
