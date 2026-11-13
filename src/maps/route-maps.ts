import type { Floor } from '../data/types.ts';
import type { MapProjection } from '../engine/coords.ts';
import { CUSTOMS } from './customs.ts';
import type { Landmark } from './shoreline-resort.ts';
import { SHORELINE_ROUTE_MAP } from './shoreline.ts';
import { STREETS_OF_TARKOV } from './streets-of-tarkov.ts';

// 퀘스트 루트를 짤 수 있는 맵의 설정. 빌드 스크립트(--map <id>)와 앱이 같은 표를 쓴다.

// 좌표 변환 값(tarkov.dev)과 지도 그림. viewBox는 지도 그림을 늘여 놓는 평면 크기(m)이고 비용 격자의 크기다.
export type MapConfig = MapProjection & {
  id: string;
  svgUrl: string;
  viewBox: { width: number; height: number };
};

// cost: 0 = 통과 불가, 10 = 보통, 15 = 숲, 20 = 건물
export type LayerRule = { ids: string[]; cost: 0 | 10 | 15 | 20; strokeWidth?: number };

// 지도 지명 라벨. 위치는 게임 x, z. kind: major = 큰 지역, area = 일반 지역, sub = 건물.
// 지상 격자의 건물 외벽·출입구(src/engine/groundWalls.ts). path: 벽 파일(리조트와 같은 형식, 1층의 exterior·entrances만 씀).
// closedPaintOrder: 출입구가 하나라도 있을 때 쓰는 칠하기 순서(건물 덩어리 0, 실내만 20). massLayers: 외벽 고리를 뽑는 건물 덩어리 레이어.
export type GroundWalls = { path: string; closedPaintOrder: LayerRule[]; massLayers: LayerRule[] };

// ?edit=walls 편집 도구가 지상 벽 파일을 읽고 쓰는 개발 서버 주소(scripts/vite-walls-plugin.ts).
export function groundWallsEndpoint(id: string): string {
  return `/__ground-walls/${id}`;
}

export type MapLabel = { x: number; z: number; text: string; kind: 'major' | 'area' | 'sub' };

export type RouteMap = {
  id: string; // tarkov.dev normalizedName
  config: MapConfig;
  rawSvg: string; // 비용 격자를 만드는 원본 SVG(data/raw/…)
  // 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
  paintOrder: LayerRule[];
  // 탈출구 조건 표. 키는 탈출구 원본 name. 원본의 PMC 탈출구는 셋 중 하나에 있어야 한다(build:quests가 확인).
  exitUnconditional: ReadonlySet<string>;
  exitExcluded: ReadonlySet<string>;
  exitRequirements: Record<string, string>;
  // 원본이 모든 탈출구에 붙여 둔 스위치 id처럼 조건으로 보지 않을 스위치.
  exitIgnoredSwitches: ReadonlySet<string>;
  // 맵 이동 조건. 키는 이동할 맵의 normalizedName.
  transitConditions: Record<string, string>;
  // 맵 이동 이름을 겹화살표 왼쪽에 둘 트랜짓 id.
  transitLabelLeft: ReadonlySet<string>;
  // 퀘스트 목록에서 뺄 퀘스트(task normalizedName).
  questExcluded: ReadonlySet<string>;
  labels: MapLabel[];
  // 줌을 줄이면 미션 마커를 합치는 랜드마크. 없으면 합치지 않는다.
  landmarks: Landmark[];
  // 게임 좌표(높이 y 포함)의 층.
  floorOf: (p: { x: number; y: number; z: number }) => Floor;
  spawnClusterMeters: number; // PMC 스폰을 이 거리 안끼리 한 지점으로 묶는다
  hasFloors: boolean; // 층 격자(쇼어라인 리조트)가 있는가
  groundWalls?: GroundWalls; // 지상 격자의 건물 외벽·출입구(스트리트). 없으면 칠하기 순서 그대로
};

export const ROUTE_MAPS: Record<string, RouteMap> = {
  shoreline: SHORELINE_ROUTE_MAP,
  customs: CUSTOMS,
  'streets-of-tarkov': STREETS_OF_TARKOV,
};

// 맵 데이터 폴더. 앱은 BASE_URL을, 스크립트는 'public/'을 앞에 붙인다.
export function dataDir(id: string): string {
  return `data/${id}/`;
}
