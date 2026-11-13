import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap, type MapLayer } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 커스텀. 이번에는 지상 한 층으로 계산한다(건물 층은 다음 계획 6-B).

const ENTRY = findMap('customs')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// Customs.svg의 viewBox(1062.48×535.17)는 평면(bounds, 1070×544)보다 조금 작다. tarkov.dev처럼 그림을 평면에 늘여 놓으므로
// viewBox는 평면 크기로 두고, 비용 격자도 같은 비율로 늘여 칠한다(build-cost-grid).
export const CUSTOMS_CONFIG: MapConfig = {
  id: 'customs',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 Customs.svg의 Ground_Level 안(잠긴 방 Locked-1만 First_Floor 안). Sniper(저격 위험 구역, 빨간 반투명)와
// Powerlines(전선)는 지형이 아니라서 칠하지 않는다.
export const CUSTOMS_PAINT_ORDER: LayerRule[] = [
  { ids: ['Ground'], cost: 10 },
  { ids: ['Trees'], cost: 15 },
  { ids: ['River', 'Rocks'], cost: 0 },
  { ids: ['Dirt_Roads', 'Pavement', 'Roads', 'Main_Roads', 'High_Roads', 'Railway'], cost: 10 },
  { ids: ['Garages-2', 'Big_Buildings-2', 'Small_Buildings-2'], cost: 20 },
  { ids: ['Locked-1', 'Powerline_Towers'], cost: 0 },
  { ids: ['Fence', 'Limit'], cost: 0, strokeWidth: 1.5 },
];

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/customs), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// EFT Library에는 스폰 위치에 따라 못 쓰는 탈출구 표시가 없다. 그래서 스폰별 탈출구 표(exitSides)는 만들지 않는다.

// 원본(tarkov.dev)은 커스텀의 모든 탈출구(스캐브 것 포함)에 같은 스위치 하나를 붙여 두었다. Warehouse 4의 레버
// (switch_custom_DesignStuff_00034_reserve_electric_switcher_lever)로, EFT Library에서는 ZB-1013에만 필요하다.
// 조건으로 보지 않고, ZB-1013에는 아래 조건 표로 적는다.
export const CUSTOMS_EXIT_IGNORED_SWITCHES: ReadonlySet<string> = new Set(['ae4bdfc1fc5b30100701158b56ae4d20840e0550']);

// 조건 없는 탈출구.
export const CUSTOMS_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set([
  'ex_customs_pmc_crossroads',
  'ex_customs_pmc_trailerpark',
  'ex_customs_pmc_zb1011',
]);

// 지금 게임에 없거나 PMC가 쓸 수 없는 탈출구. RUAF Roadblock은 EFT Library 탈출구 목록에 없다.
export const CUSTOMS_EXIT_EXCLUDED: ReadonlySet<string> = new Set(['RUAF Roadblock']);

// 조건부 탈출구의 조건. 키는 탈출구 원본 name.
// ex_customs_pmc_flare = Railroad Passage (Flare), ex_customs_pmc_auto = Dorms V-Ex, ex_customs_pmc_gasstation = Old Gas Station,
// ex_customs_secret_voron_boat = Smugglers' Boat, ex_customs_secret_voron_bunker = Smugglers' Bunker (ZB-1012).
export const CUSTOMS_EXIT_REQUIREMENTS: Record<string, string> = {
  ex_customs_coop_boiler: '협동 탈출 (스캐브 + PMC)',
  ex_customs_pmc_flare: '신호탄 구역 안에서 초록 신호탄을 하늘로 발사 (RSP-30 또는 26x75mm 초록) · 그룹은 한 명만 쏘면 됨',
  ex_customs_pmc_zb1013: 'ZB-1013 열쇠 필요 · Warehouse 4 전원 스위치를 올려야 열림',
  ex_customs_pmc_auto: '1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용',
  ex_customs_pmc_gasstation: '확률 개방 (초록 신호탄 = 열림)',
  ex_customs_secret_voron_boat: 'Voron 암호 쪽지 필요',
  ex_customs_secret_voron_bunker: 'Voron 암호 쪽지 필요',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const CUSTOMS_TRANSIT_CONDITIONS: Record<string, string> = {
  reserve: '레이드 시작 1분 후 · Military Base CP 탈출구 옆',
  factory: '레이드 시작 1분 후 · Old Gas Station 탈출구 옆',
  interchange: '레이드 시작 1분 후 · Trailer Park 탈출구 옆 버스 안',
  shoreline: '레이드 시작 1분 후 · Sniper Roadblock 탈출구 뒤 버스 안',
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 커스텀 labels(tarkov-dev maps.json, MIT) 그대로다.
// 사용자 판정(2026-11-13): 커스텀 지명은 모두 영어(tarkov.dev 원래 이름)로 둔다. kind: tarkov.dev에서 작은 글씨(size 90)인 라벨은 sub, 나머지는 area.
export const CUSTOMS_LABELS: MapLabel[] = [
  { x: -215, z: -119, text: 'Big Red', kind: 'area' },
  { x: 200, z: 150, text: 'Dorms', kind: 'area' },
  { x: 404, z: 31, text: 'New Gas', kind: 'area' },
  { x: 331, z: -173, text: 'Old Gas', kind: 'area' },
  { x: 201, z: -127, text: 'Fortress', kind: 'area' },
  { x: 83, z: -153, text: 'Crackhouse', kind: 'area' },
  { x: 567, z: -67, text: 'Streamer House', kind: 'sub' },
  { x: -69, z: 9, text: 'Main Bridge', kind: 'sub' },
  { x: 110, z: 85, text: 'Sniper Hill', kind: 'sub' },
  { x: -288, z: -134, text: 'Storage', kind: 'sub' },
  { x: -211, z: -219, text: 'Trailer Park', kind: 'sub' },
  { x: -66, z: 46, text: 'Junk Bridge', kind: 'sub' },
  { x: 106, z: -90, text: 'Repair Shop', kind: 'sub' },
  { x: 491, z: 63, text: 'Sniper Ridge', kind: 'area' },
  { x: 75, z: -9, text: 'Old Construction', kind: 'sub' },
  { x: 200, z: -13, text: 'Skeleton', kind: 'area' },
  { x: 390, z: -94, text: 'Warehouse 3', kind: 'area' },
  { x: 472, z: -67, text: 'Depot', kind: 'area' },
  { x: 555, z: -118, text: 'Warehouse 7', kind: 'area' },
  { x: 572, z: 0, text: 'Military Checkpoint', kind: 'area' },
  { x: 238, z: 53, text: 'Bus Station', kind: 'sub' },
  { x: 333, z: -67, text: 'Warehouse 4', kind: 'area' },
  { x: 497, z: 110, text: 'Powerline Tower', kind: 'area' },
  { x: 46, z: -59, text: 'Warehouse 17', kind: 'sub' },
];

// 층: tarkov.dev 커스텀 층 레이어(registry layers)의 높이 범위와 사각형으로 정한다. 위층부터 보고, 어디에도 없으면 지상.
// 이번에는 지상 한 층으로 계산하므로 층은 정류장 표시("2층 · 건물 층은 대략")에만 쓴다.
const LAYER_FLOOR: Record<string, Floor> = { '4th Floor': '4층', '3rd Floor': '3층', '2nd Floor': '2층', Underground: '지하' };
const FLOOR_LAYERS: Array<{ floor: Floor; layer: MapLayer }> = ['4th Floor', '3rd Floor', '2nd Floor', 'Underground'].map((name) => ({
  floor: LAYER_FLOOR[name],
  layer: ENTRY.layers.find((l) => l.name === name)!,
}));

export function customsFloorOf({ x, y, z }: { x: number; y: number; z: number }): Floor {
  for (const { floor, layer } of FLOOR_LAYERS) {
    const hit = layer.extents.some(
      (e) =>
        y >= e.height[0] &&
        y <= e.height[1] &&
        (e.bounds ?? []).some(([[x1, z1], [x2, z2]]) =>
          x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && z >= Math.min(z1, z2) && z <= Math.max(z1, z2)),
    );
    if (hit) return floor;
  }
  return '지상';
}

export const CUSTOMS: RouteMap = {
  id: 'customs',
  config: CUSTOMS_CONFIG,
  rawSvg: 'data/raw/Customs.svg',
  paintOrder: CUSTOMS_PAINT_ORDER,
  exitUnconditional: CUSTOMS_EXIT_UNCONDITIONAL,
  exitExcluded: CUSTOMS_EXIT_EXCLUDED,
  exitRequirements: CUSTOMS_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: CUSTOMS_EXIT_IGNORED_SWITCHES,
  transitConditions: CUSTOMS_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: CUSTOMS_LABELS,
  landmarks: [],
  floorOf: customsFloorOf,
  // PMC 스폰은 5개씩 몰려 있다. 20 m면 가까운 두 무리가 이어져 10개(지름 40 m)가 되고, 15 m면 24무리 모두 5개(지름 최대 27 m)다.
  spawnClusterMeters: 15,
  hasFloors: false,
};
