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
