# 리저브 맵 루트 결과

- 확인일: 2026-11-14
- 대상: 리저브, 브랜치 `noveeda/reserve-map`
- 계획: `docs/superpowers/plans/2026-11-13-map-batch.md`
- 상태: 구현·자동 검사·브라우저 확인·검토 반영 완료, **사용자 검증 대기**. main에는 병합하지 않았다.

## 만든 것

- **맵 설정** `src/maps/reserve.ts`, `src/maps/route-maps.ts`에 한 줄. 지상 한 층으로 계산하고(`hasFloors: false`), 2~5층·지하 벙커 미션은 "건물 층은 대략"을 붙인다. 5층(White Pawn 꼭대기)은 공용 층 타입에 없어 "4층"으로 보인다.
- **지도 범위**: 리저브는 그림 범위(svgBounds 592×546)가 좌표 범위(592×537)와 달라 svgBounds를 넘기고 평면을 그 크기로 둔다.
- **비용 격자** 592×546칸(1m): 비용 0 164,870 · 10 136,558 · 15 2,075 · 20 19,729칸. 칠하기(뒤가 앞을 덮음): Terrains 10 → Trees 15 → Rocks 0(남쪽 산) → 흙길·도로·철길·콘크리트 10 → 벙커 입구·건물 20 → Misc 0(차량·컨테이너) → 담장 0(선 1.5). 지하 Bunkers는 칠하지 않는다. 물 레이어 없음. 지뢰밭(hazard)은 북쪽 Terrains 경계 바로 밖이라 막힘이다. 큰 연결 지역 밖은 지도 경계 밖 도로·철길 조각뿐이다.
- **퀘스트·지점**: 퀘스트 64, 목표 139(루트 58, 지나가며 59, 레이드 밖 22), 지점 198(스폰 무리 16, 목표 175, 탈출구 7), 맵 이동 3(Customs, Lighthouse, Woods — 모두 레이드 시작 1분 후).
- **스폰 묶음**: PMC 스폰 79개를 15m로 묶어 16무리(5개 15, 4개 1, 지름 최대 18.4m). 12~25m 모두 같은 결과.
- **조건부 탈출구만 있는 맵의 루트 끝**(사용자 판정 2026-11-14): 리저브는 PMC 탈출구 7개가 모두 조건부라 가장 가까운 탈출구로 안내하지 않는다. 고른 퀘스트가 탈출구를 지정하지 않으면 루트 끝(정류장을 다 마친 뒤의 다음 미션 띠·오른쪽 패널, 루트 목록 EX 행)에 "조건부 탈출구만 있음"과 탈출구별 조건 한 줄 목록을 보인다. 정류장이 남은 동안 띠·패널의 "탈출" 자리는 "탈출: 조건부 탈출구만 있음" 한 줄만 둔다(세로 띠가 지도를 가리지 않게, 검토 반영). 탈출구를 지정하는 리저브 퀘스트는 되갚아주기(Cliff Descent)와 시시포스(Armored Train) 2개다. 퀘스트가 탈출구를 지정하면 지금처럼 그 탈출구와 조건을 보인다. 조건 없는 탈출구가 있는 맵은 그대로다. 공용 코드 수정: `src/app/view.ts`(`conditionalOnlyExits`), `src/app/RouteList.tsx`, `src/app/RaidPanel.tsx`, `src/app/app.css`.

### 탈출구 (출처 EFT Library 2026-11-13, 위치 tarkov.dev) — 모두 조건부

| 탈출구 | 원본 키 | 조건 |
|---|---|---|
| Armored Train | EXFIL_Train | 레이드 남은 시간 16~12분 사이에 도착해 7분 정차 |
| Bunker Hermetic Door | EXFIL_Bunker | 알람실 레버, 4분간 열림 |
| Exit to Woods | reserve_secret_minefield | Minefield map (Reserve) |
| Scav Lands (Co-Op) | EXFIL_ScavCooperation | 스캐브 + PMC 협동 |
| Sewer Manhole | EXFIL_vent | 가방 미착용 |
| Cliff Descent | Alpinist | Red Rebel ice pick · Paracord · 방탄조끼 미착용 |
| D-2 | EXFIL_Bunker_D2 | 지휘부 레버 전원 + 미닫이문 옆 버튼 |

## 검증

### 자동 검사

`npx tsc -b && npx vitest run && npm run lint && npm run build`: 테스트 532개(37파일) 통과, lint 경고 0, 빌드 성공(검토 반영 뒤).

- `tests/maps/reserve.test.ts`: 큰 연결 지역 비율, 큰 연결 지역이 모두 Terrains 안(경계 밖 도로·철길과 안 이어짐 — 담장 규칙을 빼면 바깥 2,653칸이 붙어 실패하는 것 확인), 스폰·루트 지점 연결, 지뢰밭 막힘, 탈출구 조건 표 키, 설정 해시 기준.
- `tests/app/view.test.ts` `conditionalOnlyExits`: 모두 조건부일 때 목록, 조건 없는 탈출구가 있거나 탈출구를 고른 경우 빈 목록, 이유 없는 조건부는 "조건 확인 필요".

### 실제 데이터 루트 검사

| 항목 | 결과 |
|---|---|
| 퀘스트 64개 하나씩 × 스폰 무리 16 + 루트 목표 25개 묶음 3개(25·25·8) × 16 | 1,072회 |
| 경로 점 143,437개 | 막힌 칸(비용 0) 0개 |
| 못 가는 목표 | 0 |
| 탈출구를 고른 루트 | 64회(되갚아주기·시시포스가 들어간 루트) — 나머지 1,008회는 조건부 탈출구 목록 |
| 최대 계산 시간 | 목표 25개 16.9ms, 퀘스트 하나 7.2ms. 기준 1500ms |
| 거리 행렬 보정 | 옮긴 지점 14(10m 넘게 4: 해충 구제 11.0m, 되갚아주기 10.8/15.7/15.8m), 보정 불가 0 |

검사 스크립트: `.superpowers/sdd/2026-11-13-reserve-map/route-check.ts`(작업 공간, 저장소에 넣지 않음).

### 화면 (dev: http://localhost:5176)

캡처 `data/raw/captures/reserve-map/`: `reserve-grid-overlay.png`, `reserve-grid-paths.png`, `reserve-final-landscape.png`(1400×788), `reserve-final-portrait.png`(1080×1920, 정류장 중), `reserve-final-portrait-end.png`(1080×1920, 정류장을 모두 마친 루트 끝). 퀘스트 5개(리저브, 개정 작업 - 리저브, 벙커, 군사기밀, Demonstration Model), Barracks 스폰 → 정류장 17 · 총 1,097m. 루트 목록 EX 행과 루트 끝의 띠·패널에 조건부 탈출구 7개 목록이 보인다.

## 검토

별도 Claude 검토 워커(Opus 5.5, 보고만 함): Critical 0, Important 1, Minor 8. 검토자가 직접 돌린 실데이터 검사에서 경로 점 124,754개 중 지뢰밭 안·Terrains 밖 0, 탈출구 키 7개 일치, 커스텀·쇼어라인은 표시가 그대로임을 확인했다.

- 고침: 경계 밖 도로·철길이 큰 연결 지역에 붙지 않는다는 시험이 없었다(Important) → 시험 추가.
- 고침: 세로 띠에 7줄 목록이 레이드 내내 보여 지도를 약 260px 가렸다(Minor로 왔으나 Important로 올림) → 정류장이 남은 동안은 한 줄.
- 미룸(사용자가 정함): 루트가 있으면 지도에 탈출구 마커가 없다("모든 탈출구"로 보임) · 퀘스트가 지정한 탈출구에 닿지 못하면 "탈출구 없음" 대신 조건부 목록이 나온다(지금 데이터에선 안 생김) · `reserve.ts` 헬기 주석 이유 문구 · `conditionalOnlyExits` 실데이터 시험 · 루트 목록 마크업(span 안 ul, key가 이름) · 5층을 4층으로 표시.

## 남은 일·주의

- 지뢰밭 남쪽 변이 지도 경계와 거의 겹쳐 경계에서 1m 안 칸 한 줄은 통과로 남는다(1m 넘게 안쪽 칸 0). Exit to Woods가 그 경계 위에 있다.
- 헬기 잔해(Chopper path)는 칠하지 않아 막지 않는다(그룹이 아닌 path라 칠하기 규칙으로 못 고름, 회전날개까지 막으면 오히려 넓게 막힘).
- 뒷문 퀘스트의 "비밀 탈출구로 탈출하기"는 원본에 탈출구 이름이 없어 Exit to Woods로 끝나지 않고 조건부 목록을 보인다(목록에 Exit to Woods와 조건이 있다).
- 공용 화면 코드 수정은 다른 맵 워크트리와 병합 때 맞춰야 한다.
