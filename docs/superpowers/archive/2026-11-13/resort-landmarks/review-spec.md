# 검토 작업: 리조트 도면·다층 경로·영역 미션·랜드마크 마커 (브랜치 전체)

너는 검토 워커다. **코드를 고치지 않는다. 커밋하지 않는다. 발견 사항만 보고한다.**

## 범위

- 저장소: 이 워크트리 (`C:\Users\User\orca\workspaces\tarkov-route\resort-landmarks`), 브랜치 `noveeda/resort-landmarks`, HEAD `6d9414e`
- 기준 브랜치: `main` (`2aab67f`). 검토 대상 = `git diff main...HEAD` (커밋 11개, 파일 52개)
- 한 파일로 모은 diff: `.superpowers/sdd/2026-11-11-resort-landmarks/review-2aab67f..6d9414e.diff`
- 계획서: `docs/superpowers/plans/2026-11-11-resort-landmarks.md` (작업 1~7, 특히 "Global Constraints", "Review Focus", "작업 6-2")
- 설계 문서: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (6.1, 6.2, 6.3, 7장)
- 구현하면서 내린 결정: `.superpowers/sdd/2026-11-11-resort-landmarks/progress.md`의 `Ruling:` 줄. 각 결정이 타당한지도 본다.
- 검토 양식: `C:\Users\User\.claude\plugins\cache\claude-plugins-official\superpowers\7.0.0\skills\requesting-code-review\code-reviewer.md`

## 꼭 따로 확인할 것 (계획서 Review Focus + 작업 6-2)

1. 벽 때문에 방이 막힘 / 벽이 새는 경로: 벽 선은 빈틈 없는 칸 채우기(supercover)로 굽는다. 1m 칸에서 대각선으로 새지 않는지. `draft` 층은 격자에 넣지 않고 `auto`·`reviewed`만 넣는지(`src/engine/walls.ts`의 `bakeApplied`, `scripts/build-cost-grid.ts`, `scripts/build-floor-grids.ts`).
2. 계단 위치가 층마다 어긋남(`<use>` transform 처리): 같은 계단의 층별 중심 차이 3m 이하 검사.
3. 층 판별이 틀린 지점: 리조트 범위 밖이거나 그 층 바닥 밖이면 지상으로 두는지.
4. 영역 진입점 수(영역마다 최대 16개)와 계산 시간(목표 25개 기준 1500ms 이내).
5. 합친 랜드마크 마커와 스폰 클릭 충돌: 루트 계산 전에는 스폰이 늘 맨 위에서 클릭되는지.
6. 작업 6-2 (`scripts/wall-doors.ts`, `scripts/draft-resort-walls.ts`):
   - `gapDoors`: 같은 선 위의 이웃한 벽 사이가 0.3m 넘고 3m 이하로 끊긴 자리를 문(source 'gap')으로 만든다. 수직 벽이 지나거나 닿으면 문이 아니다. 문 선분이 다른 벽의 칸을 되돌려서 벽이 새는 경우가 있는지.
   - `openSealedRooms`: 벽을 굽은 뒤 지점·계단 링크 끝이 주 연결 지역에 닿지 않으면 벽 칸을 가장 적게, 그다음 가장 가깝게 지나는 길의 벽 칸을 한 칸짜리 문(source 'auto')으로 뚫는다. 잠긴 방(원래 0인 칸)은 지나지 않는다. 끝나지 않거나 잘못 여는 입력이 있는지.
   - `resortTargets`: 지점을 자기 층 칸으로 옮기는 규칙이 `scripts/build-distance-matrix.ts`의 지점 보정과 어긋나 닫힌 방의 지점을 놓칠 수 있는지.
   - `src/maps/shoreline-resort-walls.json`의 문 `source` 읽기·쓰기 왕복, 편집 도구(`src/app/WallEditor.tsx`, `src/app/wallEdit.ts`)가 `auto` 상태와 `source`를 망가뜨리지 않는지.

## 해도 되는 것 / 하면 안 되는 것

- 해도 됨: 파일 읽기, `git diff`/`git log`, `npx tsc -b`, `npm test`, `npm run lint`.
- 하면 안 됨: 파일 수정, 커밋, `npm run build:data`·`npm run build:walls`·`npm run draft:walls`(데이터와 벽 파일을 다시 쓴다), 5175 포트 개발 서버 건드리기, main 병합.

## 보고 형식 (worker_done 본문)

- **Critical** / **Important** / **Minor**로 나누고, 항목마다 `파일:줄`, 무엇이 틀렸는지, 어떤 입력에서 어떤 잘못된 결과가 나오는지(재현 시나리오)를 적는다.
- 확인했지만 문제 없던 Review Focus 항목은 한 줄씩 "확인: 문제 없음(근거)"로 적는다.
- 판단을 보류한 것은 "Declined to judge" 목록으로 따로 적는다.
- 추측은 추측이라고 적는다. 고친 코드는 보내지 않는다.
