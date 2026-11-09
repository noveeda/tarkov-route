# tarkov-route

타르코프 퀘스트 루트 플래너. 설계 문서: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md`

## 작업 방식: Orca CLI 사용

이 프로젝트의 작업은 Orca CLI(`orca`)로 한다. 실행 파일은 환경 변수 `ORCA_CLI_COMMAND`가 있으면 그 값을 쓰고, 명령 전에 `orca skills get orca-cli`로 버전에 맞는 가이드를 읽는다.

- **작업 단위마다 Orca 워크트리**: 시험판이나 기능 하나를 독립된 작업으로 할 때는 `orca worktree create --name <작업명> --parent-worktree active --json`으로 하위 워크트리를 만든다. raw `git worktree`는 쓰지 않는다.
- **개발 서버와 장시간 명령은 Orca 터미널에서**: `orca terminal create --worktree active --command "<명령>" --json`. 포트는 `orca ports --json`으로 확인한다.
- **화면 확인은 Orca 내장 브라우저에서**: 개발 서버 화면, 디자인 시안, 경로 시험판 결과를 사용자에게 보여 줄 때 쓴다.
- **진행 상황은 워크트리 코멘트로**: 재현, 구현, 검증, 막힘 같은 단계마다 `orca worktree set --worktree active --comment "<한 줄 상태>" --json`으로 갱신한다.
- **다른 에이전트에 넘길 때**: `orca worktree create ... --agent <id> --prompt "<작업 설명>"` 또는 `orca agent launch`를 쓴다.
