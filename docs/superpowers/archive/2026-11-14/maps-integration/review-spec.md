tarkov-route 맵 통합 브랜치 검토(보고만 함, 코드·문서 수정 금지, 커밋 금지).

저장소: C:/Users/User/orca/workspaces/tarkov-route/maps-integration, 브랜치 noveeda/maps-integration. 범위: main...HEAD (git diff main...HEAD, git log main..HEAD).
이 브랜치는 main에서 갈라진 여섯 맵 브랜치(noveeda/woods-map, reserve-map, lighthouse-map, interchange-map, factory-map, ground-zero-map)를 차례로 --no-ff 병합한 것이다. 병합 커밋 메시지에 충돌과 해결이 적혀 있다. 원장: .superpowers/sdd/2026-11-14-maps-integration/progress.md(공용 코드 수정 판정 요약, 병합별 기록).
각 맵의 결과 문서: docs/superpowers/specs/2026-11-13-<맵>-map-results.md("공용 코드 수정" 절).

검토할 것:
1. 병합 충돌 해결이 어느 맵 기능을 지우거나 약하게 만들었는지. 각 브랜치 tip(noveeda/<맵>-map)과 main의 diff를 기준으로, 그 브랜치가 공용 파일에 넣은 변경이 HEAD에 모두 살아 있는지 확인하라. 특히 scripts/build-cost-grid.ts(woods LayerRule.outside·blockNoWalkAreas·buildMapCostGrid, lighthouse paths, factory rects·cellSize·supersample — 화소 판정 hit()로 합침, 빌드 main이 buildMapCostGrid를 쓰고 그것이 맵 cellSize·supersample을 따르게 함), src/maps/route-maps.ts, src/data/types.ts, scripts/build-quest-data.ts(woods noWalk, lighthouse carry/note, interchange mergeAreaZones·entriesOnZones), src/engine/questRoute.ts, src/app/view.ts, RaidPanel.tsx(lighthouse exitNoteText + reserve conditionalOnlyExits), RouteList.tsx, GuideCard.tsx, guideCard.ts(CardContent noWalk?·carry), MapView.tsx(ground-zero spawnTip + lighthouse 툴팁), QuestPanel.tsx, app.css.
2. 공용 코드 일관성: 여러 맵의 새 선택 필드가 서로 맞물릴 때 생기는 문제(예: outside 규칙 + supersample, noWalkAreas + cellSize 0.25 m, rects/paths 좌표계, conditionalOnlyExits와 noWalk로 못 가는 탈출구, carry와 noWalk가 같은 카드에 있을 때). 테스트 변경(tests/app/mapChoice.test.ts의 pageTitle 예를 lighthouse → the-lab으로 바꿈, tests/scripts/build-cost-grid.test.ts의 새 시험 'outside 막힘 규칙은 …')이 의도를 지키는지.
3. 각 맵 브랜치에 없던 새 동작이 생겼는지(통합이 만든 회귀).

이미 확인된 것(다시 돌릴 필요 없음, 의심되면 돌려도 됨): npx tsc -b, npx vitest run(43파일 620개, 건너뜀 0), npm run lint, npm run build 통과. npm run build:data(8맵) 뒤 생성물이 쇼어라인·커스텀은 main 체크아웃(C:/Users/User/orca/projects/tarkov-route/public/data)과, 여섯 맵은 각 맵 워크트리(C:/Users/User/orca/workspaces/tarkov-route/<맵>-map/public/data/<맵>)와 builtAt 빼고 바이트·JSON이 같음. 맵별 route-check 막힌 칸 0. 다른 워크트리 폴더는 읽기만 하라.

보고 형식: Critical / Important / Minor로 나눠, 각 항목에 파일:줄, 무엇이 잘못됐는지, 근거(어느 브랜치의 어떤 변경이 사라졌거나 어떤 입력에서 틀리는지), 고치는 방향. 문제가 없으면 확인한 항목 목록과 함께 "없음"이라고 적어라. 보고서를 .superpowers/sdd/2026-11-14-maps-integration/review-report.md에 쓰고 worker_done으로 요약을 돌려줘라.
