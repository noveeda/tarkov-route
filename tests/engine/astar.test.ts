// tests/engine/astar.test.ts
import { astarPath } from '../../src/engine/astar';
import { distancesFrom } from '../../src/engine/dijkstra';
import type { CostGrid } from '../../src/engine/grid';
import { gridFrom, mulberry32 } from './helpers';

type Cell = { col: number; row: number };

// cells가 from에서 to까지 한 칸씩 규칙대로 이어지는지 확인하고, 칸을 따라 더한 비용을 돌려준다.
function walkCost(grid: CostGrid, cells: Cell[], from: Cell, to: Cell): number {
  const at = (c: Cell) => grid.costs[c.row * grid.width + c.col];
  expect(cells[0]).toEqual(from);
  expect(cells[cells.length - 1]).toEqual(to);
  let sum = 0;
  for (let i = 1; i < cells.length; i++) {
    const a = cells[i - 1];
    const b = cells[i];
    const dc = b.col - a.col;
    const dr = b.row - a.row;
    expect(Math.max(Math.abs(dc), Math.abs(dr))).toBe(1);
    expect(at(b)).toBeGreaterThan(0);
    let base = grid.cellSize;
    if (dc !== 0 && dr !== 0) {
      expect(at({ col: b.col, row: a.row })).toBeGreaterThan(0);
      expect(at({ col: a.col, row: b.row })).toBeGreaterThan(0);
      base = grid.cellSize * Math.SQRT2;
    }
    sum += (base * (at(a) + at(b))) / 20;
  }
  return sum;
}

test('벽을 돌아가는 비용이 다익스트라와 같다', () => {
  const g = gridFrom(['..#..', '..#..', '.....']);
  const from = { col: 0, row: 0 };
  const to = { col: 4, row: 0 };
  const r = astarPath(g, from, to)!;
  expect(r.cost).toBeCloseTo(4 + 2 * Math.SQRT2);
  expect(walkCost(g, r.cells, from, to)).toBeCloseTo(r.cost);
});

test('숲은 1.5배', () => {
  const g = gridFrom(['.ff']);
  const r = astarPath(g, { col: 0, row: 0 }, { col: 2, row: 0 })!;
  expect(r.cost).toBeCloseTo(1.25 + 1.5);
  expect(r.cells).toEqual([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }]);
});

test('대각선 모서리 뚫기 금지면 도달 불가', () => {
  const g = gridFrom(['.#', '#.']);
  expect(astarPath(g, { col: 0, row: 0 }, { col: 1, row: 1 })).toBeNull();
});

test('막힌 칸으로는 갈 수 없다', () => {
  const g = gridFrom(['..#']);
  expect(astarPath(g, { col: 0, row: 0 }, { col: 2, row: 0 })).toBeNull();
});

test('출발과 도착이 같으면 비용 0, 칸 하나', () => {
  const g = gridFrom(['...']);
  expect(astarPath(g, { col: 1, row: 0 }, { col: 1, row: 0 })).toEqual({ cost: 0, cells: [{ col: 1, row: 0 }] });
});

test('cellSize가 비용과 휴리스틱에 곱해진다', () => {
  const g = { ...gridFrom(['....', '.##.', '....']), cellSize: 2 };
  const r = astarPath(g, { col: 0, row: 1 }, { col: 3, row: 1 })!;
  const d = distancesFrom(g, 0, 1).dist[1 * 4 + 3];
  expect(r.cost).toBeCloseTo(d, 4);
  expect(walkCost(g, r.cells, { col: 0, row: 1 }, { col: 3, row: 1 })).toBeCloseTo(r.cost);
});

test('무작위 격자 20개에서 다익스트라와 비용이 같다', () => {
  const rand = mulberry32(20261110);
  const W = 9;
  const H = 7;
  let reachable = 0;
  let unreachable = 0;
  for (let gi = 0; gi < 20; gi++) {
    const rows: string[] = [];
    for (let r = 0; r < H; r++) {
      let line = '';
      for (let c = 0; c < W; c++) {
        const x = rand();
        line += x < 0.25 ? '#' : x < 0.5 ? 'f' : '.';
      }
      rows.push(line);
    }
    const g = gridFrom(rows);
    for (let p = 0; p < 30; p++) {
      const a = Math.floor(rand() * W * H);
      const b = Math.floor(rand() * W * H);
      const from = { col: a % W, row: Math.floor(a / W) };
      const to = { col: b % W, row: Math.floor(b / W) };
      const expected = distancesFrom(g, from.col, from.row).dist[b];
      const r = astarPath(g, from, to);
      if (expected === Infinity) {
        expect(r).toBeNull();
        unreachable++;
      } else {
        expect(r).not.toBeNull();
        expect(Math.abs(r!.cost - expected)).toBeLessThan(1e-4);
        expect(Math.abs(walkCost(g, r!.cells, from, to) - r!.cost)).toBeLessThan(1e-9);
        reachable++;
      }
    }
  }
  // 두 갈래를 모두 실제로 시험했는지 확인한다.
  expect(reachable).toBeGreaterThan(50);
  expect(unreachable).toBeGreaterThan(50);
});
