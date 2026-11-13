import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap } from './registry.ts';
import type { GroundWalls, LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 스트리트 오브 타르코프. 이번에는 지상 한 층으로 계산한다(건물 층은 다음 계획).

const ENTRY = findMap('streets-of-tarkov')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// StreetsOfTarkov.svg의 viewBox(605.32×831.58)는 평면(bounds, 603×827)보다 조금 크다. 커스텀처럼 그림을 평면에 늘여 놓고
// 비용 격자도 같은 비율로 늘여 칠한다(build-cost-grid).
export const STREETS_CONFIG: MapConfig = {
  id: 'streets-of-tarkov',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 StreetsOfTarkov.svg의 Ground_Level과, 지상과 함께 보이는 First_Floor(data-keep-with-group="Ground_Level").
// cement는 경계(border_path) 안 전체를 덮는 바탕이다. 숲·물 레이어는 없다.
// buildings(남색 덩어리)와 Floor-1(회색, 건물 1층 실내)은 모두 건물 20이다. 문이 그려져 있지 않고, Floor-1만 통과로 두면
// 실내 59곳이 섬이 된다(Beluga·Stylobate·Pinewood 지하 탈출구 등 스폰·미션 지점이 있는 8곳 포함). 원장 작업 1 판정.
// mines·Mines-1(지뢰)은 막는다. sniper(경계의 저격 위험 구역, 빨간 반투명)는 커스텀처럼 칠하지 않는다.
// Klimov Street 신호탄 탈출구가 그 안에 있고, 경계 밖으로는 map_border 선이 막는다.
// 도로(road)는 경계선 위에 한 번 더 칠한다. Sewer River 탈출구가 경계선 너머 도로 끝에 있어서다. 경계 밖으로 열리는 곳은
// 막다른 도로 끝뿐이다(경계 밖 건물은 그대로 막힘). 건물 밑을 지나는 도로 403칸도 20 → 10이 된다.
export const STREETS_PAINT_ORDER: LayerRule[] = [
  { ids: ['cement'], cost: 10 },
  { ids: ['road', 'gravel', 'green'], cost: 10 },
  { ids: ['buildings'], cost: 20 },
  { ids: ['Floor-1'], cost: 20 },
  { ids: ['Tunnels-1', 'Passages-1'], cost: 10 },
  { ids: ['map_border'], cost: 0, strokeWidth: 1.5 },
  { ids: ['road'], cost: 10 },
  { ids: ['mines', 'Mines-1'], cost: 0 },
  { ids: ['fence'], cost: 0, strokeWidth: 1.5 },
];

// 건물 외벽·출입구(사용자 결정 2026-11-14): 건물 덩어리는 막고(0) 실내(Floor-1)만 통과(20), 문은 사용자가 ?edit=walls 출입구 모드로 찍는다.
// 외벽 = 건물 덩어리(buildings ∪ Floor-1) 가장자리 칸 고리(npm run draft:ground-walls -- --map streets-of-tarkov). 출입구가 하나도 없으면
// 위 칠하기 순서(건물 20) 그대로 계산한다(루트가 끊기지 않게). Floor-1은 선 2 m로 칠해 방 사이 얇은 벽 틈(1 m 안팎)을 메운다.
export const STREETS_WALLS_PATH = 'src/maps/streets-of-tarkov-walls.json';
export const STREETS_GROUND_WALLS: GroundWalls = {
  path: STREETS_WALLS_PATH,
  closedPaintOrder: STREETS_PAINT_ORDER.map((r): LayerRule =>
    r.ids[0] === 'buildings' ? { ...r, cost: 0 } : r.ids[0] === 'Floor-1' ? { ...r, strokeWidth: 2 } : r),
  massLayers: [
    { ids: ['buildings'], cost: 10 },
    { ids: ['Floor-1'], cost: 10, strokeWidth: 2 },
  ],
};

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/streets-of-tarkov), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// EFT Library에는 스폰 위치에 따라 못 쓰는 탈출구 표시가 없다. 그래서 스폰별 탈출구 표는 만들지 않는다.

// 조건 없는 탈출구. E1 = Stylobate Building Elevator, E2 = Sewer River, E3 = Damaged House, E4 = Crash Site,
// E5 = Collapsed Crane, E7 = Expo Checkpoint.
export const STREETS_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set(['E1', 'E2', 'E3', 'E4', 'E5', 'E7']);

// 지금 게임에 없거나 PMC가 쓸 수 없는 탈출구. E6(Scav Checkpoint)은 EFT Library 탈출구 목록에 없다.
export const STREETS_EXIT_EXCLUDED: ReadonlySet<string> = new Set(['E6']);

// 조건부 탈출구의 조건. 키는 탈출구 원본 name.
// E8_yard = Courtyard, E9_sniper = Klimov Street (Flare), E7_car = Primorsky Ave Taxi V-Ex,
// streets_secret_onyx = Smugglers' Basement, Exit_E10_coop = Pinewood Basement (Co-Op).
export const STREETS_EXIT_REQUIREMENTS: Record<string, string> = {
  Exit_E10_coop: '협동 탈출 (스캐브 + PMC)',
  E8_yard: '확률 개방 (초록 신호탄 = 열림)',
  E9_sniper: '신호탄 구역 안에서 초록 신호탄을 하늘로 발사 (RSP-30 또는 26x75mm 초록) · 그룹은 한 명만 쏘면 됨',
  E7_car: '1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용',
  streets_secret_onyx: 'Onyx 암호 쪽지 필요',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const STREETS_TRANSIT_CONDITIONS: Record<string, string> = {
  interchange: '레이드 시작 1분 후 · Concordia 남서쪽',
  'ground-zero-21': '레이드 시작 1분 후 · 내무부 아카데미 옆',
  'the-lab-dark': '레이드 시작 1분 후 · TerraGroup Labs 출입 키카드 필요 · Klimova 16A 건물 앞 지하 입구',
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 스트리트 labels(tarkov-dev maps.json, MIT) 그대로다(지명은 영어, 사용자 결정).
// kind: tarkov.dev에서 큰 글씨(size 90)인 건물·단지는 area, 거리 이름(size 80)과 작은 가게(size 70·60)는 sub.
export const STREETS_LABELS: MapLabel[] = ENTRY.labels.map((l) => ({
  x: l.position[0],
  z: l.position[1],
  text: l.text,
  kind: (l.size ?? 0) >= 90 ? 'area' : 'sub',
}));

// 층: tarkov.dev 스트리트 층 레이어(registry layers)는 높이 범위만 있다. 2층 10~15, 3층 15~20, 4층 20~25, 5층 25 이상, 지하 -6 이하.
// Floor에 5층이 없어 25 이상도 4층으로 둔다(지금 원본 지점은 3층 높이까지만 있다). 이번에는 정류장 표시("2층 · 건물 층은 대략")에만 쓴다.
export function streetsFloorOf({ y }: { x: number; y: number; z: number }): Floor {
  if (y >= 20) return '4층';
  if (y >= 15) return '3층';
  if (y >= 10) return '2층';
  if (y <= -6) return '지하';
  return '지상';
}

export const STREETS_OF_TARKOV: RouteMap = {
  id: 'streets-of-tarkov',
  config: STREETS_CONFIG,
  rawSvg: 'data/raw/StreetsOfTarkov.svg',
  paintOrder: STREETS_PAINT_ORDER,
  exitUnconditional: STREETS_EXIT_UNCONDITIONAL,
  exitExcluded: STREETS_EXIT_EXCLUDED,
  exitRequirements: STREETS_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: new Set(),
  transitConditions: STREETS_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: STREETS_LABELS,
  landmarks: [],
  floorOf: streetsFloorOf,
  // PMC 스폰 196개는 5개씩 몰려 있다. 10~25 m 어느 값이든 39무리(5개 38, 6개 1, 지름 최대 15 m)로 같다. 커스텀과 같은 15 m.
  spawnClusterMeters: 15,
  hasFloors: false,
  groundWalls: STREETS_GROUND_WALLS,
};
