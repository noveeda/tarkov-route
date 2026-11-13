# 등대 맵 루트 결과

- 확인일: 2026-11-14
- 대상: 등대(lighthouse), 브랜치 `noveeda/lighthouse-map`
- 계획: `docs/superpowers/plans/2026-11-13-map-batch.md`(맵 id `lighthouse`, 포트 5177)
- 상태: 구현·사용자 판정 반영·자동 검사·브라우저 확인·검토 반영 완료, **사용자 검증 대기**. main에는 병합하지 않았다.

## 만든 것

- **맵 설정**: `src/maps/lighthouse.ts`, `src/maps/route-maps.ts`에 한 줄. 지상 한 층으로 계산한다(tarkov.dev 등대 지도에 층 레이어가 없다).
- **비용 격자**: 1060×1723칸(1m). 숲 레이어가 없어 바탕 땅을 숲 15, 길·콘크리트·부두 10, 건물 20, 바다·호수·바위산·지뢰밭·담장·경계 0. 가장 큰 연결 덩어리가 통과 칸의 96% 이상이다.
- **Lightkeeper Island 길(사용자 판정)**: SVG에는 섬 앞 지뢰밭 사이 길이 없어서, 남쪽 해안 도로 끝에서 섬 땅까지 지뢰밭을 가로지르는 폭 4m 길을 평면 좌표로 그려 비용 10으로 칠했다(`LIGHTKEEPER_PATH`). 나머지 지뢰밭은 모두 막힘이다. 캡처 `lighthouse-island-path.png`.
- **섬 미션 소지품(사용자 판정)**: 섬 미션 2개(일급 비밀: 레이더기지 사령관실 찾기, 군용 HDD 입수)에 "Digital secure DSP radio transmitter"를 소지품으로 붙였다. 섬 미션이 루트에 들면 준비물 맨 위 "소지품"에 그 아이템이 나오고, 미션 카드(지도 마커 호버, 레이드 전에도 보임)와 다음 미션 띠에 "Digital secure DSP radio transmitter 소지 필요"가 주황 줄로 나온다.
- **퀘스트·지점**: 퀘스트 67, 목표 146(루트 56, 레이드 밖 29, 지나가며 61), 지점 230(스폰 무리 13, 목표 210, 탈출구 7), 맵 이동 4.
- **스폰 묶음**: PMC 스폰 65개를 15m로 묶어 13무리(각 5개). 10~25m 어느 값이어도 같다.

### 탈출구 (사용자 판정 2026-11-14, 위치 tarkov.dev)

| 탈출구 | 표시 | 조건·안내 |
|---|---|---|
| Southern Road | 조건 없음 | |
| Northern Checkpoint | 조건 없음 | |
| Path to Shoreline | 조건 없음 | |
| Armored Train | 조건 없음 | 안내: 레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승 |
| Mountain Pass | 조건부 | Red Rebel 얼음도끼(RR)와 Paracord 필요 · 방탄조끼 미착용 |
| Passage by the Lake | 조건부 | Minefield map (Lighthouse) 1장 필요 (tarkov.dev) |
| Side Tunnel (Co-Op) | 조건부 | 협동 탈출 (스캐브 + PMC) |

맵 이동: 해안선·리저브·우드 조건 없음, 쇄빙선 "Sudak-Tudak" 공구 세트 1개(tarkov.dev).

Armored Train 안내 문구는 다음 미션 칸의 탈출 줄("탈출 안내: …")과 지도 툴팁에 나온다. 조건 없는 탈출구라 루트 끝으로 고를 수 있다.

### 공용 코드 수정 (병합 때 다른 맵 워크트리와 맞출 것)

모두 선택 필드라 다른 맵 설정·생성물은 그대로다(쇼어라인·커스텀 기준 시험 통과).

| 파일 | 내용 |
|---|---|
| `src/maps/route-maps.ts` | `LayerRule.paths`(평면 좌표 선 칠하기), `RouteMap.exitNotes`(조건 없는 탈출구 안내), `RouteMap.objectiveCarry`(목표 → 소지품 아이템 id) |
| `scripts/build-cost-grid.ts` | `paths`를 strokeWidth 굵기 선으로 칠함 |
| `src/data/types.ts` | `Objective.carryItems`, `Poi.note` |
| `scripts/build-quest-data.ts` | 위 표를 데이터에 넣고, 표의 탈출구·목표·아이템 id가 원본에 있는지 확인 |
| `src/engine/questRoute.ts` | `Kit.carry`(아이템별 한 행, 개수는 최댓값) |
| `src/app/view.ts`, `guideCard.ts`, `GuideCard.tsx`, `RaidPanel.tsx`, `MapView.tsx`, `app.css` | 준비물 "소지품" 섹션, 미션 카드·다음 미션 띠 소지품 줄(`carryText`), 탈출 안내(`exitNoteText`), 툴팁 |

## 검증

### 자동 검사

`npx tsc -b && npx vitest run && npm run lint && npm run build`: 테스트 533개(37파일) 통과(검토 반영 뒤), lint 경고 0, 빌드 성공.

등대 시험(`tests/maps/lighthouse.test.ts`): 설정 해시 기준, 탈출구 조건·안내, 맵 이동 조건, 섬 미션 2개에만 DSP 소지품, 루트 미션 전부가 큰 덩어리에 닿음(섬 포함), 지뢰밭 칸은 섬 길(x 190~330, y 1495~1535 안, 1000칸 미만)만 열림, 큰 덩어리 90% 이상, 스폰·탈출구 전부 닿음.

### 실제 데이터 루트 검사

| 항목 | 결과 |
|---|---|
| 퀘스트 67개 하나씩 × 스폰 무리 13 + 목표 26·25·5개 묶음 × 13 | 910회 |
| 경로 점 699,789개 | 막힌 칸 0 |
| 탈출구 없는 루트 / 못 가는 목표 | 0 / 0 |
| 섬 미션이 든 루트 / 섬 미션 없는 루트가 섬 길을 지난 경우 | 26 / 0 |
| 최대 계산 시간 | 퀘스트 하나 81ms(일급 비밀), 목표 26개 묶음 72ms. 기준 1500ms |
| 루트 끝 탈출구 | Armored Train 346, Path to Shoreline 280, Southern Road 226, Northern Checkpoint 58 |
| 거리 행렬 보정 | 옮긴 지점 43, 10m 넘게 12, 보정 불가 5(인구과잉 바다 위 진입점 3 — 같은 영역 다른 진입점 13개로 됨, Mountain Pass·Passage by the Lake — 조건부라 루트 끝으로 안 고름) |

검사 스크립트: `.superpowers/sdd/2026-11-13-lighthouse-map/route-check.ts`(작업 공간, 저장소에 넣지 않음).

### 브라우저 확인 (Orca 내장 브라우저, `http://localhost:5177/`)

| 화면 | 내용 | 캡처 |
|---|---|---|
| 가로 1400×788 | 퀘스트 6개(방송 - 파트 1, 은둔자, 통신 두절, 개정 작업 - 등대, 사라진 화물, 일급 비밀), 남쪽 스폰 → 정류장 13, 총 3782m, 계산 63ms. 01 섬 HDD(섬 길로 감), 카드에 "Digital secure DSP radio transmitter 소지 필요", 준비물 맨 위 소지품, 탈출 Path to Shoreline | `lighthouse-island-route-landscape.png` |
| 가로 1400×788, 레이드 전 | 일급 비밀 고름, 섬 마커에 마우스 → 미션 카드에 주황 "Digital secure DSP radio transmitter 소지 필요", 준비물 소지품·열쇠(Radar station commandant room key) | `lighthouse-island-card-landscape.png` |
| 세로 1080×1920 | 생존가의 길 - 지브치크, 북쪽 스폰 → 탈출 Armored Train, "탈출 안내: 레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승" | `lighthouse-train-route-portrait.png` |
| 작업 1 | 퀘스트 5개 루트 가로·세로 | `lighthouse-route-landscape.png`, `lighthouse-route-portrait.png` |
| 격자 | 비용 격자 겹침, 시험 경로, 섬 길 | `lighthouse-grid-overlay.png`, `lighthouse-grid-paths.png`, `lighthouse-island-path.png` |

캡처는 `data/raw/captures/`(저장소에 넣지 않음).

## 사용자 판정 (2026-11-14)

- Lightkeeper 섬은 DSP 송신기 소지 시에만 감 → 섬 길을 열고 소지품 표시.
- 바위산은 막힘. Southern Road·Northern Checkpoint·Path to Shoreline 조건 없음.
- Armored Train은 조건 없는 탈출구 + 안내 문구. Mountain Pass 조건 확정.
- 맵 이동 해안선·리저브·우드 조건 없음, 쇄빙선 tarkov.dev 조건.
- 칠하기와 스폰 묶음은 승인.

## 계획과 다르게 정한 것

| 작업 | 결정 | 틀렸을 때 드는 비용 |
|---|---|---|
| 1 | 숲 레이어가 없어 바탕 땅을 숲 15로 칠함(우드와 같은 판정, 승인됨) | 루트가 길을 덜 따름 |
| 1 | 시험 "루트 미션 지점 전부 닿음"을 "미션마다 후보 하나 이상 닿음"으로(인구과잉 진입점 3개가 바다 위) | 바다 진입점이 화면에 남음 |
| 2 | 섬 길은 SVG에 없어 직선 2마디(폭 4m)로 그림. 게임 속 안전 통로의 굽이는 모름 | 섬 구간 경로 모양이 실제 길과 조금 다름(수 m) |
| 2 | 소지품은 준비물 맨 위 "소지품" 섹션과 카드 주황 줄. 아이템 이름은 tarkov.dev 한국어 표(영어 이름 그대로) | 문구·위치만 |
| 2 | 조건 없는 탈출구 안내는 `Poi.note`. Armored Train이 루트 끝으로 자주 고름(910회 중 346) | 열차를 못 탈 때 다른 탈출구로 가야 함 |

## 검토

검토 워커(Orca, Claude `claude-opus-5-5`, 보고만 함)가 `7b2833a..1205eeb`(커밋 3개)를 계획서 Review Focus와 사용자 판정 기준으로 검토했다. tsc·vitest 532/532·lint 통과. 섬 길이 새로 연 칸 462개가 모두 지뢰밭 칸이고, 섬 안 지점은 일급 비밀 목표 2개뿐임을 따로 확인했다. 공용 코드 회귀는 없었다. Critical 0건, Important 1건, Minor 5건.

### 고친 것

| 지적 | 고친 내용 | 확인 |
|---|---|---|
| Important 1: 이 앱에서 "미션 카드"는 지도 마커 호버 카드인데, 소지품 줄이 다음 미션 띠에만 있었다. 섬 미션이 다음 차례가 되기 전(레이드 전 준비 때)에는 카드에서 볼 수 없었다 | 미션 카드(`cardContent`·`GuideCard`)에 소지품 줄 추가 | 새 시험이 고치기 전 실패, 고친 뒤 통과. 전체 533/533. 브라우저에서 레이드 전 섬 마커 카드에 표시됨 |

### 미룬 것 (Minor)

1. 루트 목록의 정류장 행에 소지품 표시가 없다(준비물·미션 카드·다음 미션 띠에는 있다).
2. 루트 목록의 EX 행에 탈출 안내가 없다(조건부 탈출 조건도 원래 이 행에 없다).
3. "섬 미션 없는 루트는 섬 길을 지나지 않음"을 지키는 자동 시험이 없다(루트 검사 910회 0건뿐).
4. 지뢰밭 시험은 열린 칸의 범위와 수만 본다(물·담장 칸을 여는지는 보지 않음. 지금은 모두 지뢰밭 칸).
5. 소지품 표가 목표 id 두 개로 고정돼 있다. 데이터 갱신으로 섬에 새 목표가 생기면 시험이 잡지 못한다.

### 검토가 판단하지 않은 것

- 섬 길 좌표가 게임 속 안전 통로와 맞는지: 위치는 대략이다.
- Armored Train을 루트 끝 후보로 두는 것: 사용자 판정대로다.
- 세로 다음 미션 띠의 소지품 줄 모양: 같은 줄 구조라 코드상 그려진다. 세로 캡처는 없다.
