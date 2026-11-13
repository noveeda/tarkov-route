import { planeSize } from '../engine/coords.ts';
import { findMap } from './registry.ts';
import type { MapConfig, RouteMap } from './route-maps.ts';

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

export const CUSTOMS: RouteMap = {
  id: 'customs',
  config: CUSTOMS_CONFIG,
  rawSvg: 'data/raw/Customs.svg',
  paintOrder: [],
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
