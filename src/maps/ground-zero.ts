import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap, type MapLayer } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 그라운드 제로. 이번에는 지상 한 층으로 계산한다(건물 층·지하 주차장은 "건물 층은 대략").

const ENTRY = findMap('ground-zero')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// GroundZero.svg의 viewBox(348.93×488.45)는 평면(bounds, 348×488)과 거의 같다. 커스텀처럼 viewBox는 평면 크기로 둔다.
export const GROUND_ZERO_CONFIG: MapConfig = {
  id: 'ground-zero',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 GroundZero.svg의 Ground_Level 안(1층 실내 Floor-1만 First_Floor 안, Ground_Level과 같이 보이는 층).
// 숲 레이어가 없는 도시 맵이다. 바탕은 Ground(시멘트)와 Tarmac(도로)이고, Green(화단·잔디·공원 풀밭)을 숲 비용으로 둔다.
// Buildings는 들어갈 수 없는 건물 덩어리로 막고, 들어갈 수 있는 1층 실내(Floor-1)만 건물 비용으로 칠한다.
// Roofs(지붕·차양, 반투명)는 아래 바닥을 그대로 둔다. Sniper(저격 위험 구역, 빨간 반투명)는 지형이 아니라서 칠하지 않는다.
export const GROUND_ZERO_PAINT_ORDER: LayerRule[] = [
  { ids: ['Ground', 'Tarmac'], cost: 10 },
  { ids: ['Green'], cost: 15 },
  { ids: ['Fountain', 'Buildings'], cost: 0 },
  { ids: ['Floor-1'], cost: 20, strokeWidth: 1.5 },
  { ids: ['Fence', 'Border'], cost: 0, strokeWidth: 1.5 },
];

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/ground-zero), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// EFT Library에는 스폰 위치에 따라 못 쓰는 탈출구 표시가 없다. 그래서 스폰별 탈출구 표는 만들지 않는다.

// 조건 없는 탈출구. Unity_free_exit = Emercom Checkpoint, Nakatani_stairs_free_exit = Nakatani Basement Stairs.
export const GROUND_ZERO_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set(['Unity_free_exit', 'Nakatani_stairs_free_exit']);

// 지금 게임에 없거나 PMC가 쓸 수 없는 탈출구. 둘 다 EFT Library 탈출구 목록에 없고, 원본 위치도 지도 범위 밖이다.
// Exit_E10_coop = Pinewood Basement (Co-Op), UN Roadblock. 사용자 확인(2026-11-14): 둘 다 그라운드 제로 PMC 탈출구가 아니다(없는 탈출구).
export const GROUND_ZERO_EXIT_EXCLUDED: ReadonlySet<string> = new Set(['Exit_E10_coop', 'UN Roadblock']);

// 조건부 탈출구의 조건. 키는 탈출구 원본 name.
// Scav_coop_exit = Scav Checkpoint (Co-op), Sniper_exit = Mira Ave (Flare), Sandbox_VExit = Police Cordon V-Ex,
// groundzero_secret_adaptation = Tartowers Sales Office.
export const GROUND_ZERO_EXIT_REQUIREMENTS: Record<string, string> = {
  Scav_coop_exit: '협동 탈출 (스캐브 + PMC)',
  Sniper_exit: '신호탄 구역 안에서 초록 신호탄을 하늘로 발사 (RSP-30 또는 26x75mm 초록) · 그룹은 한 명만 쏘면 됨',
  Sandbox_VExit: '1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용',
  groundzero_secret_adaptation: 'Adaptation 암호 쪽지 필요',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const GROUND_ZERO_TRANSIT_CONDITIONS: Record<string, string> = {
  'streets-of-tarkov': '레이드 시작 1분 후 · Mira Ave 탈출구 옆',
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 그라운드 제로 labels(tarkov-dev maps.json, MIT) 그대로다(영어).
// kind: tarkov.dev에서 작은 글씨(size 60~70)인 라벨은 sub, 나머지는 area.
export const GROUND_ZERO_LABELS: MapLabel[] = [
  { x: -50, z: 0, text: 'TerraGroup', kind: 'area' },
  { x: 150, z: 1, text: 'Skyside', kind: 'area' },
  { x: 141, z: 142, text: 'Fusion', kind: 'area' },
  { x: 14, z: 201, text: 'Empire', kind: 'area' },
  { x: 115, z: 285, text: 'Capital Insight', kind: 'area' },
  { x: 2, z: 324, text: 'Nakatani', kind: 'area' },
  { x: 80, z: -118, text: 'Elemental Global', kind: 'area' },
  { x: 115, z: 104, text: 'Oasis', kind: 'sub' },
  { x: 115, z: 30, text: 'ASAP Winery', kind: 'sub' },
  { x: 43, z: 150, text: 'Tarbank', kind: 'sub' },
  { x: 58, z: 234, text: 'GAGRIN Hotel', kind: 'sub' },
  { x: 97, z: 223, text: 'M Showroom', kind: 'sub' },
  { x: -13, z: 48, text: 'Science Office', kind: 'sub' },
];

// 층: tarkov.dev 그라운드 제로 층 레이어(registry layers)의 높이 범위와 사각형으로 정한다. 위층부터 보고, 어디에도 없으면 지상.
// 이번에는 지상 한 층으로 계산하므로 층은 정류장 표시("2층 · 건물 층은 대략")에만 쓴다.
const LAYER_FLOOR: Record<string, Floor> = { '3rd Floor': '3층', '2nd Floor': '2층', Garage: '지하' };
const FLOOR_LAYERS: Array<{ floor: Floor; layer: MapLayer }> = ['3rd Floor', '2nd Floor', 'Garage'].map((name) => ({
  floor: LAYER_FLOOR[name],
  layer: ENTRY.layers.find((l) => l.name === name)!,
}));

export function groundZeroFloorOf({ x, y, z }: { x: number; y: number; z: number }): Floor {
  for (const { floor, layer } of FLOOR_LAYERS) {
    const hit = layer.extents.some(
      (e) =>
        y >= e.height[0] &&
        y <= e.height[1] &&
        (e.bounds === undefined ||
          e.bounds.some(([[x1, z1], [x2, z2]]) =>
            x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && z >= Math.min(z1, z2) && z <= Math.max(z1, z2))),
    );
    if (hit) return floor;
  }
  return '지상';
}

export const GROUND_ZERO: RouteMap = {
  id: 'ground-zero',
  config: GROUND_ZERO_CONFIG,
  rawSvg: 'data/raw/GroundZero.svg',
  paintOrder: GROUND_ZERO_PAINT_ORDER,
  exitUnconditional: GROUND_ZERO_EXIT_UNCONDITIONAL,
  exitExcluded: GROUND_ZERO_EXIT_EXCLUDED,
  exitRequirements: GROUND_ZERO_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: new Set(),
  transitConditions: GROUND_ZERO_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: GROUND_ZERO_LABELS,
  landmarks: [],
  floorOf: groundZeroFloorOf,
  // PMC 스폰은 5개씩 몰려 있다(무리 지름 최대 12 m). 15 m면 가까운 두 무리가 이어져 10개(지름 22.5 m)가 되고,
  // 8~12 m는 모두 20무리·5개씩이다. 맵이 작고 무리 사이가 가까워 계획 범위(15~20 m)보다 작은 10 m로 둔다.
  spawnClusterMeters: 10,
  undergroundSpawnNote: true, // 지하 스폰 표기(사용자 결정 2026-11-14)
  hasFloors: false,
};
