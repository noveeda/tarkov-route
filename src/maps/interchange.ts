import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap, type MapLayer } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 인터체인지. 커스텀처럼 지상 한 층으로 계산한다(몰 2·3층은 "건물 층은 대략").

const ENTRY = findMap('interchange')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// Interchange.svg의 viewBox(1127.69×947.03)는 평면(bounds, 1031×868)보다 약 9% 크다. tarkov.dev처럼 그림을 평면에 늘여 놓으므로
// viewBox는 평면 크기로 두고, 비용 격자도 같은 비율로 늘여 칠한다(build-cost-grid).
export const INTERCHANGE_CONFIG: MapConfig = {
  id: 'interchange',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 Interchange.svg의 Ground_Level 안. 숲(Trees) 레이어는 없고 바탕(Base_Terrain)은 주차장·들판이라 10.
// 서쪽 Rocks는 올라갈 수 있어 평지 10(사용자 판정 2026-11-14).
// Structure는 몰 외곽 한 덩어리다. 지상으로 계산하므로 몰 안은 건물(20)로 통과하고, 몰 안 주차장(Pavement > Garage)은 10.
// Danger는 서쪽·동쪽 가장자리의 위험 구역 띠로, 나가면 외부 저격으로 죽어 막는다(사용자 판정 2026-11-14). Powerlines(전선)는 지형이 아니라서 칠하지 않는다.
export const INTERCHANGE_PAINT_ORDER: LayerRule[] = [
  { ids: ['Base_Terrain', 'Rocks'], cost: 10 },
  { ids: ['Water'], cost: 0 },
  { ids: ['Gravel', 'Roads', 'Ramps', 'Train_Tracks'], cost: 10 },
  { ids: ['Structure', 'Buildings'], cost: 20 },
  { ids: ['Pavement'], cost: 10 },
  { ids: ['Powerline_Towers', 'Danger'], cost: 0 },
  { ids: ['Fence', 'Limit'], cost: 0, strokeWidth: 1.5 },
];

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/interchange), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// EFT Library에는 스폰 위치에 따라 못 쓰는 탈출구 표시가 없다. 그래서 스폰별 탈출구 표(exitSides)는 만들지 않는다.

// 원본은 인터체인지 탈출구에 스위치를 붙여 두지 않았다.
export const INTERCHANGE_EXIT_IGNORED_SWITCHES: ReadonlySet<string> = new Set();

// 조건 없는 탈출구.
export const INTERCHANGE_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set([
  'ex_interchange_pmc_emercom',
  'ex_interchange_pmc_railway',
]);

// Hole Exfill = Hole in the Fence. 게임에서 없어진 탈출구라 뺀다(사용자 판정 2026-11-14).
export const INTERCHANGE_EXIT_EXCLUDED: ReadonlySet<string> = new Set(['Hole Exfill']);

// 조건부 탈출구의 조건. 키는 탈출구 원본 name.
// ex_interchange_pmc_saferoom = Saferoom Exfil, ex_interchange_pmc_auto = Power Station V-Ex,
// ex_interchange_pmc_sniper = Path to River (Flare), ex_interchange_coop_basement = Scav Camp (Co-Op)
// (위치는 원본대로 Goshan 옆 지하 주차장. 사용자 판정 2026-11-14).
export const INTERCHANGE_EXIT_REQUIREMENTS: Record<string, string> = {
  ex_interchange_pmc_saferoom:
    'Power Station 전원 켜기 → Burger Spot 소변기 작동 → 나타난 패널에 Object #11SR 키카드 → 탈출구 문을 안에서 버튼으로 잠그기',
  ex_interchange_pmc_auto: '1인당 20,000루블 (최대 4명, 스캐브 카르마에 따라 변동) · 1회용',
  ex_interchange_pmc_sniper: '신호탄 구역 안에서 초록 신호탄을 하늘로 발사 (RSP-30 또는 26x75mm 초록) · 그룹은 한 명만 쏘면 됨',
  ex_interchange_coop_basement: '협동 탈출 (스캐브 + PMC) · Goshan에서 지하 주차장 계단으로 내려감',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const INTERCHANGE_TRANSIT_CONDITIONS: Record<string, string> = {
  'streets-of-tarkov': '레이드 시작 1분 후 · 고속도로 북쪽 끝',
  customs: '레이드 시작 1분 후 · 고속도로 남쪽 끝',
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 인터체인지 labels(tarkov-dev maps.json, MIT) 그대로다(영어).
// 실외·주차장 라벨과 몰 큰 매장 3개만 쓴다. 몰 안 작은 가게 이름(2·3층)은 지상 지도에 겹쳐서 뺐다.
export const INTERCHANGE_LABELS: MapLabel[] = [
  { x: -186.4, z: -318.7, text: 'Power Station', kind: 'area' },
  { x: 155, z: -253, text: 'Go Kart', kind: 'area' },
  { x: 158, z: -78.5, text: 'Four Camp', kind: 'area' },
  { x: 68.2, z: 312.9, text: 'Cargo Containers', kind: 'area' },
  { x: -260.2, z: 123.8, text: 'Wall Break', kind: 'area' },
  { x: -175.5, z: 145.1, text: 'Ramps', kind: 'area' },
  { x: 202.3, z: 219.4, text: 'Oli Tower', kind: 'area' },
  { x: 46.5, z: -358.5, text: 'Idea Tower', kind: 'area' },
  { x: 263.2, z: -11.1, text: 'Scav Camp', kind: 'area' },
  { x: 373.5, z: -391.2, text: 'Highway Construction', kind: 'area' },
  { x: 33, z: -222, text: 'Garage A', kind: 'sub' },
  { x: 47, z: -112, text: 'Garage B', kind: 'sub' },
  { x: 0, z: 47, text: 'Garage C', kind: 'sub' },
  { x: 20, z: 138, text: 'Garage D', kind: 'sub' },
  { x: -34, z: -235, text: 'IDEA', kind: 'area' },
  { x: -115, z: -45, text: 'Goshan', kind: 'area' },
  { x: -28, z: 140, text: 'OLI', kind: 'area' },
];

// 층: tarkov.dev 인터체인지 층 레이어(registry layers)의 높이 범위와 사각형으로 정한다. 위층부터 보고, 어디에도 없으면 지상.
// 이번에는 지상 한 층으로 계산하므로 층은 정류장 표시("2층 · 건물 층은 대략")에만 쓴다.
const LAYER_FLOOR: Record<string, Floor> = { '3rd Floor': '3층', '2nd Floor': '2층' };
const FLOOR_LAYERS: Array<{ floor: Floor; layer: MapLayer }> = ['3rd Floor', '2nd Floor'].map((name) => ({
  floor: LAYER_FLOOR[name],
  layer: ENTRY.layers.find((l) => l.name === name)!,
}));

export function interchangeFloorOf({ x, y, z }: { x: number; y: number; z: number }): Floor {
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

export const INTERCHANGE: RouteMap = {
  id: 'interchange',
  config: INTERCHANGE_CONFIG,
  rawSvg: 'data/raw/Interchange.svg',
  paintOrder: INTERCHANGE_PAINT_ORDER,
  exitUnconditional: INTERCHANGE_EXIT_UNCONDITIONAL,
  exitExcluded: INTERCHANGE_EXIT_EXCLUDED,
  exitRequirements: INTERCHANGE_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: INTERCHANGE_EXIT_IGNORED_SWITCHES,
  transitConditions: INTERCHANGE_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: INTERCHANGE_LABELS,
  landmarks: [],
  floorOf: interchangeFloorOf,
  spawnClusterMeters: 15,
  hasFloors: false,
};
