# Ctrl+휠 층 바꾸기 (2026-11-14)

- floorView.ts: `wheelFloor`(순수), `WHEEL_GAP_MS=200`. 시험 4건 추가(tests/app/floorView.test.ts).
- MapView.tsx: stage에 캡처 단계 non-passive wheel 리스너(hasFloors일 때만). Ctrl+휠이면 preventDefault+stopPropagation(페이지 확대·Leaflet 휠 확대 차단), pickFloorRef로 층 버튼과 같은 처리(chooseFloor).
- FloorSwitch.tsx: 층 버튼 묶음에 title="Ctrl+휠".
- 검증: tsc -b, vitest, lint, build 통과. Orca 브라우저(5182) 쇼어라인에서 WheelEvent 스크립트: Ctrl+휠 위 1→2→3(끝에서 정지), 아래 3→2→1→지하(끝에서 정지), 모두 defaultPrevented=true, 지도 폭 불변(확대 없음); 연속 두 이벤트는 한 번만 반영; Ctrl 없는 휠은 지도 확대(551→927px)·층 불변.
- 알려진 부작용: 노트북 트랙패드 pinch는 Chrome에서 Ctrl+휠로 들어와 층 바꾸기가 된다.
- 층 없는 맵: 리스너를 달지 않아 동작 그대로(코드로 확인, 실제 화면 확인은 안 함).
- 검토 워커 안 띄움(지시).

## Ctrl+휠 수정 (사용자 피드백 2026-11-14: "전환이 매끄럽지 않다, 1틱에 즉시")
- 원인 1: WHEEL_GAP_MS=200 무시 구간(연속 휠 칸 씹힘). 원인 2: 층 바꿀 때마다 `setUrl`로 큰 SVG 재로딩.
- floorView.ts: WHEEL_GAP_MS 삭제, `WHEEL_TICK=100`. `wheelFloor`는 `acc`(deltaY 누적)를 받아 |acc|>=100이면 즉시 한 층 + acc 0, 방향이 바뀌면 acc 초기화, 끝 층은 그대로(acc는 비움). deltaMode가 줄/쪽이면 이벤트 1개 = 1틱.
- MapView.tsx: 지도 만들 때 층 4장 imageOverlay를 모두 만들어(opacity 0, 같은 BASE_PANE·`map-floor`) 미리 불러 두고, 층이 바뀌면 `setOpacity`로 고른 층만 1. 지상 흐리게(GROUND_DIM)는 그대로. setUrl 제거.
- 시험(floorView.test.ts): 1틱=즉시 한 층, 연속 3틱, 줄 단위, 10×9 안 바뀌고 10번째에 바뀜, 방향 전환 초기화, 끝 층, 층 없는 맵/Ctrl 없음. 200 ms 시험은 삭제.
- 검증: tsc -b, vitest(629), lint, build 통과.
- Orca 브라우저(5182) 실측(setTimeout 폴링으로 이벤트 발사 → 보이는 층 바뀜까지, performance.now): Ctrl+휠 1틱 3.4~6.1 ms(지하→3층→지하 왕복 모두), 층 버튼 4.2~9.6 ms. 10×9 작은 이벤트는 100 ms 뒤에도 불변, 10번째에 7 ms에 바뀜. 끝 층(3층 위·지하 아래)은 변화 없음. (rAF 폴링은 백그라운드 스로틀로 83 ms 단위라 쓰지 않음.)
- 검토 워커 안 띄움(지시). main 병합 안 함.
