import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap, type MapLayer } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 리저브. 지상 한 층으로 계산한다(건물 층·지하 벙커는 "건물 층은 대략").

const ENTRY = findMap('reserve')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// 리저브는 지도 그림 범위(svgBounds, 592×546)가 좌표 범위(bounds, 592×537)와 다르다. 그림은 svgBounds에 놓이므로
// svgBounds를 넘기고 평면도 svgBounds 크기로 둔다. Reserve.svg viewBox(827.29×761.16)는 build-cost-grid가 평면에 늘여 칠한다.
export const RESERVE_CONFIG: MapConfig = {
  id: 'reserve',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  svgBounds: ENTRY.svgBounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 Reserve.svg의 Ground_Level 안. 바탕은 Terrains(숲 아님), 숲은 Trees. 물·지뢰밭 레이어는 없다
// (지뢰밭 hazard는 북쪽 Terrains 경계 바로 밖이라 칠해지지 않는다). 남쪽 산은 Rocks(0).
// Misc(작은 물체: 차량·컨테이너 등)는 막힘. 헬기 잔해(path.chopper)는 id가 없어 칠하지 않는다(작다).
// 지하 벙커(Bunkers 그룹, Ground_Level 밖)는 지상 계산에 넣지 않는다.
export const RESERVE_PAINT_ORDER: LayerRule[] = [
  { ids: ['Terrains'], cost: 10 },
  { ids: ['Trees'], cost: 15 },
  { ids: ['Rocks'], cost: 0 },
  { ids: ['Dirty_roads', 'Roads', 'Railroad', 'Concrete'], cost: 10 },
  { ids: ['Bunker_entr', 'Buildings'], cost: 20 },
  { ids: ['Misc'], cost: 0 },
  { ids: ['Fences_int', 'Fence_ext'], cost: 0, strokeWidth: 1.5 },
];

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/reserve), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// EFT Library 기준으로 PMC가 쓰는 탈출구는 모두 조건부다. 그래서 조건 없는 탈출구 표는 비어 있고,
// 탈출을 지정하는 미션이 없으면 루트는 탈출구 없이 끝난다("탈출구 없음").
// 원본은 리저브 탈출구에 스위치를 붙여 두지 않았다(빈 표).
export const RESERVE_EXIT_IGNORED_SWITCHES: ReadonlySet<string> = new Set();

export const RESERVE_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set();

export const RESERVE_EXIT_EXCLUDED: ReadonlySet<string> = new Set();

// 조건부 탈출구의 조건. 키는 탈출구 원본 name.
// EXFIL_Train = Armored Train, EXFIL_Bunker = Bunker Hermetic Door, reserve_secret_minefield = Exit to Woods,
// EXFIL_ScavCooperation = Scav Lands (Co-Op), EXFIL_vent = Sewer Manhole, Alpinist = Cliff Descent, EXFIL_Bunker_D2 = D-2.
export const RESERVE_EXIT_REQUIREMENTS: Record<string, string> = {
  EXFIL_Train: '레이드 남은 시간 16~12분 사이에 도착해 7분간 정차 · 도착·출발 때 경적',
  EXFIL_Bunker: '알람실 레버를 당겨야 열림 · 4분간 열림(사이렌)',
  reserve_secret_minefield: 'Minefield map (Reserve) 필요',
  EXFIL_ScavCooperation: '협동 탈출 (스캐브 + PMC)',
  EXFIL_vent: '가방을 메고는 못 나감',
  Alpinist: 'Red Rebel ice pick · Paracord 필요 · 방탄조끼 착용 불가',
  EXFIL_Bunker_D2: '지하 벙커 지휘부 레버로 전원을 켜고 미닫이문 옆 벽 버튼을 눌러야 열림',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const RESERVE_TRANSIT_CONDITIONS: Record<string, string> = {
  customs: '레이드 시작 1분 후 · Black Bishop 북쪽 기차 선로 끝',
  lighthouse: '레이드 시작 1분 후 · Train Station 남서쪽',
  woods: '레이드 시작 1분 후 · Train Station 북서쪽',
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 리저브 labels(tarkov-dev maps.json, MIT) 그대로다(지명은 영어).
// kind: tarkov.dev에서 작은 글씨(size 80)인 라벨은 sub, 나머지는 area.
export const RESERVE_LABELS: MapLabel[] = ENTRY.labels.map((l) => ({
  x: l.position[0],
  z: l.position[1],
  text: l.text,
  kind: l.size === 80 ? 'sub' : 'area',
}));

// 층: tarkov.dev 리저브 층 레이어(registry layers)의 높이 범위와 사각형으로 정한다. 위층부터 보고, 어디에도 없으면 지상.
// 표시("2층 · 건물 층은 대략")에만 쓴다. 5층(White Pawn 꼭대기)은 Floor에 없어서 4층으로 보인다(공용 타입을 고치지 않음).
const LAYER_FLOOR: Record<string, Floor> = {
  '5th Floor': '4층',
  '4th Floor': '4층',
  '3rd Floor': '3층',
  '2nd Floor': '2층',
  Bunkers: '지하',
};
const FLOOR_LAYERS: Array<{ floor: Floor; layer: MapLayer }> = Object.keys(LAYER_FLOOR).map((name) => ({
  floor: LAYER_FLOOR[name],
  layer: ENTRY.layers.find((l) => l.name === name)!,
}));

// 벙커 범위 중 윗끝이 낮은 지상 바닥(-5~-7.3)에 걸친 것(-7.27, -4.6, -3.2)은 지상 스폰·상자까지 지하로 잡는다.
// 리저브 스폰 높이는 -9.5 ~ -7.3 사이가 비어 있다(지상 -7.3 이상, 지하 -9.5 이하). 그래서 윗끝이 0보다 낮은 벙커 범위는 -8.5까지만 본다.
// 윗끝이 0 이상인 북쪽 언덕(지상 19~23, 범위 18 이하)은 그대로 둔다.
const BUNKER_LOW_GROUND_CEILING = -8.5;
const reachOf = (floor: Floor, top: number): number =>
  floor === '지하' && top < 0 ? Math.min(top, BUNKER_LOW_GROUND_CEILING) : top;

export function reserveFloorOf({ x, y, z }: { x: number; y: number; z: number }): Floor {
  for (const { floor, layer } of FLOOR_LAYERS) {
    const hit = layer.extents.some(
      (e) =>
        y >= e.height[0] &&
        y <= reachOf(floor, e.height[1]) &&
        (e.bounds ?? []).some(([[x1, z1], [x2, z2]]) =>
          x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && z >= Math.min(z1, z2) && z <= Math.max(z1, z2)),
    );
    if (hit) return floor;
  }
  return '지상';
}

export const RESERVE: RouteMap = {
  id: 'reserve',
  config: RESERVE_CONFIG,
  rawSvg: 'data/raw/Reserve.svg',
  paintOrder: RESERVE_PAINT_ORDER,
  exitUnconditional: RESERVE_EXIT_UNCONDITIONAL,
  exitExcluded: RESERVE_EXIT_EXCLUDED,
  exitRequirements: RESERVE_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: RESERVE_EXIT_IGNORED_SWITCHES,
  transitConditions: RESERVE_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: RESERVE_LABELS,
  landmarks: [],
  floorOf: reserveFloorOf,
  // PMC 스폰 79개는 5개씩 몰려 있다. 12~25 m 모두 16무리(5개 15, 4개 1), 지름 최대 18.4 m로 같다. 10 m면 17무리로 쪼개진다.
  spawnClusterMeters: 15,
  undergroundSpawnNote: true, // 지하 스폰 표기(사용자 결정 2026-11-14). 화면 라벨 스폰 11·14·15가 지하(스폰 층 확인함)
  hasFloors: false,
};
