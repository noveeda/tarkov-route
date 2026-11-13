import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, NoWalkArea, RouteMap } from './route-maps.ts';

// 우드. tarkov.dev에 층 레이어가 없어서(layers: []) 지상 한 층으로 끝난다.

const ENTRY = findMap('woods')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// Woods.svg의 viewBox(1472.79×1420.60)는 평면(bounds, 1407×1356)과 약 4.6% 다르다. 커스텀처럼 그림을 평면에 늘여 놓으므로
// viewBox는 평면 크기로 두고, 비용 격자도 같은 비율로 늘여 칠한다(build-cost-grid).
export const WOODS_CONFIG: MapConfig = {
  id: 'woods',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 Woods.svg의 Ground_Level 안. 숲 레이어가 따로 없고, 바탕(Base_Terrain)은 맵 경계 안 전체를 덮는 도형 하나다.
// 우드는 대부분 숲이라 바탕을 숲(15)으로 보고, 공터(Dirt)와 길을 10으로 덮는다. Power_Line(전선)은 지형이 아니라서 칠하지 않는다.
// Minefield(지뢰밭, 빨간 반투명)는 걸어서 들어가면 죽으므로 막는다.
// 길·철길은 바탕 밖(맵 경계 밖)까지 그려져 있어서, 그대로면 경계 밖 길로 지뢰밭에 둘러싸인 Train Depot까지 걸어 들어간다.
// 마지막에 바탕 밖 칸을 모두 막는다(outside).
export const WOODS_PAINT_ORDER: LayerRule[] = [
  { ids: ['Base_Terrain'], cost: 15 },
  { ids: ['Dirt'], cost: 10 },
  { ids: ['Water'], cost: 0 },
  { ids: ['Dirt_Roads', 'Roads', 'Small Roads', 'Railroad', 'Pier'], cost: 10 },
  { ids: ['Buildings'], cost: 20 },
  { ids: ['Rocks', 'Plane', 'Minefield'], cost: 0 },
  { ids: ['Fences', 'Map_Limit'], cost: 0, strokeWidth: 1.5 },
  { ids: ['Base_Terrain'], cost: 0, outside: true },
];

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/woods), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// 원본 우드 탈출구에는 스위치가 붙어 있지 않다. EFT Library에는 스폰 위치에 따라 못 쓰는 탈출구 표시가 없어서
// 스폰별 탈출구 표(exitSides)는 만들지 않는다.

// 조건 없는 탈출구. un-sec = Northern UN Roadblock.
export const WOODS_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set(['Outskirts', 'UN Roadblock', 'un-sec']);

// 조건부 탈출구의 조건. 키는 탈출구 원본 name.
// wood_sniper_exit = Power Line Passage (Flare), Factory Gate = Friendship Bridge (Co-Op),
// woods_secret_minefield = Railway Bridge to Tarkov, South V-Ex = Bridge V-Ex.
export const WOODS_EXIT_REQUIREMENTS: Record<string, string> = {
  'ZB-016': '확률 개방 (초록 신호탄 = 열림)',
  'ZB-014': '확률 개방 (초록 신호탄 = 열림) · ZB-014 열쇠 필요',
  'RUAF Gate': '확률 개방 (초록 신호탄 = 열림)',
  wood_sniper_exit: '신호탄 구역 안에서 초록 신호탄을 하늘로 발사 (RSP-30 또는 26x75mm 초록) · 그룹은 한 명만 쏘면 됨',
  'Factory Gate': '협동 탈출 (스캐브 + PMC)',
  woods_secret_minefield: 'Minefield map (Woods) 필요 · 걸어서는 지뢰밭에 막혀 BTR로 Train Depot에 가야 함',
  'South V-Ex': '1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
// EFT Library에는 위치 설명이 없다. 가까운 탈출구가 있는 커스텀만 위치를 적는다(나머지는 지도 표시로 본다).
export const WOODS_TRANSIT_CONDITIONS: Record<string, string> = {
  factory: '레이드 시작 1분 후',
  reserve: '레이드 시작 1분 후',
  lighthouse: '레이드 시작 1분 후',
  customs: '레이드 시작 1분 후 · RUAF Gate 탈출구 근처',
};

// 걸어서 못 가는 곳. 사용자 판정(2026-11-14): Train Depot(지뢰밭으로 둘러싸인 동쪽 역)은 걸어서 못 들어가고 BTR로만 간다.
// SVG 지뢰밭은 철길을 따라 통로를 비워 두므로, 역과 지뢰밭 바깥 띠를 사각형으로 막는다(평면 좌표).
// 왼쪽 변 x 1195는 큰 덩어리와 이어진 세 곳(띠 두 갈래, 철길 통로)만 끊고, 위(930)·아래(1140)·오른쪽(지도 끝)에는 통과 칸이 없다.
export const WOODS_NO_WALK_AREAS: NoWalkArea[] = [
  { name: 'Train Depot', note: '걸어서 못 감(BTR로만 접근)', rect: { x0: 1195, y0: 930, x1: 1407, y1: 1140 } },
];

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 우드 labels(tarkov-dev maps.json, MIT) 그대로다.
// 지명은 tarkov.dev 영어 그대로 둔다(커스텀 때 사용자 판정). kind: tarkov.dev에서 글씨 크기를 따로 준(작은 글씨) 라벨은 sub, 나머지는 area.
export const WOODS_LABELS: MapLabel[] = ENTRY.labels.map((l) => ({
  x: l.position[0],
  z: l.position[1],
  text: l.text,
  kind: l.size === undefined ? 'area' : 'sub',
}));

// 층 레이어가 없어 모든 지점이 지상이다.
export function woodsFloorOf(): Floor {
  return '지상';
}

export const WOODS: RouteMap = {
  id: 'woods',
  config: WOODS_CONFIG,
  rawSvg: 'data/raw/Woods.svg',
  paintOrder: WOODS_PAINT_ORDER,
  exitUnconditional: WOODS_EXIT_UNCONDITIONAL,
  exitExcluded: new Set(),
  exitRequirements: WOODS_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: new Set(),
  transitConditions: WOODS_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  noWalkAreas: WOODS_NO_WALK_AREAS,
  labels: WOODS_LABELS,
  landmarks: [],
  floorOf: woodsFloorOf,
  spawnClusterMeters: 15,
  hasFloors: false,
};
