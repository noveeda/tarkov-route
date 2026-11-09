// tests/engine/helpers.ts
import type { CostGrid } from '../../src/engine/grid';

const CELL: Record<string, number> = { '.': 10, '#': 0, f: 15 };

// 문자열 행으로 시험용 격자를 만든다. '.' = 보통, '#' = 막힘, 'f' = 숲. cellSize 1.
export function gridFrom(rows: string[]): CostGrid {
  const width = rows[0].length;
  const height = rows.length;
  const costs = new Uint8Array(width * height);
  rows.forEach((line, row) => {
    for (let col = 0; col < width; col++) costs[row * width + col] = CELL[line[col]];
  });
  return { width, height, cellSize: 1, costs };
}

// 시드 고정 난수. [0, 1) 실수를 돌려준다.
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
