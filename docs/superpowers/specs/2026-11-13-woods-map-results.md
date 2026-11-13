# 우드 맵 루트(6단계 두 번째 맵) 결과

- 확인일: 2026-11-14
- 대상: 우드(쇼어라인·커스텀은 그대로), 브랜치 `noveeda/woods-map`
- 계획: `docs/superpowers/plans/2026-11-13-woods-map.md`
- 상태: 구현·자동 검사·브라우저 확인·검토 반영 완료, **사용자 검증 대기**. main에는 병합하지 않았다.

## 만든 것

- **우드 설정(`src/maps/woods.ts`)**: 커스텀에서 만든 맵별 설정(`RouteMap`)에 우드를 더했다. tarkov.dev에 층 레이어가 없어서 지상 한 층이다. 지도 그림(viewBox 1472.79×1420.60)은 평면(1407×1356 m)에 늘여 놓고, 비용 격자도 같은 비율로 늘여 칠한다.
- **비용 격자**: 1407×1356칸(1 m). Woods.svg에는 숲 레이어가 없고 바탕(`Base_Terrain`)이 맵 경계 안 전체 도형 하나라서, 바탕 = 숲(15), 공터(`Dirt`)·길·철길·부두 = 10, 건물 20, 물·바위·비행기 잔해·지뢰밭·담장·경계 = 0으로 칠했다(사용자 승인). 길·철길이 바탕 밖까지 그려져 있어서 바탕 밖 칸은 모두 막는다(`LayerRule.outside`, 새 규칙). 비용 0 917,480 · 10 51,947 · 15 931,007 · 20 7,458칸.
- **지뢰밭**: `Minefield` 4곳(서쪽 가장자리 띠, 북쪽 Friendship Bridge 옆, USEC Camp 옆, 동쪽 Train Depot 둘레)을 모두 막는다.
- **Train Depot(사용자 판정 2026-11-14)**: 동쪽 역은 걸어서 못 들어가고 BTR로만 간다. SVG 지뢰밭은 철길을 따라 통로를 비워 두므로, 역과 지뢰밭 바깥 띠를 사각형(평면 x 1195–1407, y 930–1140)으로 막는다(`RouteMap.noWalkAreas`, 새 선택 항목). 후보 지점이 모두 그 안인 미션에는 "Train Depot: 걸어서 못 감(BTR로만 접근)"이 붙고 루트 후보에서 빠진다.
  - 빠진 미션: 퀘스트 2개 · 미션 4개 · 지점 5개 — Shipping Delay - Part 2(사무실·창고·차고), A Helping Hand(Prapor 꾸러미, 후보 2곳).
  - 표시: 퀘스트 목록(퀘스트 줄과 미션 줄), 스폰 전 지도 마커의 미션 카드("… · 루트에서 뺌"), 루트의 "도달 불가" 목록.
  - 역 안의 Railway Bridge to Tarkov 탈출구(조건부)도 루트 끝으로 고를 수 없게 됐다. 이 탈출구를 지정하는 퀘스트는 없다.
- **퀘스트·지점**: 퀘스트 79, 미션 150(루트 60, 레이드 밖 26, 지나가며 64), 지점 172(스폰 무리 28, 미션 134, 탈출구 10), 맵 이동 4(팩토리·리저브·등대·커스텀).
- **스폰 묶음**: PMC 스폰 140개를 15 m로 묶어 28무리(각 5개, 지름 최대 16 m). 20·25 m도 같고 10 m면 1·4개짜리가 생긴다.
- **지명**: registry 우드 라벨 16개를 영어 그대로 둔다(커스텀 판정 따름).
- **커스텀 보호 시험**(`tests/maps/customs-baseline.test.ts`): 커스텀 설정 해시와, 원본 데이터가 있으면 `cost-grid.bin`·`quests.json` 해시를 main(55e54ee) 생성물 기준으로 고정한다.

### 탈출구 (출처 EFT Library 2026-11-13, 위치 tarkov.dev)

| 탈출구 | 표시 | 조건 |
|---|---|---|
| Outskirts | 조건 없음 | |
| UN Roadblock | 조건 없음 | |
| Northern UN Roadblock | 조건 없음 | |
| ZB-016 | 조건부 | 확률 개방 (초록 신호탄 = 열림) |
| ZB-014 | 조건부 | 확률 개방 (초록 신호탄 = 열림) · ZB-014 열쇠 필요 |
| RUAF Gate | 조건부 | 확률 개방 (초록 신호탄 = 열림) |
| Power Line Passage (Flare) | 조건부 | 신호탄 구역에서 초록 신호탄 · 그룹은 한 명만 |
| Friendship Bridge (Co-Op) | 조건부 | 협동 탈출 (스캐브 + PMC) |
| Railway Bridge to Tarkov | 조건부 | Minefield map (Woods) 필요 · 걸어서는 지뢰밭에 막혀 BTR로 Train Depot에 가야 함 |
| Bridge V-Ex | 조건부 | 1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용 |

원본 탈출구에 스위치가 없어 `exitIgnoredSwitches`는 비어 있다. EFT Library에 스폰 쪽 제한 표시가 없어 모든 스폰에서 모든 탈출구를 쓴다. 맵 이동 4개는 모두 "레이드 시작 1분 후"이고, 커스텀 이동만 "RUAF Gate 탈출구 근처"를 덧붙였다(가까운 탈출구가 있는 것은 그것뿐).

## 검증

### 자동 검사

`npx tsc -b && npx vitest run && npm run lint && npm run build`(검토 반영 뒤): 테스트 539개(38파일) 통과, lint 경고 0, 빌드 성공.

- 우드(`tests/maps/woods.test.ts`, 실데이터): 가장 큰 연결 지역 ≥ 95%, PMC 스폰 140개 모두 30 m 안에서 큰 지역에 닿음, 지뢰밭 칸 모두 0, 바탕 밖 칸 모두 0, Train Depot 사각형 칸 모두 0이고 역 안 미션 지점은 큰 지역에 닿지 않음, 막기 전 격자에서 사각형 위·아래로 이어진 통과 칸이 없고 왼쪽 변은 알려진 세 곳(띠 두 갈래, 철길 통로)뿐(원본이 바뀌어 역이 사각형 밖으로 열리면 실패), 탈출구 표 키 = 원본 PMC 탈출구 10개, noWalk 표시는 Train Depot 미션 4개에만.
- 걸어서 못 가는 곳 규칙(`tests/scripts/build-quest-data.test.ts`, 원본 없이 fixture): 후보가 모두 안이면 사유 + 후보 남김, 일부만 안이면 안쪽 후보를 뺌(사유 없음), 밖·경계 위는 그대로.
- 엔진·화면: `questRoute`는 noWalk 미션을 도달 불가로 둔다, 미션 카드 내용에 noWalk 사유가 실린다, `blockNoWalkAreas`는 사각형 안 칸만 막는다.

### 실제 데이터 검사 (`npm run build:data` 뒤)

| 항목 | 결과 |
|---|---|
| `npm run build:data`(세 맵) | 통과 |
| 쇼어라인·커스텀 생성물 | `cost-grid.bin`·`map.svg`·`distance-matrix.bin`이 main 체크아웃과 바이트 같음, 기준 시험 통과 |
| 우드 퀘스트 79개 하나씩 + 루트 미션 27·27·6개 묶음 × 스폰 무리 28 | 2,296회 |
| 경로 점 1,825,835개 | 막힌 칸(비용 0) 점 0개 |
| 탈출구 없는 루트 / 못 가는 미션 | 0 / Train Depot 미션 4개뿐 |
| 최대 계산 시간 | 퀘스트 하나 133.6 ms, 미션 27개 묶음 137.4 ms(검토 반영 뒤 다시 돌려 129.7 ms · 98.9 ms). 기준 1500 ms |
| 거리 행렬 보정 | 옮긴 지점 26, 10 m 넘게 옮긴 지점 3, 보정 불가 11: Train Depot 5 + Railway Bridge to Tarkov(역 안), Hiking 영역 진입점 3(북쪽 지도 밖, 같은 영역 다른 진입점은 됨), Power Line Passage(서쪽 지뢰밭 띠 안), RUAF Gate(원본 위치가 지도 밖) |

검사 스크립트: `.superpowers/sdd/2026-11-13-woods-map/route-check.ts`(작업 공간, 저장소에 넣지 않음).

### 브라우저 확인 (Orca 내장 브라우저, `http://localhost:5174/`)

퀘스트 5개(Shipping Delay - Part 2, 아이스크림 콘, 떡밥 뿌리기, 생존가의 길 - 비축, Airmail)를 고르고 Bus Stop 옆 스폰을 눌렀다. 정류장 7개, 총 2033 m, 탈출 Outskirts, 계산 62 ms. 작업 1(판정 전)에는 정류장 10개·2693 m였고 1~3번이 Train Depot이었다.

| 항목 | 가로 1400×788 | 세로 1080×1920 |
|---|---|---|
| 루트(정류장, 경로선, 다음 미션, 준비물, 탈출구) | `woods-route-landscape` | `woods-route-portrait` |
| 모든 탈출구(조건부 포함) | `woods-exits-landscape` | |
| 퀘스트 목록 + 역 미션 카드("Train Depot: 걸어서 못 감(BTR로만 접근) · 루트에서 뺌") | `woods-depot-card-landscape` | |
| 루트 "도달 불가"에 역 미션 3개와 사유 | `woods-depot-unreachable-landscape` | |
| 비용 격자 겹침(역과 둘레 막힘) | `woods-grid-overlay` | |

캡처는 `data/raw/captures/`(저장소에 넣지 않음). `woods-grid-paths.png`(시험 경로 12개)는 작업 1 그대로다(역을 지나는 경로가 없었다).

## 사용자 판정

- 2026-11-14: Train Depot은 걸어서 못 들어간다(BTR로만). 철길 통로를 막고, 역 안 미션은 루트 후보에서 빼며 미션 카드·퀘스트 목록에 표시한다. 숲 판정, 지뢰밭, 탈출구 조건, 스폰은 작업 1대로 승인.

## 검토

Orca 검토 워커(claude-opus-5-5, 보고만 함)가 main...HEAD 전체를 실데이터로 확인했다. Critical·Important 없음, Minor 5. 효과로 다시 등급을 매겨 둘을 고쳤다.

- 고침: Train Depot 격자 시험이 같은 사각형으로 막은 결과만 보고 있어 늘 참이었다. 빌드와 시험이 같은 함수(`buildMapCostGrid`: 칠하기 + 막기)를 부르게 하고, 막기 전 격자로 사각형 둘레가 닫혀 있는지 확인하는 시험을 더했다(사각형을 줄이면 실패하는 것을 확인).
- 고침: 후보 일부만 사각형 안인 미션은 안쪽 후보가 보정(최대 30 m)으로 역 밖 칸에 붙어 루트에 들어갈 수 있었다(지금 데이터에는 없음). 안쪽 후보를 뺀다. 원본 없이 도는 fixture 시험을 더했다.
- 미룸(Minor): 퀘스트 목록에서 역 미션이 "루트" 묶음 제목 아래 나오고, 그 미션을 완료 표시해도 퀘스트 줄의 "걸어서 못 감"이 남는다. `cost-grid.json` 메타에 막은 사각형이 기록되지 않는다.
- 판단: 역 미션을 준비물·"레이드 안 완료" 수에서는 그대로 센다(BTR로는 할 수 있는 레이드 안 미션). 지금 역 미션 4개는 준비물이 없다.

## 남은 것

- 사용자 검증(dev: http://localhost:5174).
