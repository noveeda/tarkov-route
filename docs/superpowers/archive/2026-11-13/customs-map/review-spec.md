# 검토 작업: 커스텀 맵 루트 브랜치 전체 검토 (보고만 함)

당신은 검토 워커다. **코드를 고치거나 커밋하지 않는다.** 발견 사항만 보고한다.

## 범위
- 저장소: C:/Users/User/orca/workspaces/tarkov-route/customs-map (브랜치 noveeda/customs-map)
- 기준: main. 검토 범위는 `git diff main...HEAD` (merge-base 4992491 .. HEAD 6aa21b3, 7커밋).
- 미리 만든 diff 파일: `.superpowers/sdd/2026-11-13-customs-map/review-4992491..6aa21b3.diff`
- 계획서: `docs/superpowers/plans/2026-11-13-customs-map.md` — 특히 "Global Constraints"와 "Review Focus" 5항목을 하나씩 일부러 확인한다.
- 설계 문서: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (6.1~6.3, 9장 6단계, 10-2)
- 원장(실행자가 내린 판단): `.superpowers/sdd/2026-11-13-customs-map/progress.md` 의 `Ruling:` 줄들과 사용자 판정 줄. 사용자 판정(강 틈 그대로, 커스텀 지명 영어, 탈출구 확인 항목 기본값 유지)은 결정된 사항이므로 지적하지 않는다.
- 검토 방법 안내: `C:/Users/User/.claude/plugins/cache/claude-plugins-official/superpowers/7.0.2/skills/requesting-code-review/code-reviewer.md` 를 읽고 그 방식으로 검토한다.

## 이미 확인된 것(다시 돌릴 필요 없음, 의심되면 돌려도 됨)
- `npx vitest run` 통과(작업 4 끝).
- `npm run build:data` 후 쇼어라인 생성물 16개 파일 해시가 작업 1 기준과 같음.
- 커스텀 퀘스트 81 × 스폰 24 루트 2040회: 막힌 칸 경로 점 0, 탈출구 없음 0, 최대 63 ms.

## 중점
1. 쇼어라인 동작이 조용히 바뀌는 곳(설정 이동, 저장 키 옮기기, 워커 init).
2. 맵 전환 시 이전 맵 상태가 섞이는 곳(App/Root key, 워커 재시작, 저장 키, 레이드 확인).
3. 탈출구 조건 표(exitIgnoredSwitches, 조건부 탈출구를 조건 없이 고르는지).
4. 층 표시("건물 층은 대략")와 floorOf.
5. 지도 다시 맞춤(mapFit.ts keepFitted)과 탭 제목(6aa21b3).
6. 시험이 실제로 무엇을 막는지(통과하지만 아무것도 확인하지 않는 시험).

## 보고 형식
결과를 `.superpowers/sdd/2026-11-13-customs-map/review-findings.md` 에 쓰고(이 파일만 만든다), worker_done 보고 본문에도 같은 내용을 요약한다.
각 발견: 등급(Critical / Important / Minor), 파일:줄, 무엇이 틀렸는지, 사용자가 겪는 구체적 상황(입력 → 잘못된 결과), 고치는 방향 한 줄.
판단을 미룬 것은 "Declined to judge" 목록으로 따로 적는다.
비어 있으면 "발견 없음"이라고 적는다.
