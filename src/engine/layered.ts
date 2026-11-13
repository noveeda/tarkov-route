import { parseCostGrid, type CostGrid } from './grid.ts';

// 층 키: 지하(U), 1층(지상), 2층, 3층.
export type FloorKey = 'U' | '1' | '2' | '3';

// 층 격자 묶음의 한 칸. col·row는 그 층 격자 안의 칸 번호다(지상 격자 기준 칸 = col + originCol).
export type LayerCell = { layer: number; col: number; row: number };

// 계단 링크: 위아래로 이웃한 두 층의 계단 칸을 잇는 간선. stair는 계단 id(예: 'W-outer').
export type LayerLink = { a: LayerCell; b: LayerCell; cost: number; stair: string };

// 0번 층은 지상 격자(1층, origin 0,0). 나머지 층은 리조트 범위만 잘라 둔 격자다.
export type LayeredGrid = {
  layers: Array<{ key: FloorKey; grid: CostGrid; originCol: number; originRow: number }>;
  links: LayerLink[];
};

// floors.json. 층 격자 파일(.bin)은 file로 따로 받는다. file이 null인 층은 지상 격자(cost-grid.bin)다.
export type FloorsMeta = {
  mapId: string;
  builtAt: string;
  cellSize: number;
  layers: Array<{ key: FloorKey; file: string | null; originCol: number; originRow: number; width: number; height: number }>;
  // 계단마다 층별 칸(지상 격자 기준 [col, row])과 중심(SVG 좌표). 디버그 화면과 도면 창 표시용.
  stairs: Array<{
    id: string;
    label: string;
    cells: Partial<Record<FloorKey, Array<[number, number]>>>;
    centers: Partial<Record<FloorKey, { sx: number; sy: number }>>;
  }>;
  links: LayerLink[];
  // 리조트 1층 출입구의 가운데 점(SVG 좌표)과 번호(편집 도구의 번호와 같다). 지도 표시용. 구버전 floors.json에는 없다.
  entrances?: Array<{ n: number; sx: number; sy: number }>;
  // 층별 벽 상태(src/maps/shoreline-resort-walls.json). 'draft' 층은 벽이 격자에 없어 층 안 경로가 대략이다.
  walls: Record<FloorKey, 'draft' | 'auto' | 'reviewed'>;
};

// 층 격자 묶음을 만든다. files는 층 파일 이름 → 내용이다.
export function parseLayeredGrid(meta: FloorsMeta, ground: CostGrid, files: Record<string, ArrayBuffer>): LayeredGrid {
  const layers = meta.layers.map((l) => {
    if (l.file === null) return { key: l.key, grid: ground, originCol: 0, originRow: 0 };
    const buf = files[l.file];
    if (!buf) throw new Error(`층 격자 파일이 없습니다: ${l.file}`);
    const grid = parseCostGrid({ mapId: meta.mapId, width: l.width, height: l.height, cellSize: meta.cellSize, builtAt: meta.builtAt, paintOrder: [] }, buf);
    return { key: l.key, grid, originCol: l.originCol, originRow: l.originRow };
  });
  return { layers, links: meta.links };
}

// 층 칸 → 지상 격자 기준 칸.
export function toGlobalCell(lg: LayeredGrid, c: LayerCell): { col: number; row: number } {
  const l = lg.layers[c.layer];
  return { col: c.col + l.originCol, row: c.row + l.originRow };
}

// 단일 격자를 층 하나짜리 묶음으로 감싼다. 통합 인덱스 = row * width + col(기존과 같음).
export function singleLayer(grid: CostGrid): LayeredGrid {
  return { layers: [{ key: '1', grid, originCol: 0, originRow: 0 }], links: [] };
}

export function isLayered(g: CostGrid | LayeredGrid): g is LayeredGrid {
  return 'layers' in g;
}

// 통합 인덱스 공간: 층 k의 칸 (col,row) = offsets[k] + row * width + col. total = 모든 층 칸 수.
// adj: 통합 인덱스 → 계단 링크로 이어진 [통합 인덱스, 비용] 목록(양방향).
// heuristicWeight: A* 휴리스틱(평면 옥타일 거리)에 곱할 값. 링크 끝점이 평면으로 비용보다 멀리 떨어져 있으면
// 그만큼 줄여 일관성을 지킨다(끝점이 같은 칸이면 1).
export type LayeredSpace = { offsets: Int32Array; total: number; adj: Map<number, Array<[number, number]>>; heuristicWeight: number };

const spaces = new WeakMap<LayeredGrid, LayeredSpace>();

export function layeredSpace(lg: LayeredGrid): LayeredSpace {
  const hit = spaces.get(lg);
  if (hit) return hit;
  const offsets = new Int32Array(lg.layers.length + 1);
  lg.layers.forEach((l, i) => (offsets[i + 1] = offsets[i] + l.grid.width * l.grid.height));
  const adj = new Map<number, Array<[number, number]>>();
  const add = (from: number, to: number, cost: number) => {
    const list = adj.get(from);
    if (list) list.push([to, cost]);
    else adj.set(from, [[to, cost]]);
  };
  let heuristicWeight = 1;
  for (const link of lg.links) {
    const [a, b] = [layerIndex(lg, link.a, offsets), layerIndex(lg, link.b, offsets)];
    add(a, b, link.cost);
    add(b, a, link.cost);
    const [ga, gb] = [toGlobalCell(lg, link.a), toGlobalCell(lg, link.b)];
    const dx = Math.abs(ga.col - gb.col);
    const dy = Math.abs(ga.row - gb.row);
    const planar = lg.layers[0].grid.cellSize * (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy));
    if (planar > link.cost) heuristicWeight = Math.min(heuristicWeight, link.cost / planar);
  }
  const space = { offsets, total: offsets[lg.layers.length], adj, heuristicWeight };
  spaces.set(lg, space);
  return space;
}

// 층 칸 → 통합 인덱스.
export function layerIndex(lg: LayeredGrid, c: LayerCell, offsets: Int32Array = layeredSpace(lg).offsets): number {
  return offsets[c.layer] + c.row * lg.layers[c.layer].grid.width + c.col;
}

// 통합 인덱스 → 층 칸.
export function fromLayerIndex(lg: LayeredGrid, idx: number, offsets: Int32Array = layeredSpace(lg).offsets): LayerCell {
  let layer = 0;
  while (idx >= offsets[layer + 1]) layer++;
  const { width } = lg.layers[layer].grid;
  const local = idx - offsets[layer];
  const row = (local / width) | 0;
  return { layer, col: local - row * width, row };
}
