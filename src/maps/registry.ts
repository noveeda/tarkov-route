import type { Bounds, MapProjection } from '../engine/coords.ts';
import { MAP_ENTRIES } from './registry-data.ts';

// 지도 층(나중에 층 바꾸기에 쓴다). 지금은 기본 층만 보인다.
export type MapLayer = {
  name: string;
  svgLayer?: string;
  tilePath?: string;
  show: boolean;
  extents: { height: [number, number]; bounds?: Bounds[] }[];
};

// 지명 라벨. position은 게임 [x, z] (세 번째 값이 있으면 높이 y). size는 글자 크기 %, rotation은 글자 기울기(도).
// top·bottom은 라벨이 속한 높이 범위다(어느 층에 보일지 정한다).
export type PlaceLabel = {
  text: string;
  position: [number, number] | [number, number, number];
  size?: number;
  rotation?: number;
  top?: number;
  bottom?: number;
};

export type MapEntry = MapProjection & {
  id: string; // tarkov.dev normalizedName
  label: string; // 지도 선택 목록의 한국어 이름
  name: string; // 영어 이름(브라우저 탭 제목)
  svgSource?: string; // 원본 SVG 주소. build:maps가 받아 svgUrl에 둔다.
  svgUrl?: string;
  svgLayer?: string; // 기본 층 SVG 그룹 id
  tileUrl?: string; // SVG가 없는 맵(랩)의 타일 주소. 보기 전용.
  tileSize?: number;
  minZoom: number; // tarkov-dev 확대 단계(타일 맵에서 그대로 쓴다)
  maxZoom: number;
  heightRange?: [number, number]; // 기본 층의 높이 범위
  routable: boolean; // 비용 격자를 만들 SVG가 있는가
  layers: MapLayer[];
  labels: PlaceLabel[];
};

export const MAPS: readonly MapEntry[] = MAP_ENTRIES;
export const DEFAULT_MAP_ID = 'shoreline';

export function findMap(id: string | null | undefined): MapEntry | undefined {
  return MAPS.find((m) => m.id === id);
}

// tarkov-dev(src/pages/map/index.jsx)가 층을 고르지 않은 기본 화면에서 이 라벨을 보이는지.
// markerIsOnActiveLayer를 옮겼다: 숨은 층의 범위(bounds가 있는 extent)에 높이까지 통째로 들어가면 숨기고,
// 아니면 기본 층(heightRange, bounds)에 걸칠 때 보인다. 기본으로 켜지는 층(show)은 켜지 않는다.
export function isOnBaseLevel(map: MapEntry, label: PlaceLabel): boolean {
  const [x, z] = label.position;
  const base = map.heightRange ?? [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
  let y = (base[1] - base[0]) / 2 + base[0];
  if (label.position.length > 2) y = label.position[2]!;
  else if (label.top !== undefined && label.bottom !== undefined) y = (label.top - label.bottom) / 2 + label.bottom;
  // 원본은 `options.top || position.y`라서 0도 없는 값으로 본다.
  const top = (label.top ?? 1000) || y;
  const bottom = (label.bottom ?? -1000) || y;

  const contains = (b: Bounds) =>
    Math.min(b[0][1], b[1][1]) <= z && z <= Math.max(b[0][1], b[1][1]) &&
    Math.min(b[0][0], b[1][0]) <= x && x <= Math.max(b[0][0], b[1][0]);
  const onLayer = (extents: MapLayer['extents']): 'full' | 'partial' | false => {
    for (const e of extents) {
      if (!(top >= e.height[0] && bottom < e.height[1])) continue;
      const type = bottom >= e.height[0] && top <= e.height[1] ? 'full' : 'partial';
      if (!e.bounds) return type;
      if (e.bounds.some(contains)) return type;
    }
    return false;
  };

  for (const layer of map.layers) {
    if (layer.extents.some((e) => e.bounds) && onLayer(layer.extents) === 'full') return false;
  }
  return onLayer([{ height: base, bounds: [map.bounds] }]) !== false;
}
