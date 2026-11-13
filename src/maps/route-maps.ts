import type { Floor } from '../data/types.ts';
import type { MapProjection } from '../engine/coords.ts';
import { CUSTOMS } from './customs.ts';
import { FACTORY } from './factory.ts';
import { GROUND_ZERO } from './ground-zero.ts';
import { INTERCHANGE } from './interchange.ts';
import { LIGHTHOUSE } from './lighthouse.ts';
import { RESERVE } from './reserve.ts';
import type { Landmark } from './shoreline-resort.ts';
import { SHORELINE_ROUTE_MAP } from './shoreline.ts';
import { WOODS } from './woods.ts';

// 퀘스트 루트를 짤 수 있는 맵의 설정. 빌드 스크립트(--map <id>)와 앱이 같은 표를 쓴다.

// 좌표 변환 값(tarkov.dev)과 지도 그림. viewBox는 지도 그림을 늘여 놓는 평면 크기(m)이고 비용 격자의 크기다.
export type MapConfig = MapProjection & {
  id: string;
  svgUrl: string;
  viewBox: { width: number; height: number };
};

// cost: 0 = 통과 불가, 10 = 보통, 15 = 숲, 20 = 건물. outside: 레이어 안이 아니라 레이어가 덮지 않은 칸을 칠한다.
// paths: SVG에 없는 길을 평면 좌표(m)의 SVG path d로 그려 strokeWidth(기본 1) 굵기로 칠한다(등대 지뢰밭 사이 길).
// rects: 원본 SVG 좌표의 사각형 [x, y, 너비, 높이]도 같은 비용으로 칠한다(그림에 없는 통로를 잇는 데 쓴다).
// 좌표계: rects만 원본 SVG 좌표(늘이기 전)이고, paths와 NoWalkArea.rect는 평면 좌표(m)다.
export type LayerRule = {
  ids: string[]; cost: 0 | 10 | 15 | 20; strokeWidth?: number; outside?: boolean; paths?: string[];
  rects?: Array<[number, number, number, number]>;
};

// 걸어서 못 가는 곳. rect는 평면(viewBox) 좌표(m)이고 x1·y1은 포함하지 않는다. 비용 격자에서 막고(build-cost-grid),
// 후보 지점이 모두 그 안인 목표에는 "<name>: <note>"를 붙여 루트 후보에서 뺀다(build-quest-data).
export type NoWalkArea = { name: string; note: string; rect: { x0: number; y0: number; x1: number; y1: number } };

// 지도 지명 라벨. 위치는 게임 x, z. kind: major = 큰 지역, area = 일반 지역, sub = 건물.
export type MapLabel = { x: number; z: number; text: string; kind: 'major' | 'area' | 'sub' };

export type RouteMap = {
  id: string; // tarkov.dev normalizedName
  config: MapConfig;
  rawSvg: string; // 비용 격자를 만드는 원본 SVG(data/raw/…)
  // 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
  paintOrder: LayerRule[];
  cellSize?: number; // 비용 격자 칸 크기(m). 없으면 1
  supersample?: number; // 칸 하나를 n×n 화소로 잘게 렌더해 칠한다(buildCostGrid). 없으면 1
  undergroundSpawnNote?: boolean; // 스폰 툴팁에 "지하"를 붙인다. 스폰 층 판정을 사용자가 확인한 맵만 켠다(그라운드 제로·리저브·팩토리)
  // 탈출구 조건 표. 키는 탈출구 원본 name. 원본의 PMC 탈출구는 셋 중 하나에 있어야 한다(build:quests가 확인).
  exitUnconditional: ReadonlySet<string>;
  exitExcluded: ReadonlySet<string>;
  exitRequirements: Record<string, string>;
  // 원본이 모든 탈출구에 붙여 둔 스위치 id처럼 조건으로 보지 않을 스위치.
  exitIgnoredSwitches: ReadonlySet<string>;
  // 조건 없는 탈출구의 안내 문구. 키는 exitUnconditional의 이름. 없으면 안내 없음.
  exitNotes?: Record<string, string>;
  // 맵 이동 조건. 키는 이동할 맵의 normalizedName.
  transitConditions: Record<string, string>;
  // 맵 이동 이름을 겹화살표 왼쪽에 둘 트랜짓 id.
  transitLabelLeft: ReadonlySet<string>;
  // 퀘스트 목록에서 뺄 퀘스트(task normalizedName).
  questExcluded: ReadonlySet<string>;
  // 걸어서 못 가는 곳. 없으면 없음(쇼어라인·커스텀 설정 해시가 그대로이도록 선택 항목으로 둔다).
  noWalkAreas?: NoWalkArea[];
  // 목표 id → 그 목표를 하려면 지니고 들어갈 아이템 id. 없으면 없음.
  objectiveCarry?: Record<string, string[]>;
  labels: MapLabel[];
  // 줌을 줄이면 미션 마커를 합치는 랜드마크. 없으면 합치지 않는다.
  landmarks: Landmark[];
  // 게임 좌표(높이 y 포함)의 층.
  floorOf: (p: { x: number; y: number; z: number }) => Floor;
  spawnClusterMeters: number; // PMC 스폰을 이 거리 안끼리 한 지점으로 묶는다
  hasFloors: boolean; // 층 격자(쇼어라인 리조트)가 있는가
};

export const ROUTE_MAPS: Record<string, RouteMap> = {
  shoreline: SHORELINE_ROUTE_MAP,
  customs: CUSTOMS,
  woods: WOODS,
  reserve: RESERVE,
  lighthouse: LIGHTHOUSE,
  interchange: INTERCHANGE,
  factory: FACTORY,
  'ground-zero': GROUND_ZERO,
};

// 맵 데이터 폴더. 앱은 BASE_URL을, 스크립트는 'public/'을 앞에 붙인다.
export function dataDir(id: string): string {
  return `data/${id}/`;
}
