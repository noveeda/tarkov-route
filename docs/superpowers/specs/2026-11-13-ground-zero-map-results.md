# 그라운드 제로 맵 루트(6단계 병렬) 결과

- 확인일: 2026-11-14
- 대상: 그라운드 제로(맵 id `ground-zero`), 브랜치 `noveeda/ground-zero-map`, dev `http://localhost:5180`
- 계획: `docs/superpowers/plans/2026-11-13-map-batch.md`
- 상태: 구현·자동 검사·브라우저 확인·검토 반영 완료, **사용자 검증 대기**. main에는 병합하지 않았다.

## 만든 것

- **맵 설정**: `src/maps/ground-zero.ts`, `src/maps/route-maps.ts`에 항목 한 줄. 건물 층 격자는 만들지 않았다(`hasFloors: false`). 지상이 아닌 미션에는 "2층 · 건물 층은 대략"처럼 붙는다.
- **비용 격자**: 348×488칸(1 m). 비용 0 88,877 · 10 58,671 · 15 9,460 · 20 12,816칸.
  - 칠하기: 바탕 Ground(시멘트)·Tarmac(도로) 10, Green(화단·잔디·공원) 15, Fountain(분수) 0, Buildings(들어갈 수 없는 건물 덩어리) 0, Floor-1(1층 실내) 20(선 1.5로 벽 1 m를 넘어 드나듦), 담장·지도 경계 0. 지붕·차양과 저격 위험 구역은 칠하지 않는다. 숲·지뢰밭 레이어는 없다.
  - 연결 지역: 지도 경계 안 통과 칸 69,373칸이 모두 한 덩어리(100%). 경계 밖 도로 조각까지 넣으면 85.7%인데, 경계 밖에는 스폰·미션·탈출구가 없다.
- **퀘스트·지점**: 퀘스트 30, 목표 49(루트 20, 레이드 밖 6, 지나가며 23), 지점 81(스폰 무리 20, 목표 55, 탈출구 6), 맵 이동 1(타르코프 시내, 레이드 시작 1분 후). 거리 행렬 보정: 옮긴 지점 11, 10 m 넘게 옮긴 지점 0, 보정 불가 0.
  - 21레벨 이상 판(`ground-zero-21`)에만 있는 퀘스트 4개(Broadcast - Part 5, Hell on Earth - Part 2, The Punisher - Part 6, Night Sweep)는 루트에 없다(엔진이 맵 id 하나만 받음).
- **스폰**: PMC 스폰 100개를 10 m로 묶어 20무리(각 5개, 지름 최대 12 m). 15 m면 두 무리가 합쳐진다.
  - 층: 지상 13, 지하 5, 2층 2. **지하 스폰은 스폰 툴팁에서 이름 밑에 작은 글자로 "지하"를 붙인다**(사용자 판정). 고르기 전 스폰 마커와 고른 뒤 S 마커 모두.
- **지명**: tarkov.dev 영어 그대로 13개(TerraGroup, Skyside, Fusion, Empire, Capital Insight, Nakatani, Elemental Global, Oasis, ASAP Winery, Tarbank, GAGRIN Hotel, M Showroom, Science Office).

### 탈출구 (출처 EFT Library 2026-11-13, 위치 tarkov.dev)

| 탈출구 | 표시 | 조건 |
|---|---|---|
| Emercom Checkpoint | 조건 없음 | |
| Nakatani Basement Stairs | 조건 없음 | Nakatani 건물 지하(루트는 1층 복도 위치로 계산) |
| Scav Checkpoint (Co-op) | 조건부 | 협동 탈출(스캐브 + PMC) |
| Mira Ave (Flare) | 조건부 | 초록 신호탄(RSP-30 또는 26x75mm) · 그룹은 한 명만 |
| Police Cordon V-Ex | 조건부 | 1인당 20,000루블(최대 4명, 스캐브 카르마에 따라 변동) · 1회용 |
| Tartowers Sales Office | 조건부 | Adaptation 암호 쪽지 필요 |
| Pinewood Basement (Co-Op) | 뺌 | **없는 탈출구(사용자 확인)** |
| UN Roadblock | 뺌 | **없는 탈출구(사용자 확인)** |

루트는 조건 없는 탈출구 중 전체 거리가 가장 짧아지는 곳으로 끝난다. 스폰별 탈출구 제한은 EFT Library에 표시가 없어 두지 않았다.

## 검증

### 자동 검사

`npx tsc -b && npx vitest run && npm run lint && npm run build`: 테스트 528개(37파일) 통과(검토 반영 뒤), lint 경고 0, 빌드 성공.

- 그라운드 제로 시험(`tests/maps/ground-zero.test.ts`): 경계 안 연결 지역 100%, 가장 큰 연결 지역이 지도 경계 밖 칸을 갖지 않음(검토 반영, 경계·담장 선을 빼면 10,915칸이 새어 실패하는 것을 확인), 스폰·루트 미션 지점이 30 m 안에서 큰 덩어리에 닿음, 탈출구 조건 표 키 = 데이터 PMC 탈출구 키, 뺀 탈출구 2개가 지점에 없음, 설정 해시 기준.
- 다른 맵 기준 시험(쇼어라인·커스텀) 통과.
- 지하 스폰 표기(`tests/app/view.test.ts` `spawnFloorNote`): 지하만 "지하", 지상·2층은 표기 없음.

### 실제 데이터 루트 검사

| 항목 | 결과 |
|---|---|
| 퀘스트 30개 하나씩 × 스폰 무리 20 | 600회 |
| 루트 목표 전체(20개) 한 묶음 × 스폰 20 | 20회(루트 목표가 모두 20개라 25개 묶음은 만들 수 없음) |
| 위 620회 루트의 경로 점 156,353개 | 막힌 칸(비용 0) 0개 |
| 탈출구 없는 루트 / 못 가는 목표 | 0 / 0 |
| 최대 계산 시간 | 퀘스트 하나 5.7 ms, 목표 20개 묶음 11.9 ms(기준 1500 ms) |

검사 스크립트: `.superpowers/sdd/2026-11-13-ground-zero-map/route-check.ts`(커스텀 스크립트 복사, 작업 공간, 저장소에 넣지 않음).

### 브라우저 확인 (Orca 내장 브라우저, `http://localhost:5180/`)

퀘스트 5개(First in Line, 사격 연습, Saving the Mole, 이거 혹시 패러디인가?, 미심쩍은 하청업체). Fusion 서쪽 스폰 → 정류장 12 · 총 1094 m · 탈출 Nakatani Basement Stairs. 지하 스폰 10 출발 → 정류장 12 · 1101 m.

| 항목 | 가로 1400×788 | 세로 1080×1920 |
|---|---|---|
| 퀘스트 선택 | `gz-t2-l4-quests` | `gz-t2-p3-quests` |
| 루트(정류장, 경로선, 다음 미션, 탈출구) | `gz-t2-l1-route` | `gz-t2-p1-route` |
| 미션 카드(05 Saving the Mole, 위키 그림, "2층 · 건물 층은 대략") | `gz-t2-l2-mission-card` | |
| 준비물(WI-FI 카메라 ×3, 의약품 ×3, 사격 조건) | `gz-t2-l1-route` 오른쪽 | `gz-t2-p2-prep` |
| 모든 탈출구(6개 + 맵 이동) | `gz-t2-l3-exits` | |
| 지하 스폰 툴팁("스폰 10" 밑 작은 "지하") | `gz-t2-l5-spawn-underground` | |
| 지하 스폰 출발 루트 | `gz-t2-l6-route-underground-spawn` | |

캡처는 `data/raw/captures/`(저장소에 넣지 않음). 작업 1 캡처: `ground-zero-grid-overlay.png`, `ground-zero-grid-paths.png`, `ground-zero-route-landscape.png`, `ground-zero-route-portrait.png`.

## 사용자 판정 (2026-11-14)

- Pinewood Basement와 UN Roadblock은 그라운드 제로 PMC 탈출구가 아니다(애초에 없음) → 뺀다.
- 지하로 잡힌 스폰은 지도에서 스폰 이름 밑에 "지하"를 작게 표기한다.
- 칠하기, 탈출구 조건, 스폰은 그대로 승인.

## 검토 (Orca 검토 워커, Opus 5.5, 보고만)

판정 With fixes — Critical 0, Important 2, Minor 3.

- **I-1 Floor-1 선 1.5가 실내 벽면을 통째로 연다 → 그대로 두고 수치를 남긴다. 사용자 재확인 권장.** 선이 없을 때 떨어진 실내는 Nakatani 1층 251칸뿐이었지만, 선 1.5는 모든 실내의 벽 1 m를 연다(실내와 바깥이 맞닿은 칸 경계 416 → 739). 지점 81개의 모든 쌍 3,240개 중 139쌍(4.3%)이 5% 넘게 짧아지고, 크게 줄어드는 쌍은 스폰 3 → Scav Checkpoint (Co-op) 41%, New Paths 목표 → Tartowers Sales Office 38%, 스폰 11 → Tartowers Sales Office 34%, 스폰 12 → Rough Tarkov 목표 27%. 예: TerraGroup 남쪽 벽, Fusion 동쪽 끝(Tartowers Sales Office 옆). 그 벽에 실제 문이 없으면 루트가 벽을 뚫고 실제보다 짧다. 사용자가 "벽 1 m를 넘어 드나듦"을 승인했으므로 바꾸지 않았다. 바꾸려면 선을 빼고 Nakatani만 따로 이어야 하는데, Floor-1 도형에 id가 없어 공용 칠하기 코드에 작은 사각형 칠하기 같은 기능이 필요하다.
- **I-2 경계 밖 회귀를 시험이 못 잡음 → 고침**(위 시험).
- Minor: New Paths 경고 띠(위 "남은 것"), 지하 스폰 판정은 SVG 지하 레이어와 맞음(위), 같은 워크트리에서 빌드를 동시에 돌리면 `dist` 정리 실패(코드 문제 아님).

## 공용 코드 수정 (병합 때 확인)

- `src/app/view.ts`(`spawnFloorNote`), `src/app/MapView.tsx`(`spawnTip`), `src/app/app.css`(`.tip-sub`): 지하 스폰 툴팁 표기. 지하 스폰이 있는 다른 맵에도 같이 붙는다(지금 생성물 중 지하 스폰은 그라운드 제로뿐).

## 남은 것·확인 필요

- Police Cordon V-Ex 요금: EFT Library는 5,000루블, 계획 Global Constraints대로 20,000루블로 적었다.
- 21+ 판 전용 퀘스트 4개는 루트에 없다.
- 지하 스폰 5무리(스폰 25개, 높이 14.0~14.7)는 모두 SVG 지하 레이어(Underground_Level) 위에 있고 지상 스폰(높이 16.2~23.9)은 그 위에 없다. 작업 1 때 걱정한 "큰길 스폰이 지하로 잘못 잡힘"은 근거가 없었다(검토 확인).
- New Paths를 고르면 "퀘스트가 지정한 탈출구를 지도에서 찾지 못해…" 경고 띠가 뜬다. 탈출 목표가 스오타 맵 이동(`SAN_TRANSIT_1`)이라 탈출구 이름과 맞지 않기 때문이고, 루트 끝은 일반 탈출구가 된다. 공용 엔진 동작(커스텀 Belka and Strelka와 같음).
- 건물 위층·지하 미션은 지상으로 계산한다("건물 층은 대략").
