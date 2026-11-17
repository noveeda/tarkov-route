# route-skip 원장 (2026-11-17)

요청: 루트 진행 중 정류장 [패스] (킬퀘 등 그 자리에서 못 끝내는 정류장을 완료 없이 넘김).

## 구현
- state.ts: `skippedObjectiveIds`, 액션 skipObjective/unskipObjective. nextStopIndex는 완료·패스를 모두 건너뜀.
  레이드 종료·스폰 해제·스폰 새로 선택(pickSpawn)에서 비움. 새로고침 복원 재계산은 `restore: true`로 유지.
  맵별 저장 상태에 저장(옛 형식은 빈 목록, 데이터에 없는 id는 버림).
- UI: NextBlock(MissionBar·RaidPanel 공용)에 [ 패스 ], RouteList 패스 행(흐림·"패스 · 눌러서 취소", 누르면 취소), 지도 마커 `is-skipped`(점선).
- 탈출 정류장·가는 길에는 패스 버튼 없음. 자동 층 전환은 nextIdx 기준이라 그대로 따라감. 키보드 변경 없음.

## 검증
- 순수 도우미 시험 추가(state·view). tsc -b, vitest, lint, build 통과.
- Orca 브라우저 http://localhost:5185: 패스 → 다음 미션 이동, 목록 표시, 패스 취소, 새로고침 유지, 레이드 종료 시 비움을 세로·가로로 확인.
- 발견·수정: 새로고침 복원이 pickSpawn으로 다시 계산해 패스를 지우던 문제 → restore 플래그.
