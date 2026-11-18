# 캔버스: 게임 로그 연결

- 상태: 구현됨, **사용자 확인 대기**(브랜치 `noveeda/game-log-sync`, dev http://localhost:5187). 병합되면 이 줄을 고친다.
- 만든 근거: 계획서 `docs/superpowers/plans/2026-11-17-game-log-sync.md`, 로그 구조 설계 `docs/superpowers/specs/2026-11-17-game-log-structure.md`(근거 개수·오류 표·시험 대응)
- 마지막 동기화: 2026-11-18 (메인 탭, 브랜치 코드 기준)

## R — Requirements(풀 문제, 완료 기준)

- 문제: 레이드마다 퀘스트를 검색·클릭으로 하나씩 고르는 반복이 불편하다(사용자, 2026-11-17).
- 해법: 사이트가 게임 로그를 읽어 퀘스트 **받음·완료·실패**를 진행 상황에 자동으로 맞추고, **[이 맵 진행 중 N개 전부 선택]** 한 번으로 이번 레이드 퀘스트를 고른다.
- 완료 기준:
  - 사용자가 로그 폴더를 한 번 고르면 다음 방문부터 권한 확인만으로 다시 읽는다.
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
| `LogSettings` | `{ autoRead, profileKey, since, folderName, lastReadAt … }` | 로컬 저장소 `tarkov-route.v1.gameLog` |
| 저장(IndexedDB) | 폴더 핸들, 파일별 읽은 위치, 이벤트·선택·모드(글·닉네임·계정 id 없음) | 이 브라우저에만 |
| 진행 상황 | `completedTaskIds`, `acceptedTaskIds`, `failedTaskIds`, `profile` | 4-A·4-B와 공용 |

## A — Approach(전략)

- 브라우저 File System Access API(`showDirectoryPicker`)로 사용자가 고른 `Logs` 폴더만 읽는다. 서버·설치 없음(방법 A, 사용자 2026-11-17).
- 필요한 두 종류만 읽는다: push-notifications(퀘스트·모드), application(프로필). 전체 4.86GB 중 75MB.
- 해석은 순수 함수(`gameLog.ts`)로 둬 데스크톱 앱이 생겨도 그대로 쓴다.
- 이벤트 정렬은 `dt`, 같으면 읽은 순서. 프로필은 같은 세션의 "이벤트 시각 이전 마지막 선택". 와이프는 "완료한 퀘스트를 다시 받음"의 첫 증거로 추정.
- 합치기: 로그에 나온 퀘스트만 바꾸고 우리 쪽 기록은 유지. 첫 연결·설정 변경은 미리보기, 자동 읽기는 새 이벤트가 건드린 퀘스트만.

## S — Structure(들어가는 곳)

| 파일 | 책임 |
|---|---|
| `src/app/gameLog.ts` | 로그 해석(레코드 경계, 덜 써진 레코드, 프로필 귀속, 접기, 와이프 추정) |
| `src/app/logFolder.ts` | 폴더 고르기·핸들 저장·권한·이어 읽기·재시도 |
| `src/app/logSync.ts` | 로그 상태 → 진행 상황 차이·합치기·미리보기·문구·설정 저장 |
| `src/app/useGameLog.ts` | 15초 주기(탭이 보일 때), 자동 합치기 |
| `src/app/LogSync.tsx` | 진행 상황 창의 "게임 로그 연결" 칸, 미리보기 |
| `src/app/QuestPanel.tsx` | [이 맵 진행 중 N개 전부 선택] |
| 의존 | `task-graph.json`(퀘스트 그래프), 4-A 진행 상황 저장, `trackerSync.ts`와 같은 합치기 모양 |

## O — Operations(구현 단계, 완료 표시)

1. ✅ 로그 형식 확인(개수만) — 원장 Task 1
2. ✅ 구조 설계서(오류 분류 E1~E18, 근거·비용)
3. ✅ 해석 순수 함수 + 시험(가짜 로그 조각)
4. ✅ 폴더 읽기·이어 읽기·합치기 + 시험
5. ✅ 화면(연결 칸, 미리보기, 전부 선택)
6. ⬜ 사용자 실제 폴더 연결 확인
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
- 지원 브라우저는 Chrome·Edge. 그 밖에서는 안내만.
