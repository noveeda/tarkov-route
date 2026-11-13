# 검토 요청: 그라운드 제로 루트 맵 (보고만, 코드 수정 금지)

범위: `git diff main...HEAD` (merge-base 7b2833a, 브랜치 noveeda/ground-zero-map, 커밋 e0e2bac, 23c8a65). 기준 브랜치 main.
계획서: docs/superpowers/plans/2026-11-13-map-batch.md (작업 1·2, Global Constraints, Review Focus 1~5를 하나씩 확인).
설계: docs/superpowers/specs/2026-11-09-tarkov-route-design.md (6.1~6.3, 9장 6단계).
원장: .superpowers/sdd/2026-11-13-ground-zero-map/progress.md — `Ruling:` 줄과 사용자 판정(2026-11-14)을 보고 판단의 타당성을 따진다.
선례: 커스텀 src/maps/customs.ts, docs/superpowers/specs/2026-11-13-customs-map-results.md.

중점:
1. 칠하기 순서(src/maps/ground-zero.ts): Buildings 0 / Floor-1 20(선 1.5)이 미션·스폰을 가두거나 벽을 뚫는 경로를 만드는지.
2. 연결 지역 시험을 경계 안 칸으로 잰 판정이 경계 밖 루트를 허용하지 않는지(Review Focus 3).
3. 조건부 탈출구가 루트 끝으로 골리지 않는지, 조건 표 키가 데이터와 맞는지, Pinewood Basement·UN Roadblock 제외(사용자 확인).
4. 공용 코드 수정(src/app/view.ts spawnFloorNote, src/app/MapView.tsx spawnTip, src/app/app.css .tip-sub): 다른 맵 회귀, XSS(textContent만 쓰는지), 툴팁 표기.
5. 기준 해시 시험(tests/maps/ground-zero.test.ts)과 다른 맵 기준 시험이 유지되는지.
검사 명령: npx tsc -b && npx vitest run && npm run lint && npm run build (실데이터 public/data, data/raw는 이미 있음).

보고 형식: Critical / Important / Minor, 각 항목 파일:줄, 실패 시나리오, 근거. 판단을 미룬 것은 "Declined to judge" 목록. 마지막에 판정(Ready / With fixes / Not ready). 결과를 .superpowers/sdd/2026-11-13-ground-zero-map/review-findings.md에 쓰고 worker_done으로 보고한다. 소스 코드는 고치지 않는다.
