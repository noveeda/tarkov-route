리저브 맵 루트 작업 검토(보고만 함, 코드 수정 금지).
범위: 이 워크트리 브랜치 noveeda/reserve-map, 기준 main (`git diff main...HEAD`). 커밋 97ca736(리저브 설정·비용 격자·탈출구 표), 73fbaf4(조건부 탈출구만 있는 맵의 루트 끝 표시, 공용 화면 코드).
계획서: docs/superpowers/plans/2026-11-13-map-batch.md (특히 Review Focus 1~5). 설계: docs/superpowers/specs/2026-11-09-tarkov-route-design.md.
원장(판정 Ruling 줄 포함): .superpowers/sdd/2026-11-13-reserve-map/progress.md — 판정들을 따져 보라.
사용자 판정(2026-11-14): 탈출구가 전부 조건부라 가까운 탈출구로 안내하지 않고, 루트 끝(다음 미션 띠·루트 목록·RaidPanel "탈출")에 "조건부 탈출구만 있음" + 탈출구별 조건 목록. 조건 없는 탈출구가 있는 맵은 동작 그대로여야 한다.
특히 볼 것: 다른 맵(커스텀·쇼어라인·우드 등) 회귀, 지뢰밭·경계 밖 통과, 리저브 탈출구 조건 표와 데이터 키 일치, 퀘스트가 탈출구를 지정한 경우 표시, 시험의 충실성.
실데이터는 public/data/reserve, data/raw에 있다. 검사: npx tsc -b && npx vitest run && npm run lint.
결과: Critical/Important/Minor로 나눠 파일:줄과 근거를 .superpowers/sdd/2026-11-13-reserve-map/review-findings.md에 쓰고 끝내라.
