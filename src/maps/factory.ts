import type { Floor } from '../data/types.ts';
import { planeSize } from '../engine/coords.ts';
import { findMap } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 팩토리. 거의 실내 맵이다. 이번에는 지상 한 층(Ground_Floor)으로 계산한다. 지하·2층·3층 미션은 "건물 층은 대략".

const ENTRY = findMap('factory')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// Factory.svg의 viewBox(130.82×141.23)는 평면(bounds, 131.9×142.5)보다 조금 작다. 커스텀처럼 평면에 늘여 놓는다.
export const FACTORY_CONFIG: MapConfig = {
  id: 'factory',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 칸 크기(m). 방 사이 벽은 0.2 m 선과 바닥 그림의 좁은 틈이라 1 m 칸에서는 사라져 실내가 모두 이어진다.
export const FACTORY_CELL_SIZE = 0.25;
// 0.15~0.25 m 바닥 틈 벽은 0.25 m 칸 경계에 걸치면 그래도 사라진다(검토 I1). 칸을 4×4(0.0625 m)로 잘게 렌더해,
// 바닥은 칸 전체가 덮여야, 벽·장애물은 일부만 걸쳐도 칠한다.
export const FACTORY_SUPERSAMPLE = 4;

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 Factory.svg의 Ground_Floor 안. 바닥(Floor) 밖과 바닥 그림의 틈(방 사이 벽)은 칠하지 않아 0이다.
// 팩토리는 맵 전체가 공장 건물 안이라 바닥이 이 맵의 땅이다. 건물 비용 20을 모든 칸에 주면 상대 비용이 같아 루트는 같고
// 계산만 느려지므로 10으로 둔다. Building(사일로 원통)·Obstacles(기계·컨테이너)는 막힘.
// Wall(0.2 m 선)은 칸 두 개 폭(0.5 m)으로 굵게 칠해 막는다.
export const FACTORY_PAINT_ORDER: LayerRule[] = [
  { ids: ['Floor', 'Ledge', 'Stairs'], cost: 10 },
  { ids: ['Obstacles', 'Building'], cost: 0 },
  { ids: ['Wall'], cost: 0, strokeWidth: 0.5 },
  // 마당(Courtyard Gate·Woods 이동·스폰 5개)은 Tagilla 사무실(스폰 8 방) 1층 창문으로만 드나든다(사용자 판정 2026-11-14).
  // 마당 계단과 아래 방 계단 사이 계단통은 실제로 막혀 있어 잇지 않는다. 창문은 사무실 서쪽 벽(원본 x≈23)의 스폰 8 높이(y≈61.3),
  // 폭 1 m. 벽 선을 덮어써야 하므로 Wall 뒤에 둔다. 2층 락커룸 창문은 층 격자가 없어 칠하지 않는다.
  { ids: [], cost: 10, rects: [[22.3, 60.8, 1.4, 1.0]] },
];

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/factory), 2026-11-13 확인. 문구는 사실만 옮겨 다시 썼다.
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// EFT Library에는 스폰 위치에 따라 못 쓰는 탈출구 표시가 없다. 그래서 스폰별 탈출구 표(exitSides)는 만들지 않는다.

// 조건 없는 탈출구. Gate_o = Courtyard Gate.
export const FACTORY_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set(['Gate 3', 'Gate 0', 'Gate_o']);

// 지금 게임에 없거나 PMC가 쓸 수 없는 탈출구. Gate 2는 EFT Library 탈출구 목록에 없다.
export const FACTORY_EXIT_EXCLUDED: ReadonlySet<string> = new Set(['Gate 2']);

// 조건부 탈출구의 조건. 키는 탈출구 원본 name. Gate m = Med Tent Gate, factory_secret_ark = Smugglers' Passage.
export const FACTORY_EXIT_REQUIREMENTS: Record<string, string> = {
  'Gate m': 'Factory emergency exit key 필요 (탈출구 문 열기)',
  Cellars: 'Factory emergency exit key 필요 (탈출구 문 열기) · 지하',
  factory_secret_ark: 'Ark 암호 쪽지 필요 · 지하',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const FACTORY_TRANSIT_CONDITIONS: Record<string, string> = {
  woods: '레이드 시작 1분 후 · Courtyard Gate 탈출구 옆',
  customs: '레이드 시작 1분 후 · Med Tent Gate 탈출구 쪽 바깥',
  'the-lab-dark': '레이드 시작 1분 후 · TerraGroup Labs access keycard 필요 · 침수 구역과 이어진 하수 터널 안',
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 팩토리 labels(tarkov-dev maps.json, MIT) 그대로다(영어, 커스텀 판정과 같음).
// 원본 라벨은 높이 범위(bottom~top)가 있다. 지상(높이 1 m)에서 보이는 라벨만 둔다. 위층·지하 라벨은 같은 자리에 겹친다.
const GROUND_HEIGHT = 1;
export const FACTORY_LABELS: MapLabel[] = ENTRY.labels
  .filter((l) => (l.bottom ?? -Infinity) <= GROUND_HEIGHT && GROUND_HEIGHT <= (l.top ?? Infinity))
  .map((l) => ({ x: l.position[0], z: l.position[1], text: l.text, kind: 'area' }));

// 층: tarkov.dev 팩토리 층 레이어(registry layers)는 높이 범위만 있다(사각형 없음). 2층 3~6, 3층 6 이상, 지하(Tunnels) -1 이하.
// 이번에는 지상 한 층으로 계산하므로 층은 정류장 표시("2층 · 건물 층은 대략")에만 쓴다.
// 2층의 아래쪽 경계는 registry의 3이 아니라 3.5로 올린다(사용자 판정 2026-11-14: Gate 3은 지상). 데이터상 지상은 -1 ~ 3.2까지다:
// Gate 3 탈출구 3.17(상자·잡템 3.1·3.6이 있는 스폰 15 방 바닥은 2.7), 2층 실내는 3.67부터다(실험실 일지 3.7:
// 위키가 "2층 실험실, 바닥의 작은 냉장고"라고 한 자리). 3.17~3.71 사이에는 지점이 없어 3.2~3.7 어디에 두어도 결과는 같다.
const SECOND_FLOOR_MIN = 3.5;
const LAYER_FLOOR: Record<string, Floor> = { '3rd Floor': '3층', '2nd Floor': '2층', Tunnels: '지하' };
const FLOOR_LAYERS = ['3rd Floor', '2nd Floor', 'Tunnels'].map((name) => ({
  floor: LAYER_FLOOR[name],
  layer: ENTRY.layers.find((l) => l.name === name)!,
}));

export function factoryFloorOf({ y }: { x: number; y: number; z: number }): Floor {
  for (const { floor, layer } of FLOOR_LAYERS) {
    if (layer.extents.some((e) => y >= (floor === '2층' ? SECOND_FLOOR_MIN : e.height[0]) && y <= e.height[1])) return floor;
  }
  return '지상';
}

export const FACTORY: RouteMap = {
  id: 'factory',
  config: FACTORY_CONFIG,
  rawSvg: 'data/raw/Factory.svg',
  paintOrder: FACTORY_PAINT_ORDER,
  cellSize: FACTORY_CELL_SIZE,
  supersample: FACTORY_SUPERSAMPLE,
  exitUnconditional: FACTORY_EXIT_UNCONDITIONAL,
  exitExcluded: FACTORY_EXIT_EXCLUDED,
  exitRequirements: FACTORY_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: new Set(),
  transitConditions: FACTORY_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: FACTORY_LABELS,
  landmarks: [],
  floorOf: factoryFloorOf,
  // PMC 스폰은 5개씩 몰려 있다. 8 m면 17무리 모두 5개(지름 최대 11 m), 10 m면 두 무리가 이어져 10개(지름 17 m)가 된다.
  spawnClusterMeters: 8,
  undergroundSpawnNote: true, // 지하 스폰 표기(사용자 결정 2026-11-14). 화면 라벨 스폰 2·4·7·11·12·13이 지하(스폰 층 확인함)
  hasFloors: false,
};
