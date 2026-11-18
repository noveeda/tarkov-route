# tarkov-route

타르코프 퀘스트 루트 플래너. 설계 문서: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md`

## 세션 시작 시 현재 상태 확인

현재 진행 상태는 Orca 워크트리 코멘트가 기준이다. 새 세션은 먼저 `orca worktree list --repo path:<이 저장소 경로>`로 tarkov-route 워크트리들의 코멘트를 확인하고, 작업에 필요할 때만 설계 문서, 계획서, git 기록을 읽는다. 메모리에는 진행 상태를 적지 않는다.

## 개발 방법: SDD + SPDD(가볍게) + TDD + 공통 용어(사용자 결정, 2026-11-18)

- **문서 층위**: 전체 설계서(`docs/superpowers/specs/2026-11-09-tarkov-route-design.md`, 큰 방향과 현재 상태) → **기능별 캔버스**(`docs/canvases/<기능>.md`, 살아 있는 지시서) → 계획서(`docs/superpowers/plans/`, 캔버스의 O를 펼친 실행 단계) → 원장·결과 문서.
- **캔버스(REASONS 7칸)**: R 요구·완료 기준, E 데이터, A 전략, S 들어가는 곳(파일·의존), O 구현 단계(완료 표시), N 공통 규칙, S 지켜야 할 선. 대상은 **로직이 무거운 기능**(루트 엔진, 비용 격자·맵 설정, 층·벽, 퀘스트 상태·진행 맞추기, 위키 기준 퀘스트 맵, 게임 로그 등). 작은 화면 손질·탐색 시험판에는 쓰지 않는다. 기존 기능의 캔버스는 그 기능을 다시 고칠 때 만든다.
- **황금률**: 요구나 결정이 바뀌면 **캔버스(와 설계서)를 먼저 고치고** 그다음 계획서·코드를 고친다.
- **동기화**: 하위 워크트리 에이전트는 병합 전 마지막 단계에서 원장의 판정·바뀐 동작을 그 기능 캔버스에 반영한다(E·S·O·S 칸). 검토 워커는 캔버스와 코드가 어긋나는지도 본다. 메인 탭은 병합 때 캔버스 상태 줄과 설계서 9장 표를 갱신한다.
- **TDD**: 로직 영역(경로·격자·층·데이터 빌드·파서·상태 판정)은 실패하는 시험 → 구현 → 통과. 화면 스타일은 캡처 확인으로 대신한다.
- **공통 용어**: `docs/glossary.md`. 화면 문구·문서·에이전트 지시는 여기 용어를 쓴다. 용어를 바꾸면 여기부터 고친다.

## 작업 방식: Orca CLI 사용

이 프로젝트의 작업은 Orca CLI(`orca`)로 한다. 실행 파일은 환경 변수 `ORCA_CLI_COMMAND`가 있으면 그 값을 쓰고, 명령 전에 `orca skills get orca-cli`로 버전에 맞는 가이드를 읽는다.

- **작업 단위마다 Orca 워크트리**: 시험판이나 기능 하나를 독립된 작업으로 할 때는 `orca worktree create --name <작업명> --parent-worktree active --json`으로 하위 워크트리를 만든다. raw `git worktree`는 쓰지 않는다.
- **개발 서버와 장시간 명령은 Orca 터미널에서**: `orca terminal create --worktree active --command "<명령>" --json`.
- **개발 서버 포트는 고정한다**(사용자 결정, 2026-11-13): main(메인 저장소)은 **5173**, 하위 워크트리는 아래 표의 포트. 표에 없는 하위 워크트리는 **5174**. 항상 `npm run dev -- --port <포트> --strictPort`로 띄운다(포트가 차 있으면 다른 포트로 넘어가지 않고 실패한다). 그 포트가 이미 다른 워크트리 서버로 차 있으면 그 서버를 끄고 띄운다. 사용자에게 보여 주는 주소도 이 표의 것만 쓴다.

  | 워크트리 | 포트 |
  |---|---|
  | `woods-map` | 5174 |
  | `interchange-map` | 5175 |
  | `reserve-map` | 5176 |
  | `lighthouse-map` | 5177 |
  | `streets-map` | 5178 |
  | `factory-map` | 5179 |
  | `ground-zero-map` | 5180 |
  | `maps-integration` | 5181 |
  | `floor-wheel` | 5182 |
  | `quest-availability` | 5183 |
  | `tarkov-tracker` | 5184 |
  | `route-skip` | 5185 |
  | `checkpoint-card` | 5186 |
  | `game-log-sync` | 5187 |
- **백업용 원격 저장소**(사용자 결정, 2026-11-14): `origin` = https://github.com/noveeda/tarkov-route (비공개). main에 병합하거나 커밋한 뒤에는 `git push origin main`으로 올린다. 작업 중인 하위 워크트리 브랜치는 사용자 확인 단계에서 올린다. 저장소를 공개로 바꾸지 않는다.
- **화면 확인은 Orca 내장 브라우저에서**: 개발 서버 화면, 디자인 시안, 경로 시험판 결과를 사용자에게 보여 줄 때 쓴다.
- **진행 상황은 워크트리 코멘트로**: 재현, 구현, 검증, 막힘 같은 단계마다 `orca worktree set --worktree active --comment "<한 줄 상태>" --json`으로 갱신한다.
- **다른 에이전트에 넘길 때**: `orca worktree create ... --agent <id> --prompt "<작업 설명>"` 또는 `orca agent launch`를 쓴다.
- **메인 탭이 서브에이전트를 기다리지 않게 한다**: 계획서 단위의 구현은 내장 서브에이전트(Agent 도구, `subagent-driven-development`)로 돌리지 않는다. `orca worktree create --name <작업명> --parent-worktree active --agent claude --prompt "<작업 설명>" --json`으로 하위 워크트리 에이전트에 넘기고, 그 에이전트는 계획서를 서브에이전트 없이 직접 따라간다(`executing-plans`). 결과를 받아야 하는 작은 작업은 `orca orchestration worker-start`를 쓴다. 메인 탭은 상태 확인, 계획, 결정을 맡는다.
- **검토는 별도 Claude 워커에게 맡긴다**: 하위 워크트리 에이전트는 구현을 마치면 같은 워크트리에서 `orca orchestration worker-start --spec "<검토 범위, 기준 브랜치, 계획서 경로>" --worktree current --agent claude`로 검토 워커를 띄운다. 검토 결과를 받아 고친 뒤 워크트리 코멘트를 갱신한다. 검토 워커는 코드를 고치지 않고 발견 사항만 보고한다.
