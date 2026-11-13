# 검토 결과: 커스텀 맵 루트 (main...HEAD, 4992491..6aa21b3, 7커밋)

검토자: 검토 워커(보고만 함), 2026-11-13. 방식: superpowers `requesting-code-review/code-reviewer.md`. 한 번에 읽고(diff 전체, 계획서, 원장), 의심 가는 곳은 실데이터(`data/raw/json/maps.json`, `public/data/*/quests.json`)와 소스로 따로 확인했다. vitest·build:data는 다시 돌리지 않았다(이미 확인됨).

## 잘된 점

- 일반화가 꼼꼼하다. 쇼어라인 값이 `SHORELINE_ROUTE_MAP`으로 그대로 옮겨졌고, 층 판정 함수도 그대로 옮겨졌다(`shorelineFloorOf`, quests.json 해시 동일). MapView는 `routeMap.hasFloors && stairs` 조건으로 쇼어라인 화면 동작을 그대로 지킨다.
- 탈출구 표 검사(`curatedTableMismatches`)가 맵별로 돌고, `realSwitches`는 문자열 스위치 id만 거른다. 원본 형식이 바뀌면 조건 없는 탈출구 검사가 빌드를 멈추므로 조용히 깨지지 않는다.
- 커스텀 기본 탈출구 후보는 `!conditional`인 3개(Crossroads, Trailer Park, ZB-1011)뿐이다(`questRoute.ts:74`). 조건부 탈출구는 퀘스트가 이름으로 요구할 때만 고른다(예: 정보의 출처 → Dorms V-Ex, 조건 문구가 함께 나옴).
- 맵 전환: `Root`의 `key={route.id}`로 App·Planner·워커를 새로 만들고, 저장 키가 `tarkov-route.v1.<mapId>.state`로 나뉘며, 레이드 확인은 지금 맵의 저장 상태만 본다. 옛 키 옮기기는 덮어쓰지 않고 한 번만 한다. 시험도 붙어 있다.
- `keepFitted`: Leaflet `invalidateSize`가 movestart·zoomstart를 내지 않는다는 전제가 Leaflet 1.9 동작과 맞고, fit 도중의 이벤트는 `fitting` 플래그로 거른다. 프로그램이 지도를 옮기는 곳은 랜드마크 클릭(`flyToBounds`, 사용자 동작)뿐이다.
- 원장의 판정(Ruling)마다 "틀렸다면 무엇이 달라지는지"가 적혀 있어 검토하기 쉬웠다.

## 발견

### Critical
없음.

### Important

**I-1. 퀘스트 진행 기록(완료 목표·완료 퀘스트)이 맵별로 나뉘어, 두 맵에 걸친 퀘스트는 한 맵에서 끝내도 다른 맵에 안 끝난 것으로 남는다** — 계획서 자체의 문제
- 파일: `src/app/state.ts:28-31`(stateKey), `src/app/state.ts:139-152`(saveState가 doneObjectiveIds·completedTaskIds를 맵 키에 저장), `src/app/QuestPanel.tsx:63-65`(완료 퀘스트 숨김이 맵 상태의 completedTaskIds만 봄).
- 무엇이 틀렸나: 계획서 작업 4가 "진행 기록, 완료 미션 기억"도 맵별로 저장하라고 했고, 구현은 그대로 따랐다. 하지만 퀘스트 진행은 맵이 아니라 계정 단위다. 지금 데이터에서 쇼어라인과 커스텀 quests.json에 같이 있는 퀘스트가 **28개**이고, 그중 다수가 같은 목표 id를 공유한다(예: New Beginning 목표 5개, 퍼니셔 - 파트 5 목표 8개, 야간 작전 3개, 요충지 탈환 route 목표 1개).
- 사용자가 겪는 상황: 쇼어라인에서 "New Beginning"의 전달(offRaid) 목표를 완료로 체크하거나 "퀘스트 완료"를 누른다 → 커스텀으로 바꾸면 같은 퀘스트가 목록에 그대로 있고, 완료한 목표가 다시 준비물·루트에 들어간다. 반대 방향도 같다.
- 고치는 방향: 선택·스폰·계산 기준(plannedTaskIds·plannedDoneIds)은 맵별로 두고, `doneObjectiveIds`·`completedTaskIds`는 맵과 상관없는 키 하나(`tarkov-route.v1.progress`)로 나눈다. 계획서와 다른 결정이므로 사용자 확인 후.

**I-2. "쇼어라인 생성물 바이트 비교 테스트"가 자동 시험으로 없다. 쇼어라인 표가 그대로인지 보는 유일한 시험은 항상 통과한다** (중점 1, 6)
- 파일: `tests/maps/route-maps.test.ts:5-7`.
- 무엇이 틀렸나: `ROUTE_MAPS.shoreline.paintOrder`는 `SHORELINE_ROUTE_MAP.paintOrder = SHORELINE_PAINT_ORDER`, 즉 **같은 배열 객체**다. `toEqual`은 정의상 통과하고, 누가 `SHORELINE_PAINT_ORDER`를 고쳐도 통과한다. Review Focus 1은 "작업 1에서 생성물 바이트 비교 테스트로 막는다"인데, 실제로는 원장에 적은 수동 해시 비교(작업 1·4·5에서 세 번, 모두 일치)뿐이다. 탈출구 표·트랜짓 표·`spawnClusterMeters 20`·`floorOf`·`hasFloors` 같은 쇼어라인 설정 값을 고정하는 시험도 없다.
- 사용자가 겪는 상황: 지금은 문제없다(수동 해시 일치). 다음 계획(6-B, 리조트 층 일반화)에서 쇼어라인 설정을 다시 옮기다가 칠하기 순서나 스폰 묶음 반경이 바뀌어도 `npx vitest run`은 초록이고, 쇼어라인 루트가 조용히 달라진다.
- 고치는 방향: 작업 1 기준 해시(원장 `t5-hashes-2.txt`)를 시험 고정값으로 넣는다. 예: 실데이터가 있을 때만 도는 시험에서 `buildMapData(raw, {map: SHORELINE_ROUTE_MAP})`의 quests(builtAt 제외) 해시와 `buildCostGrid(Shoreline.svg, …)` 해시를 비교하고, `paintOrder`는 리터럴 스냅숏과 비교한다.

### Minor

**M-1. 다리 시험이 다리가 막혀도 통과한다** (중점 6)
- 파일: `tests/scripts/build-cost-grid.test.ts:114-118`.
- 무엇이 틀렸나: "라벨 10 m 안에 가장 큰 연결 지역 칸이 있다"는 강 양쪽 둑 중 한 칸만 있어도 참이다. 게다가 강 틈 A·B(사용자 판정으로 열어 둠) 때문에 양쪽 둑이 이미 한 덩어리라, 다리 칸이 통째로 0이 되어도 시험과 95% 연결 시험이 모두 통과한다. 계획서 문구 그대로 구현한 것이라 계획서 시험 설계의 약점이다.
- 사용자가 겪는 상황: SVG 갱신이나 칠하기 순서 수정으로 Main Bridge가 막힌다 → 시험은 초록, 루트는 강 틈 B(6 m)로 돌아가 사용자는 다리 대신 물가를 건너는 경로를 보게 된다.
- 고치는 방향: 다리 양 끝(둑 두 점)을 정하고, 강 틈 A·B 칸을 막은 격자 복사본에서 두 점이 같은 덩어리인지, 또는 다리 중심선 칸들의 비용이 0이 아닌지 본다.

**M-2. 커스텀 지도 그림은 늘여지지 않고 가운데 맞춤으로 그려지는데, 비용 격자는 늘여 칠한다. 남북 끝에서 최대 약 2.5 m 어긋난다** (작업 1 Ruling 28의 전제 확인 필요)
- 파일: `scripts/build-cost-grid.ts:192-198`(stretchTransform), `public/data/customs/map.svg` 루트 요소(`viewBox="0 0 1062.4827 535.17401"`, width/height·preserveAspectRatio 없음), `src/app/MapView.tsx:258`(L.imageOverlay).
- 무엇이 틀렸나: Ruling은 "tarkov.dev처럼 그림을 평면에 늘여 놓는다"를 전제로 격자를 가로 ×1.00708, 세로 ×1.0165로 따로 늘였다. 그런데 이 앱은 `<img>`(Leaflet imageOverlay)로 SVG를 그리고, preserveAspectRatio가 없으면 기본값 `xMidYMid meet`라 그림은 **같은 비율(×1.00708)로 줄여 세로 가운데**에 놓인다(위아래 2.52 m씩 빈 띠). 그러면 그림과 격자의 세로 차이는 북쪽 끝 +2.5 m, 가운데 0, 남쪽 끝 −2.5 m다(가로는 0). Dorms 근처는 약 1.7 m.
- 사용자가 겪는 상황: 최대 확대(1 m ≈ 8 px)에서 Dorms·Trailer Park 쪽 경로선이 그림 속 담장이나 길에서 10~20 px 비켜 그려져, 담을 뚫고 가는 것처럼 보인다. 마커(tarkov.dev 투영)가 그림과 격자 중 어느 쪽에 맞는지에 따라 실제 위치 오차도 될 수 있다.
- 고치는 방향: 한쪽으로 맞춘다. build:maps가 커스텀 map.svg에 `preserveAspectRatio="none"`을 넣어 그림도 늘이거나(Ruling 전제와 같게), stretchTransform을 같은 비율 + 가운데 맞춤으로 바꾼다. 어느 쪽이 맞는지는 남북 끝 랜드마크(예: Dorms 라벨·Trailer Park 탈출구 마커)가 그림과 겹치는지 최대 확대에서 보고 정한다.

**M-3. 커스텀 다음 미션 띠의 탈출구 줄에는 층이 "지하"로만 나오고 "건물 층은 대략"이 붙지 않는다** (중점 4)
- 파일: `src/app/RaidPanel.tsx:69`(`{exit.floor}`를 그대로 출력).
- 무엇이 틀렸나: 정류장·카드는 `floorText(…, roughFloors)`를 쓰지만 탈출구 줄은 원시 값을 쓴다. 커스텀 탈출구 5개가 tarkov.dev 지하 범위(높이 ≤ 0.5 m, 사각형) 때문에 "지하"다. 그중 ZB-1011은 기본 후보(조건 없음)라 자주 나온다. Old Gas Station(y −1.63)은 땅 높이인데 작은 지하 사각형 `[[314,-173],[308,-184]]`에 들어가 "지하"가 된다.
- 사용자가 겪는 상황: 커스텀 루트 마지막에 "EX 탈출: ZB-1011 / 지하"가 나와, 정류장과 달리 층이 정확한 것처럼 보인다(층 격자가 없으니 실제로는 지상으로 계산됨).
- 고치는 방향: `exit.floor` 대신 `floorText(exit.floor, false, index.roughFloors)`를 쓴다.

**M-4. 쇼어라인 탭 제목이 "쇼어라인 루트"에서 "쇼라 루트"로 바뀌었다** (중점 1, 5)
- 파일: `src/app/mapChoice.ts:34-38`, `index.html:13`(`<title>쇼어라인 루트</title>`), `tests/app/mapChoice.test.ts:48`.
- 무엇이 틀렸나: 탭 제목이 registry `label`(쇼어라인은 '쇼라')을 따르게 되어 쇼어라인 화면 문구가 바뀌었다. 시험이 '쇼라 루트'를 기대하므로 의도일 수 있지만 원장에는 판정 줄이 없다. index.html의 처음 제목과 달라서 첫 화면에서 "쇼어라인 루트" → "쇼라 루트"로 깜박인다.
- 사용자가 겪는 상황: 쇼어라인을 열면 탭 제목이 잠깐 "쇼어라인 루트"였다가 "쇼라 루트"가 된다.
- 고치는 방향: 의도라면 원장에 판정을 적고 index.html 제목을 맵과 상관없는 이름(예: "타르코프 루트")으로 바꾼다. 의도가 아니면 쇼어라인 제목만 원래 문구로 둔다.

## Declined to judge

- **6aa21b3(지도 다시 맞춤·탭 제목)이 계획서 범위 밖이다**: 원장 작업 3 "참고"의 두 항목을 고친 것으로 적혀 있다. 범위 추가가 괜찮은지는 사용자가 정할 일이라 지적하지 않았다(코드 자체는 위 M-4 말고는 문제를 찾지 못함).
- **Dorms V-Ex 조건 문구(1인당 5,000루블)와 원본 transferItem(20,000루블)이 다르다**: EFT Library 기준 손 표가 원본보다 앞서는 것은 기존 규칙이고, 탈출구 확인 항목은 사용자가 기본값 유지로 판정했다.
- **ZB-1013 열쇠, RUAF Roadblock 제외, Railroad to Reserve 제외, 스폰 쪽 제한 없음, Railroad Passage 지도 밖, 강 틈 A·B, 커스텀 지명 영어**: 사용자 판정이 끝난 사항.
- **커스텀 층 판정(2층 범위 `[[239,3],[169,-160]]` 높이 5.7 m 이상처럼 큰 사각형)**: tarkov.dev 원본 범위를 그대로 쓴 것이고, 이번 계획은 표시만 하므로 실제 층이 맞는지는 6-B에서 볼 일이다.
- **`build-floor-grids.ts:206`의 `OUT_DIR = 'public/data/shoreline'` 고정, `FloorDebug.tsx:12`의 `data/shoreline/` 고정, `?debugFloors`를 커스텀에서 켜면 쇼어라인 층 그림이 보임**: 계획 Global Constraints가 리조트 층·벽 코드를 쇼어라인에만 붙여 두라고 했고, `hasFloors` 검사와 개발용 URL 플래그 뒤에 있어 사용자에게 닿지 않는다.
- **`buildMapData`·`curatedTableMismatches`가 map을 안 주면 쇼어라인으로 동작한다**: 기존 시험 호환을 위한 기본값. 지금 호출하는 곳은 모두 맵을 넘긴다.
- **옛 코드가 열린 다른 탭이 남아 있을 때 옛 키에 다시 쓰는 경우**: 옮기기는 쇼어라인 키가 있으면 옛 키를 지우기만 하므로 그 탭의 마지막 변경이 사라질 수 있다. 개발 서버 포트(5173·5174)가 달라 저장소가 나뉘고, 병합 직후 한 번만 생길 일이라 판단하지 않았다.
- **워커 번들에 `route-maps.ts`(→ registry 데이터 전체)가 들어감**: 크기 영향은 재지 않았다.

## 판정

**병합 가능: 수정 후 (With fixes)**

이유: 맵 일반화, 맵별 저장, 탈출구 조건 처리는 계획대로 맞게 동작하고 쇼어라인 생성물도 해시로 그대로임이 확인됐다. 다만 I-1(진행 기록이 맵별로 나뉨, 계획서 문제라 사용자 확인 필요)과 I-2(쇼어라인 보호 시험이 실제로 아무것도 막지 않음)는 병합 전에 정하거나 고치는 것이 좋다. Minor 네 개는 작고 국소적이다.
