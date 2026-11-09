// tests/engine/dijkstra.test.ts
import type { CostGrid } from '../../src/engine/grid';
import { distancesFrom, pathTo } from '../../src/engine/dijkstra';

const CELL: Record<string, number> = { '.': 10, '#': 0, f: 15 };

function gridFrom(rows: string[]): CostGrid {
  const width = rows[0].length;
  const height = rows.length;
  const costs = new Uint8Array(width * height);
  rows.forEach((line, row) => {
    for (let col = 0; col < width; col++) costs[row * width + col] = CELL[line[col]];
  });
  return { width, height, cellSize: 1, costs };
}

test('빈 격자에서 직선 거리', () => {
  const g = gridFrom(['.....']);
  expect(distancesFrom(g, 0, 0).dist[4]).toBeCloseTo(4);
});
test('벽을 돌아가면 직선보다 멀다', () => {
  const g = gridFrom(['..#..', '..#..', '.....']);
  const d = distancesFrom(g, 0, 0).dist[4];          // (4,0)
  expect(d).toBeGreaterThan(4);
  // (0,0)→(1,1)→(1,2)→(2,2)→(3,2)→(4,1)→(4,0): 벽 옆 대각선은 모서리 규칙으로 막혀 직선 4번 + 대각선 2번
  expect(d).toBeCloseTo(4 + 2 * Math.SQRT2);
});
test('대각선 모서리 뚫기 금지', () => {
  const g = gridFrom(['.#', '#.']);
  expect(distancesFrom(g, 0, 0).dist[3]).toBe(Infinity);
});
test('숲은 1.5배', () => {
  const g = gridFrom(['.ff']);
  expect(distancesFrom(g, 0, 0).dist[2]).toBeCloseTo(1.25 + 1.5);
});
test('경로 복원', () => {
  const g = gridFrom(['...']);
  const f = distancesFrom(g, 0, 0);
  expect(pathTo(f, g, 2, 0)).toEqual([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }]);
});
test('도달 불가면 빈 경로', () => {
  const g = gridFrom(['.#.']);
  expect(pathTo(distancesFrom(g, 0, 0), g, 2, 0)).toEqual([]);
});
