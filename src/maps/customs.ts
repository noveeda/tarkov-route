import { planeSize } from '../engine/coords.ts';
import { findMap } from './registry.ts';
import type { LayerRule, MapConfig, RouteMap } from './route-maps.ts';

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

export const CUSTOMS: RouteMap = {
  id: 'customs',
  config: CUSTOMS_CONFIG,
  rawSvg: 'data/raw/Customs.svg',
  paintOrder: CUSTOMS_PAINT_ORDER,
  exitUnconditional: new Set(),
  exitExcluded: new Set(),
  exitRequirements: {},
  transitConditions: {},
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  labels: [],
  landmarks: [],
  spawnClusterMeters: 20,
  hasFloors: false,
};
