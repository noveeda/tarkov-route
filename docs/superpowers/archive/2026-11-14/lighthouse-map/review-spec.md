# 검토 요청: 등대(lighthouse) 루트 맵 — 보고만 하고 코드는 고치지 마세요

저장소: 이 워크트리(브랜치 noveeda/lighthouse-map). 기준: main (merge-base 7b2833a). 범위: 7b2833a..HEAD (커밋 3개).
diff 묶음: .superpowers/sdd/2026-11-13-map-batch/review-7b2833a..1205eeb.diff
계획서: docs/superpowers/plans/2026-11-13-map-batch.md (특히 "Global Constraints", "Review Focus" 1~5를 하나씩 일부러 확인)
설계: docs/superpowers/specs/2026-11-09-tarkov-route-design.md
원장(내린 판정 Ruling: 줄과 사용자 판정): .superpowers/sdd/2026-11-13-lighthouse-map/progress.md

사용자 판정(2026-11-14) — 코드가 이대로인지 확인:
- Lightkeeper 섬은 Digital secure DSP radio transmitter 소지 시에만 감. 지뢰밭 사이 길을 열고, 섬 미션이 루트에 들면 준비물에 그 아이템, 미션 카드에 "Digital secure DSP radio transmitter 소지 필요". 섬 미션 없는 루트는 그 길을 지나지 않음.
- 바위산 막힘. Southern Road·Northern Checkpoint·Path to Shoreline 조건 없음. Armored Train 조건 없음 + 안내 "레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승". Mountain Pass: Red Rebel 얼음도끼(RR)와 Paracord 필요, 방탄조끼 미착용. 맵 이동 해안선·리저브·우드 조건 없음, 쇄빙선 tarkov.dev 조건.

특히 볼 것:
1. 공용 코드 수정(scripts/build-cost-grid.ts LayerRule.paths, scripts/build-quest-data.ts, src/data/types.ts, src/maps/route-maps.ts, src/engine/questRoute.ts Kit.carry, src/app/view.ts, RaidPanel.tsx, MapView.tsx, app.css)이 다른 맵(쇼어라인·커스텀) 동작·생성물을 바꾸는지.
2. 소지품(carryItems)이 준비물·카드에 맞게 나오고 완료한 목표에서는 빠지는지, 세로 배치(준비물 탭)에서도 보이는지.
3. 섬 길(LIGHTKEEPER_PATH)이 지뢰밭 나머지를 열지 않는지, 경로 시험이 충분한지.
4. 조건 없는 탈출구 안내(Poi.note)가 다음 미션 카드·툴팁·루트 목록 어디에 보이고 빠진 곳이 있는지.

실행해도 되는 명령: npx tsc -b, npx vitest run, npm run lint (data/raw·public/data 있음). 파일 수정·커밋 금지.
보고 형식: Critical / Important / Minor로 나눠 파일:줄, 증상(구체 입력 → 잘못된 결과), 근거. 판단을 보류한 항목은 "Declined to judge"로 따로. 끝나면 worker_done으로 보고.
