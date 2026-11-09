import type { LayerRule } from '../maps/shoreline.ts';

// 행 우선. 인덱스 = row * width + col. 값은 비용 인코딩(0 = 통과 불가, 10/15/20).
export type CostGrid = { width: number; height: number; cellSize: number; costs: Uint8Array };

export type CostGridMeta = {
  mapId: string;
  width: number;
  height: number;
  cellSize: number;
  builtAt: string;
  paintOrder: LayerRule[];
};

// 격자 밖은 0(통과 불가).
export function costAt(grid: CostGrid, col: number, row: number): number {
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.height) return 0;
  return grid.costs[row * grid.width + col];
}

export function parseCostGrid(meta: CostGridMeta, buf: ArrayBuffer): CostGrid {
  const costs = new Uint8Array(buf);
  if (costs.length !== meta.width * meta.height) {
    throw new Error(`격자 크기 불일치: ${costs.length} 바이트, 기대값 ${meta.width * meta.height}`);
  }
  return { width: meta.width, height: meta.height, cellSize: meta.cellSize, costs };
}
