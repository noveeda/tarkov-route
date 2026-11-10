# 작업 8 보고: 화면 (A안 군용 PDA)

Status: DONE (concerns below)
Commit: `325a054 feat: Shoreline quest route app (PDA layout)`

## Files
- `src/app/App.tsx`: Worker 생성. `ready` → Planner, requestId 없는 `error`/Worker `error` → 전체 화면 "데이터를 불러오지 못했습니다" + 메시지
- `src/app/Planner.tsx` (추가): `useReducer(reducer, loadState(...))`, requestId 카운터(useRef), Worker 결과/오류, 복원 후 재계산, `saveState`, 탭
- `src/app/QuestPanel.tsx`: 왼쪽 머리글·탭·퀘스트 목록
- `src/app/RouteList.tsx` (추가): 왼쪽 루트 화면(정류장, EX, 가는 길에, 도달 불가)
- `src/app/MapView.tsx`: Leaflet 지도, 마커, 경로선, 상단 바(안내/버튼), 경고 띠, 출처
- `src/app/RaidPanel.tsx`: 다음 목표, [ 완료 ], 퀘스트 완료 기록, 준비물, 계산 정보
- `src/app/view.ts` + `tests/app/view.test.ts`: 로직이 있는 표시 함수(20 tests)
- `src/app/app.css`, `src/main.tsx`, `index.html`(제목 `쇼어라인 루트`)

## Requirement mapping
왼쪽(300px)
- 퀘스트 화면: 머리글 `SHORELINE · PMC`, 맨 위 `선택 N`, 검색(이름 부분 일치, 대소문자 무시: `questList`), 행 = 체크박스(각진 사각형) · 이름 · 상인 · Lv · K(카파, 앰버) · 목표 수. 완료 기록 퀘스트는 아래로 보내고 흐리게 + "완료".
- 루트 화면: 번호(01..) · 퀘스트명 · 목표 설명 · 층(`floorText`, approx면 "근사 위치" — ruling 1). 완료는 줄 긋기, 다음은 강조(번호칸 앰버 채움). 끝에 `EX 탈출: <이름>`(정류장을 다 마치면 EX 강조). 이어서 "가는 길에", "도달 불가"(경고색). optional 목표는 "선택" 표시. 행을 누르면 완료 토글(가는 길에 목표를 완료할 수단).
- 탭 `퀘스트 | 루트`. 스폰을 고르면 루트, 스폰이 풀리면 퀘스트로 자동 전환. 사용자가 고른 탭은 스폰 유무가 바뀔 때까지 유지.

가운데 지도
- `CRS.Simple`, `map.svg`, [lat,lng] = [H − sy, sx], bounds [[0,0],[H,W]]. 지도 필터 그대로.
- ruling 7: 지도 그림은 자체 pane(z 250), 경로선 overlayPane(400), 마커 markerPane(600). ruling 8: `doubleClickZoom: false`.
- 스폰 전: 스폰 130개를 작은 클릭 점으로, 선택 퀘스트 route 후보를 번호 없는 앰버 테두리 마커로(`candidatePoiIds`). 탈출구는 비조건부 녹색 테두리, 조건부 회색, 툴팁에 `conditionReason`(ruling 2). 상단 문구 "스폰한 위치를 클릭하세요".
- 스폰 후: 스폰 점 숨김, 고른 스폰은 `S`. 번호 정류장 마커, 경로선(지나온 `#4d4838`, 지금 앰버 실선 4px, 남은 앰버 점선 `8 6` .7 — `legStates`). 다음 정류장은 앰버 채움 32px. 고른 탈출구는 녹색 채움 `EX`(조건부라도 퀘스트 지정이면 녹색 — ruling 2). 툴팁에 목표 설명(데이터 문자열은 textContent로 넣음).
- 같은 좌표의 정류장은 마커 하나로 합쳐 `2·3·4`로 표시(`stopMarkers`). 실제 데이터에서 "낚시 장비"의 보트 목표 3개가 서로 다른 Poi id로 같은 좌표에 있어 번호가 가려졌기 때문.
- 버튼 `스폰 다시 선택`(resetSpawn), `레이드 종료`(endRaid). 스폰 없으면 비활성.
- `exitRestrictionMissing`이면 지도 위 경고 띠(경고색 바탕).
- 출처: 오른쪽 아래 Leaflet attribution `지도·데이터: tarkov.dev (CC BY-NC-SA 4.0)`.

오른쪽(360px)
- 다음 목표(루트가 있을 때 맨 위): `NN 목표 설명`(22px), 퀘스트명 · 층(근사 위치), `다음 정류장까지 N m`(해당 leg의 폴리라인 길이, `nextLegMeters`), `[ 완료 ]`(toggleObjectiveDone), 탈출구 이름. 정류장을 다 마치면 `EX 탈출: …`과 탈출구까지 거리. 고른 탈출구가 조건부면 "탈출 조건: …"(녹색) — ruling 2.
- 퀘스트 완료: 선택 퀘스트 중 route·onTheWay(선택 목표 제외) 목표를 다 한 것에 `퀘스트 완료로 기록`(markTaskCompleted). `otherMapObjectives > 0`이면 버튼 대신 "다른 맵 목표 N개 남음"(ruling 3, `questCompletion`).
- 준비물(`buildKit` → `kitSections`): 열쇠(OR 묶음은 "또는"), 마커, 설치 아이템, FIR 획득, 사격 조건(퀘스트명 · 조건). `[ ]/[x]` 체크는 컴포넌트 state만, 저장 안 함.
- 계산 정보: `계산 N ms · 총 N m`(작게, 흐리게).
- 계산 오류(requestId 있음): 오른쪽 패널 위 경고 상자 + 지도 상단 바에 "계산 실패: …". 지금 기다리는 요청의 오류만 표시, 화면은 계속 쓸 수 있고 `스폰 다시 선택`으로 재시도(ruling 6).

시작·저장
- `ready` 뒤 Planner가 `loadState`로 초기 상태를 만든다. ruling 4: `window.localStorage` 접근을 try/catch, 실패 시 null.
- RF4: `needsReplan(state)`(스폰 있음 · 루트 없음 · 대기 없음)이면 effect에서 새 requestId로 `pickSpawn` + Worker 요청.
- 상태가 바뀔 때마다 `saveState`.
- ruling 5: requestId는 `useRef` 카운터.
- RF1: 결과는 항상 `routeResult`로 dispatch, 리듀서가 대기 id와 다르면 버림. 퀘스트 체크 변경 시 리듀서가 스폰/루트를 지움.

스타일: 바탕 `#121110`, 글자 `#c9c2a6`, 강조 `#e0a526`, 탈출 `#8fb573`, 경고 `#d9534f`. IBM Plex Mono + IBM Plex Sans KR. border-radius 0, 그림자·그라데이션·이모지 없음, Leaflet 줌 버튼·툴팁·attribution도 각지게 덮어씀. 스크롤바도 어두운 색.

## Decisions to confirm
1. **Plan 요청의 `doneObjectiveIds`는 항상 `[]`** (`planRequest`). 루트를 (스폰, 퀘스트)만으로 정해서 새로고침 뒤에도 정확히 같은 루트가 그려지고 완료 정류장은 줄 그어진 채 남는다(RF4 "같은 루트"). 상태의 done을 넘기면 새로고침 뒤 완료 정류장이 빠지고 스폰에서 남은 정류장으로 바로 가는 다른 루트가 된다. 대가: 레이드 중 `스폰 다시 선택`을 하면 이미 한 정류장도 루트에 다시 들어간다(줄 그어진 채).
2. 퀘스트 완료 판정에서 optional 목표는 빼고, offRaid도 뺀다. in-raid 목표가 하나도 없는 퀘스트는 바로 "완료로 기록"이 뜬다(문자 그대로 적용).
3. 루트 계산 중에는 스폰 전처럼 후보 마커를 계속 보여 준다.

## Concerns
- **완료 기록과 레이드 흐름이 충돌한다(작업 7 리듀서 동작)**: 선택한 퀘스트에 `markTaskCompleted`를 하면 리듀서가 선택에서 빼면서 스폰·루트를 지운다. 그런데 `endRaid`가 `doneObjectiveIds`를 비우므로 완료 기록 버튼은 레이드 중에만 뜬다. 결국 레이드 중 한 퀘스트를 기록하면 나머지 퀘스트의 루트도 사라지고 스폰부터 다시 골라야 한다. UI에서는 고치지 않았다(리듀서 계약 변경이 필요).
- `toggleTask`는 `doneObjectiveIds`를 지우지 않으므로 이전 선택에서 완료한 목표 id가 남는다(스모크의 저장값에서 확인). 루트 계산에는 영향 없음(done을 넘기지 않음). 표시상으로는 같은 퀘스트를 다시 고르면 그 목표가 완료로 보인다. 리듀서 쪽 의도라면 문제 없음.
- 현재 데이터에서는 도달 불가 목표가 0개라(30 m 보정) "도달 불가" 목록은 스모크로 확인하지 못했다. 코드 경로는 단순 목록이다.
- 스모크는 지시된 5199 대신 **5207**에서 했다. 5199는 이미 다른 node.exe(PID 17324, 제목 `tarkov-route`인 예전 코드의 Vite)가 쓰고 있었고, 내가 띄운 것이 아니라 건드리지 않았다.

## Checks
```
npx tsc -b        → clean
npm test          → Test Files 14 passed, Tests 154 passed (view.test.ts 20개 추가)
npm run lint      → oxlint, 경고·오류 0
npm run build     → built; dist/assets/quest.worker-*.js 7.94 kB, index-*.js 388.81 kB
```

## Smoke (headless Chrome 157 over CDP, `npx vite --port 5207`, 1600×900)
- 제목 `쇼어라인 루트`, 퀘스트 80행, 스폰 점 130, 탈출구 12, 상단 "스폰한 위치를 클릭하세요", 출처 문구 표시.
- "의료 개인 정보 보호 - 파트 2" + "낚시 장비" 선택 → `선택 2`, 후보 마커 4 → 스폰 클릭 → 약 55 ms 뒤 루트(계산 23 ms, 정류장 4, 1635 m), 스폰 점 0개로 숨김, 마커 `1`, `2·3·4`, 경로 5구간.
- [ 완료 ] 두 번 → 완료 행 2, 선 색 `#4d4838 ×2, 앰버 실선, 앰버 점선 ×2`, 다음 = 03.
- 저장값 확인 후 새로고침 → 130 ms 뒤 루트 다시 그려짐, 루트 목록(클래스+텍스트)이 새로고침 전과 **동일**(RF4).
- 레이드 중 퀘스트 체크 변경 → 정류장 0, 스폰 점 130 다시 표시, "스폰한 위치를 클릭하세요"(RF1).
- 12개 퀘스트 → 계산 17 ms, 정류장 12, 2359 m, 합친 마커 `8·9·10`, `11·12`, 탭 자동 `루트`.
- "정보의 출처"(지정 탈출구 Road to North V-Ex, 조건부) + "시청자" → 고른 탈출구 녹색 채움, 오른쪽 "탈출 조건: 통행료 필요". 모든 목표 완료 후 "다른 맵 목표 2개 남음" / "6개 남음"(버튼 없음, ruling 3).
- 콘솔: vite 연결 로그와 React DevTools 안내뿐, 오류·예외 0.
- 서버(5207)와 Chrome은 종료함. 스크린샷: scratchpad `smoke-out/*.png`(저장소 밖).

## Self-review
- 브리프 화면 요구 항목과 ruling 1–9를 위 매핑대로 하나씩 확인함.
- 한눈에 읽기: 다음 목표를 오른쪽 맨 위 22px, 거리 앰버 16px, [ 완료 ] 전체 폭 큰 버튼. 지도 상단 바에 상태 한 줄.
- AI 슬롭 없음: 둥근 모서리·그림자·그라데이션·이모지 없음, 장식 여백 없음, 카드 대신 점선 구분 행.
- 컴포넌트 모두 160줄 이하. 로직은 `view.ts`에 모아 테스트.

---

## Fix round 1

Commit: `b6549d2 fix: keep spawn when recording a quest complete mid-raid, UI polish`

### Important: 레이드 중 완료 기록이 다른 퀘스트 루트를 지움
- `src/app/state.ts` `markTaskCompleted`(선택한 퀘스트): completedTaskIds에 넣고 선택에서 빼며, **spawnPoiId는 유지**하고 `route = null`, `pendingRequestId = null`로 둔다. 선택이 비면 spawnPoiId도 null. 선택하지 않은 퀘스트는 예전 그대로(루트 유지).
- `tests/app/state.test.ts`: 옛 동작을 고정하던 테스트를 바꿈(선택 ['t1','t2']에서 t1 기록 → 선택 ['t2'], 스폰 3 유지, 루트·대기 null, 늦게 온 requestId 5 결과는 버림). 마지막 선택을 기록하면 스폰도 지우는 테스트를 추가.
- `tests/app/view.test.ts`: 리듀서 + `needsReplan` 테스트 추가. 퀘스트 둘 중 하나를 기록하면 `needsReplan`이 true(같은 스폰), 마지막 것까지 기록하면 false.
- Planner의 기존 `needsReplan` effect가 새 requestId로 같은 스폰에서 다시 요청한다(코드 변경 없음).

### Small items
1. `레이드 종료`: `spawnPoiId === null && doneObjectiveIds.length === 0`일 때만 비활성(MapView).
2. 경고 띠(`exitRestrictionMissing`)가 생기거나 없어지면 effect에서 `map.invalidateSize()`. 현재 데이터에는 이 경고가 나는 퀘스트가 없어 브라우저에서는 확인하지 못했다(코드 경로만 확인).
3. 계산 오류: 루트 탭에 "계산 실패: <메시지>"(경고색). Planner의 `currentError`를 QuestPanel → RouteList로 넘긴다. 지도 바, 오른쪽 패널과 같은 값.
4. 가는 길에 행: 번호칸 `··` 대신 `[ ]` / `[x]`(앰버, 완료 행에서도 취소선 없음).
5. 왼쪽 머리글(`SHORELINE · PMC`, `선택 N`)과 탭을 `.panel-top`(position: sticky, 바탕색)으로 묶음.

### Checks
```
npx tsc -b     → clean
npm test       → Test Files 14 passed, Tests 156 passed
npm run lint   → 0 warnings
npm run build  → built
```

### Smoke (headless Chrome, Vite on 5211, then stopped)
- 퀘스트 목록을 800px 스크롤 → 머리글 top 14px, 탭 bottom 69px로 제자리(스크린샷 확인).
- 빈 상태에서 `레이드 종료` 비활성.
- "The Cult" + "낚시 장비" 선택 → 스폰 → 정류장 4, 1968 m. The Cult의 정류장과 가는 길에 행을 완료로 표시(가는 길에 칸이 `[x]`) → 오른쪽에 "The Cult 퀘스트 완료로 기록".
- 기록 클릭 → 61 ms 뒤 다시 계산: `선택 1`, 탭 `루트`, 스폰 점 0 / `S` 1(같은 스폰), 정류장 3(낚시 장비만), 1055 m, 탈출구가 Tunnel에서 Pier Boat로 바뀜. 저장값 `spawnPoiId: 0` 유지, completedTaskIds에 The Cult.
- 남은 퀘스트도 완료 후 기록 → `선택 0`, 스폰 점 130 다시 표시, `스폰 다시 선택` 비활성, `레이드 종료` 활성(done 남음). 레이드 종료 → done 비워지고 `레이드 종료` 비활성. 완료 퀘스트 2개는 목록 아래 흐리게.
- 콘솔 오류·예외 0.
