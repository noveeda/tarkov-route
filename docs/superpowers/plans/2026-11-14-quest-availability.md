# 퀘스트 상태와 필터(진행 중·수락 가능·잠김·완료, 직접 입력) — 구현 계획

> **For agentic workers:** Orca 하위 워크트리 에이전트가 서브에이전트 없이 직접 따라간다(superpowers:executing-plans). 작업 4 끝에서 **사용자 확인을 받으러 한 번 멈춘다**. 끝나면 같은 워크트리에서 `orca orchestration worker-start --worktree current --agent claude --model claude-opus-5-5`로 검토 워커(보고만 함)를 띄우고, 지적을 고친 뒤 워크트리 코멘트를 갱신한다(저장소 `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax.

**Goal:** 퀘스트마다 상태(**진행 중 · 수락 가능 · 잠김 · 완료**)를 정하고, 퀘스트 목록에 상태 **필터**를 둔다. 잠긴 퀘스트는 왜 잠겼는지(선행 퀘스트, 레벨, 우호도, 진영)를 알려 준다. 진행 상황(레벨, 진영, 상인 우호도, 받은 퀘스트, 끝낸 퀘스트)은 사용자가 직접 입력한다.

**사용자 결정(2026-11-14):** 필터는 완료한 퀘스트, 진행 중인 퀘스트, 잠긴 퀘스트(+ 수락 가능). "진행 중" = 인게임에서 받아 둔(수락한) 퀘스트. 사용자가 표시한다. 화면 문구는 "받을 수 있음" 대신 **"수락 가능"**을 쓴다.

**Architecture:**
- 모든 맵의 퀘스트 연결 정보를 담은 `task-graph.json`을 빌드에서 만든다. 선행 퀘스트는 다른 맵 퀘스트일 수 있기 때문이다.
- 상태 판정은 순수 함수(`src/app/availability.ts`)로 둔다.
- 진행 상황은 맵 공통 저장 키(`tarkov-route.v1.progress`)에 더한다.
- 화면은 퀘스트 목록 정렬, 잠금 이유 표시, 진행 상황 설정 창이다.
- TarkovTracker 연동은 이번 범위 밖이다. 나중에 "가져오기"로 얹을 수 있게 저장 형식만 맞춘다.

**Tech Stack:** 기존과 같다. 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` 3장 목표 "진행 상황과 선행 퀘스트 연계를 이용해, 퀘스트 목록에는 지금 받을 수 있는 퀘스트를 먼저 보여 준다", 2장 사용 흐름 2단계.

## 전제(2026-11-14 확인)

- `data/raw/json/tasks.json`의 퀘스트마다 다음 필드가 있다: `minPlayerLevel`, `taskRequirements`(선행 퀘스트와 필요한 상태: complete / active / failed), `traderRequirements`(상인 우호도 등), `factionName`, `kappaRequired`, `trader`, `map`.
- 지금 맵별 `quests.json`의 `Quest`에는 `minPlayerLevel`과 주는 상인의 `loyaltyLevel`·`reputation`만 있다. 선행 퀘스트 정보는 없다.
- 진행 기록은 맵 공통 키 `tarkov-route.v1.progress`(`doneObjectiveIds`, `completedTaskIds`)에 있다(`src/app/state.ts`).
- 퀘스트 목록 화면은 `src/app/QuestPanel.tsx`이다.

## Global Constraints

- 사용자 결정(2026-11-14): 진행 상황은 **직접 입력**. TarkovTracker 연동은 나중.
- 한국어 문구와 "미션" 용어, A안 PDA 스타일. 세로 1080×1920에서도 동작한다.
- 입력하지 않은 값(레벨, 진영, 우호도)은 판정에 쓰지 않는다. 막지 말고 "레벨 미입력" 같은 안내만 한다. 처음 쓰는 사용자의 목록이 비어 보이지 않게 하기 위해서다.
- 다른 맵 생성물과 기준 시험은 바뀌지 않는다(`task-graph.json`은 새 파일).
- 개발 서버는 http://localhost:5183 (`npm run dev -- --port 5183 --strictPort`, Orca 터미널).
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 뒤 `git push origin <브랜치>`.

## Review Focus

1. **"active" 선행 조건**: 선행 퀘스트를 "받기만" 하면 열리는 퀘스트가 있다. 선행 퀘스트가 **진행 중이거나 끝났으면** 충족으로 본다. 아직 받지 않았으면 잠그고 이유를 "선행 퀘스트를 받으면 열림"으로 단다. 시험으로 막는다.
2. **분기 퀘스트**: 둘 중 하나만 고르는 퀘스트(선행 조건이 complete 또는 failed)가 있다. 끝낸 쪽 하나만 체크해도 열려야 한다. 실패 상태만 요구하는 퀘스트는 "선행 퀘스트 실패 시 열림"으로 잠근다.
3. **일괄 완료가 너무 많이 체크함**: "이전 퀘스트도 모두 완료"는 complete 조건으로 이어진 선행 퀘스트만 따라간다. 분기의 다른 쪽이나 failed 조건은 따라가지 않는다. 시험으로 막는다.
4. **진영 퀘스트**: USEC·BEAR 전용 퀘스트는 진영을 입력했을 때만 반대 진영 것을 숨긴다.
5. **옛 저장값**: 진행 키에 새 필드가 없던 사용자도 그대로 열려야 한다(이전 형식 읽기 시험).

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `scripts/build-task-graph.ts` | `tasks.json`(+ `_ko`) → `public/data/task-graph.json`. `build:data`에 넣는다 |
| `src/data/types.ts` | `TaskNode`, `TaskGraph` 타입 |
| `src/app/availability.ts` | 상태 판정, 잠금 이유, 일괄 완료 범위(순수 함수) |
| `src/app/state.ts` | 진행 상황에 `profile` 추가, 옛 형식 읽기 |
| `src/app/QuestPanel.tsx` | 목록 정렬, 잠금 이유, 접기 |
| `src/app/ProgressSettings.tsx` | 진행 상황 설정 창(레벨, 진영, 우호도, 끝낸 퀘스트) |

---

### 작업 1: 퀘스트 연결 데이터

**Interfaces — Produces:**
```ts
export type TaskNode = {
  id: string; name: string; trader: string /* 한국어 */; traderId: string;
  minPlayerLevel: number; faction: 'Any' | 'USEC' | 'BEAR'; kappa: boolean; maps: string[] /* normalizedName, 없으면 [] */;
  requires: Array<{ taskId: string; status: Array<'complete' | 'active' | 'failed'> }>;
  loyalty: Array<{ traderId: string; trader: string; level: number }>; // traderRequirements 중 우호도 레벨만
};
export type TaskGraph = { builtAt: string; tasks: Record<string, TaskNode> };
```
- [ ] 시험(`tests/scripts/build-task-graph.test.ts`, 작은 고정 데이터): 선행 조건·상태 옮기기, 진영 옮기기, 우호도만 골라내기, 한국어 이름 사용, 없는 선행 id는 빼고 경고 수 세기
- [ ] 구현 → 실데이터로 만들어 퀘스트 수와 경고 수를 원장에 적는다 → 커밋

### 작업 2: 상태 판정

**Interfaces — Produces:**
```ts
export type Profile = { level?: number; faction?: 'USEC' | 'BEAR'; loyalty?: Record<string /* traderId */, number> };
export type LockReason =
  | { kind: 'quest'; taskId: string; name: string; need: 'complete' | 'active' | 'failed' }
  | { kind: 'level'; need: number }
  | { kind: 'loyalty'; trader: string; need: number }
  | { kind: 'faction'; need: 'USEC' | 'BEAR' };
export type QuestState = { state: 'completed' | 'active' | 'available' | 'locked'; reasons: LockReason[] };
// 우선순위: 완료 > 진행 중(받은 퀘스트는 조건과 상관없이 진행 중) > 수락 가능 > 잠김
export function questState(taskId: string, g: TaskGraph, completed: ReadonlySet<string>, accepted: ReadonlySet<string>, p: Profile): QuestState;
export function prerequisitesToComplete(taskId: string, g: TaskGraph): string[]; // complete 조건으로 이어진 선행 퀘스트 전부
export function reasonText(r: LockReason): string; // "선행: 숨겨진 화물 X", "레벨 15", "프라퍼 LL2", "BEAR 전용", "선행 퀘스트를 받으면 열림"
```
- [ ] 시험:
  - 선행 complete를 끝냄 → available
  - 선행 active: 선행 퀘스트가 진행 중이거나 끝났으면 충족, 아니면 locked("선행 퀘스트를 받으면 열림")
  - 받은 퀘스트는 조건이 안 맞아도 active, 끝낸 퀘스트는 completed(받은 표시보다 우선)
  - 분기(complete|failed): 한쪽만 끝내도 충족
  - failed만 요구 → locked, 이유 "선행 퀘스트 실패 시 열림"
  - 레벨·우호도·진영은 입력했을 때만 판정
  - 순환 선행이 있어도 멈추지 않음(방문 표시)
  - 일괄 완료 범위가 failed·분기 다른 쪽을 따라가지 않음
- [ ] 구현 → 통과 → 커밋

### 작업 3: 저장

- [ ] 진행 상황에 `profile: Profile`과 `acceptedTaskIds: string[]`(진행 중)를 더한다. 키는 그대로 `tarkov-route.v1.progress`. 옛 형식(둘 다 없음)은 빈 값으로 읽는다. TarkovTracker 가져오기를 나중에 붙일 수 있게 `completedTaskIds`는 그대로 쓴다.
- [ ] 퀘스트를 완료로 기록하면(레이드 중 완료 흐름 포함) 진행 중에서 뺀다.
- [ ] 시험: 옛 형식 읽기, profile·accepted 저장·읽기 왕복, 완료 시 진행 중에서 빠짐, 잘못된 값(음수 레벨, 모르는 진영) 버림 → 커밋

### 작업 4: 화면(사용자 확인)

- **퀘스트 목록**(`QuestPanel`) 위에 **상태 필터**를 둔다: `[진행 중 N] [수락 가능 N] [잠김 N] [완료 N]`. 여러 개를 함께 켤 수 있다. 기본은 진행 중 + 수락 가능이다. 고른 필터는 로컬 저장소에 기억한다.
  - 목록 순서는 진행 중 → 수락 가능 → 잠김 → 완료다.
  - 퀘스트 행마다 상태를 바꾸는 작은 버튼을 단다:
    - 수락 가능·잠김: "받음"(→ 진행 중)
    - 진행 중: "받음 취소", "완료"
    - 완료: "완료 취소"
  - 루트에 넣으려고 체크박스를 켜면 그 퀘스트는 자동으로 진행 중이 된다(인게임에서 받은 퀘스트를 고르는 흐름이므로).
  - 잠긴 퀘스트에는 이유 칩(최대 3개, 나머지는 "+n")을 붙인다. 잠긴 퀘스트도 체크할 수 있다(데이터가 틀렸을 수 있으므로). 체크하면 "잠김" 표시를 남긴다.
  - 검색과 지역 분류(지금 기능)는 필터와 함께 적용한다.
- **진행 상황 설정 창**(`ProgressSettings`): 퀘스트 목록 위 "진행 상황" 버튼으로 연다.
  - 레벨(숫자), 진영(USEC / BEAR / 미입력), 상인별 우호도(1~4, 미입력)
  - 끝낸 퀘스트: 모든 맵 퀘스트를 상인별로 묶고 검색할 수 있게 한다. 체크하면 "이전 퀘스트도 모두 완료로 표시"(기본 켬)를 함께 적용한다. 체크를 풀면 그 퀘스트만 푼다.
  - 받은 퀘스트(진행 중): 끝낸 퀘스트와 같은 목록에서 "진행 중"으로 표시할 수 있다(인게임 임무 목록을 보며 한 번에 맞추기).
  - 상단에 "진행 중 N · 수락 가능 N · 잠김 N · 완료 N"(전체 맵 기준)을 보여 준다.
- 레이드 중 퀘스트 완료 기록(지금 흐름)은 그대로 `completedTaskIds`에 들어가고, 목록이 바로 다시 나뉜다.
- [ ] 시험(순수 도우미): 필터 조합별 목록과 순서, 루트 체크 시 진행 중으로 바뀜, 이유 칩 개수 제한, 검색이 필터와 함께 적용, 필터 기억
- [ ] Orca 브라우저 캡처(가로·세로): 진행 상황을 비운 첫 화면(모두 "수락 가능" 또는 선행으로 잠김), 레벨 15·진영 BEAR·퀘스트 몇 개 일괄 완료 뒤 화면, 잠김 이유 칩
- [ ] **멈춤**: 커밋·푸시하고 코멘트 `"사용자 확인 필요: 퀘스트 상태·필터 화면 (dev: http://localhost:5183)" --unread`

### 작업 5: 검증, 검토, 보고

- [ ] 사용자 판정 반영
- [ ] 실데이터 검사: 진행 상황을 비웠을 때와 "모든 퀘스트 완료"일 때 묶음 수가 말이 되는지(모두 완료일 때 진행 중·수락 가능·잠김 0). 맵마다 묶음 수를 원장에 적는다.
- [ ] 검토 워커(보고만 함), Critical·Important 수정
- [ ] 결과 문서 `docs/superpowers/specs/2026-11-14-quest-availability-results.md`. 코멘트 `"퀘스트 상태·필터 완료: … 사용자 검증 대기 (dev: http://localhost:5183)" --unread`
