# 검토 작업: 인터체인지 맵 루트 브랜치 전체 검토 (보고만 함)

당신은 검토 워커다. **코드를 고치거나 커밋하지 않는다.** 발견 사항만 보고한다.

## 범위
- 저장소: C:/Users/User/orca/workspaces/tarkov-route/interchange-map (브랜치 noveeda/interchange-map)
- 기준: main. 검토 범위는 merge-base 7b2833a .. HEAD 8c86685 (2커밋: 1749979 인터체인지 설정·격자·퀘스트 + mergeAreaZones, 8c86685 사용자 판정 반영).
- 미리 만든 diff 파일: `.superpowers/sdd/2026-11-13-interchange-map/review-7b2833a..8c86685.diff`
- 계획서: `docs/superpowers/plans/2026-11-13-map-batch.md` — "Global Constraints"와 "Review Focus" 5항목을 하나씩 일부러 확인한다.
- 설계 문서: `docs/superpowers/specs/2026-11-09-tarkov-route-design.md` (6.1~6.3, 9장 6단계)
- 선례: 커스텀 `src/maps/customs.ts`, 결과 `docs/superpowers/specs/2026-11-13-customs-map-results.md`
- 원장(실행자 판단): `.superpowers/sdd/2026-11-13-interchange-map/progress.md` 의 `Ruling:` 줄과 "Task 2: 사용자 판정" 줄. 사용자 판정(Rocks 10, 가장자리 Danger 띠 막힘, Hole in the Fence 제외, Scav Camp 위치 유지 + 계단 문구, 나머지 승인 — 몰 한 덩어리 20 근사, V-Ex 20,000루블, 지명 17개, 스폰 15 m 포함)은 결정된 사항이므로 지적하지 않는다.
- 검토 방법: `C:/Users/User/.claude/plugins/cache/claude-plugins-official/superpowers/7.0.2/skills/requesting-code-review/code-reviewer.md` 를 읽고 그 방식으로 검토한다.

## 이미 확인된 것(다시 돌릴 필요 없음, 의심되면 돌려도 됨)
- `npx tsc -b`, `npx vitest run`(37파일 531개), `npm run lint`, `npm run build` 통과.
- 인터체인지 퀘스트 43 × 스폰 26 + 묶음 2 = 1170회 루트: 막힌 칸 경로 점 0, 탈출구 없음 0, 못 닿음 0, 최대 31 ms.
- data/raw는 저장소에 없고 이 워크트리에는 복사돼 있다(실데이터 시험이 돈다).

## 중점
1. 공용 코드 수정 `scripts/build-quest-data.ts` 의 mergeAreaZones: 다른 맵(쇼어라인·커스텀·우드 등) 생성물이 바뀌는 경우, 합친 사각형이 엉뚱하게 넓어지는 경우, 경계 조건(10 m, zone 하나, 떨어진 zone).
2. 칠하기 순서(src/maps/interchange.ts)가 사용자 판정과 맞는지: Rocks 10이되 물 위는 0, Danger 막힘, 몰 20.
3. 탈출구 표: Hole Exfill 제외가 build-quest-data의 표 검사(curatedTableMismatches)와 맞고, 조건부 탈출구를 루트 끝으로 고르지 않는지.
4. 영역 미션 진입점 시험 완화(No Swiping 진입점 5개가 Danger 띠 안) — 실제로 사용자가 못 닿는 진입점이 루트에 쓰이는지.
5. 시험이 실제로 무엇을 막는지(통과하지만 아무것도 확인하지 않는 시험).

## 보고 형식
결과를 `.superpowers/sdd/2026-11-13-interchange-map/review-findings.md` 에 쓰고(이 파일만 만든다), worker_done 보고 본문에도 같은 내용을 요약한다.
각 발견: 등급(Critical / Important / Minor), 파일:줄, 무엇이 틀렸는지, 사용자가 겪는 구체적 상황(입력 → 잘못된 결과), 고치는 방향 한 줄.
판단을 미룬 것은 "Declined to judge" 목록으로 따로 적는다.
