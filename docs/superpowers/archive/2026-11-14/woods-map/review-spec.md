# 검토 작업: 우드 맵 루트 브랜치 전체 검토 (보고만 함)

당신은 검토 워커다. **코드를 고치거나 커밋하지 않는다.** 발견 사항만 보고한다.

## 범위
- 저장소: C:/Users/User/orca/workspaces/tarkov-route/woods-map (브랜치 noveeda/woods-map)
- 기준: main. 검토 범위는 `git diff main...HEAD` (merge-base 55e54ee .. HEAD 575b452, 2커밋).
- 미리 만든 diff 파일: `.superpowers/sdd/2026-11-13-woods-map/review-55e54ee..575b452.diff`
- 계획서: `docs/superpowers/plans/2026-11-13-woods-map.md` — "Global Constraints"와 "Review Focus" 5항목을 하나씩 일부러 확인한다.
- 설계 문서: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (6.1~6.3, 9장 6단계)
- 원장(실행자가 내린 판단): `.superpowers/sdd/2026-11-13-woods-map/progress.md` 의 `Ruling:` 줄들과 사용자 판정 줄.
  사용자 판정(2026-11-14)은 결정된 사항이므로 지적하지 않는다: Train Depot은 걸어서 못 감(BTR로만) → 철길 통로를 막고 역 안 미션은 루트 후보에서 빼며 미션 카드·퀘스트 목록에 "Train Depot: 걸어서 못 감(BTR로만 접근)" 표시. 숲 판정(바탕 = 숲 15), 지뢰밭 막음, 탈출구 조건 표, 스폰 묶음 15 m은 승인됨.
- 검토 방법 안내: `C:/Users/User/.claude/plugins/cache/claude-plugins-official/superpowers/7.0.2/skills/requesting-code-review/code-reviewer.md` 를 읽고 그 방식으로 검토한다.

## 이미 확인된 것(다시 돌릴 필요 없음, 의심되면 돌려도 됨)
- `npx tsc -b`, `npx vitest run`(38파일 535개), `npm run lint`, `npm run build` 통과.
- `npm run build:data`(세 맵) 후 쇼어라인·커스텀 cost-grid.bin·map.svg·distance-matrix.bin이 main 체크아웃(C:/Users/User/orca/projects/tarkov-route/public/data)과 바이트 같음, 기준 시험 통과.
- 우드 퀘스트 79 × 스폰 무리 28 루트 2,296회: 막힌 칸 경로 점 0, 탈출구 없음 0, 도달 불가 = Train Depot 목표 4개뿐, 최대 137 ms(목표 27개).

## 중점
1. Train Depot 처리(575b452): noWalkAreas 사각형(평면 x 1195–1407, y 930–1140)이 역 밖의 걸을 수 있는 곳을 막거나, 역으로 들어가는 길을 남기는지. noWalk 목표가 루트·준비물·완료 표시·진행 수(view.ts objectiveProgress 등)에서 어떻게 다뤄지는지. 후보 일부만 사각형 안인 목표의 처리.
2. 쇼어라인·커스텀 동작이 조용히 바뀌는 곳(공용 코드: build-cost-grid.ts outside 규칙과 blockNoWalkAreas, build-quest-data.ts, questRoute.ts, types.ts, app 화면).
3. 탈출구 조건 표(조건부 탈출구를 조건 없이 고르는지), 맵 이동 문구.
4. 숲·지뢰밭·경계 밖 칠하기(Review Focus 1·2·3).
5. 시험이 실제로 무엇을 막는지(통과하지만 아무것도 확인하지 않는 시험, 실데이터 없으면 건너뛰는 시험의 범위).

## 보고 형식
결과를 `.superpowers/sdd/2026-11-13-woods-map/review-findings.md` 에 쓰고(이 파일만 만든다), worker_done 보고 본문에도 같은 내용을 요약한다.
각 발견: 등급(Critical / Important / Minor), 파일:줄, 무엇이 틀렸는지, 사용자가 겪는 구체적 상황(입력 → 잘못된 결과), 고치는 방향 한 줄.
판단을 미룬 것은 "Declined to judge" 목록으로 따로 적는다.
비어 있으면 "발견 없음"이라고 적는다.
