// tests/engine/layeredPath.test.ts — 층 격자 묶음 위의 다익스트라·A*·연결 지역
import { astarPath } from '../../src/engine/astar';
import { walkableComponents } from '../../src/engine/components';
import { distancesFrom } from '../../src/engine/dijkstra';
import { layerIndex, type LayerLink, type LayeredGrid } from '../../src/engine/layered';
import { gridFrom, mulberry32 } from './helpers';

// 0번 층(지상) 7×3, 1번 층(2층) 3×3을 원점 (2,0)에 둔다. 계단은 지상 (3,1) ↔ 2층 (1,1).
function toy(links: LayerLink[] = [{ a: { layer: 0, col: 3, row: 1 }, b: { layer: 1, col: 1, row: 1 }, cost: 2, stair: 's' }]): LayeredGrid {
  return {
    layers: [
      { key: '1', grid: gridFrom(['.......', '.......', '.......']), originCol: 0, originRow: 0 },
      { key: '2', grid: gridFrom(['...', '...', '...']), originCol: 2, originRow: 0 },
    ],
    links,
  };
}

test('계단을 거치는 최단 거리 = 평면 거리 + 링크 비용', () => {
  const lg = toy();
  const { dist } = distancesFrom(lg, { layer: 0, col: 0, row: 1 });
  // 지상 (0,1) → (3,1) 3m, 계단 2, 2층 (1,1) → (2,1) 1m
  expect(dist[layerIndex(lg, { layer: 1, col: 2, row: 1 })]).toBeCloseTo(6, 5);
  expect(dist[layerIndex(lg, { layer: 0, col: 6, row: 1 })]).toBeCloseTo(6, 5);
});
test('링크가 없으면 다른 층은 도달 불가', () => {
  const lg = toy([]);
  const { dist } = distancesFrom(lg, { layer: 0, col: 0, row: 1 });
  expect(dist[layerIndex(lg, { layer: 1, col: 1, row: 1 })]).toBe(Infinity);
  expect(astarPath(lg, { layer: 0, col: 0, row: 1 }, { layer: 1, col: 1, row: 1 })).toBeNull();
});
test('A* 경로 칸에 층이 붙고, 계단 링크를 건넌다', () => {
  const lg = toy();
  const path = astarPath(lg, { layer: 0, col: 0, row: 1 }, { layer: 1, col: 2, row: 1 })!;
  expect(path.cost).toBeCloseTo(6, 5);
  expect(path.cells[0]).toEqual({ layer: 0, col: 0, row: 1 });
  expect(path.cells.at(-1)).toEqual({ layer: 1, col: 2, row: 1 });
  const k = path.cells.findIndex((c) => c.layer === 1);
  expect(path.cells[k - 1]).toEqual({ layer: 0, col: 3, row: 1 });
  expect(path.cells[k]).toEqual({ layer: 1, col: 1, row: 1 });
});
test('연결 지역은 계단으로 층을 넘는다', () => {
  const lg = toy();
  const { labels } = walkableComponents(lg);
  expect(labels[layerIndex(lg, { layer: 1, col: 0, row: 0 })]).toBe(labels[0]);
  const apart = toy([]);
  const c = walkableComponents(apart);
  expect(c.labels[layerIndex(apart, { layer: 1, col: 0, row: 0 })]).not.toBe(c.labels[0]);
  expect(c.largest).toBe(c.labels[0]);
});
test('무작위 층 격자에서 A*와 다익스트라 비용이 같다(어긋난 계단 끝점 포함)', () => {
  const rand = mulberry32(7);
  for (let t = 0; t < 30; t++) {
    const rows = (w: number, h: number) =>
      Array.from({ length: h }, () => Array.from({ length: w }, () => (rand() < 0.25 ? '#' : rand() < 0.2 ? 'f' : '.')).join(''));
    const lg: LayeredGrid = {
      layers: [
        { key: '1', grid: gridFrom(rows(14, 10)), originCol: 0, originRow: 0 },
        { key: '2', grid: gridFrom(rows(8, 6)), originCol: 3, originRow: 2 },
        { key: '3', grid: gridFrom(rows(8, 6)), originCol: 3, originRow: 2 },
      ],
      links: [],
    };
    // 끝점을 평면으로 최대 3칸 어긋나게 잇는다(링크 비용 2보다 먼 이동).
    for (let k = 0; k < 4; k++) {
      const up = 1 + Math.floor(rand() * 2);
      const b = { layer: up, col: Math.floor(rand() * 8), row: Math.floor(rand() * 6) };
      const a = up === 1 ? { layer: 0, col: b.col + 3 + Math.floor(rand() * 4) - 1, row: b.row + 2 } : { layer: 1, col: Math.min(7, b.col + 2), row: b.row };
      for (const c of [a, b]) lg.layers[c.layer].grid.costs[c.row * lg.layers[c.layer].grid.width + c.col] = 10;
      lg.links.push({ a, b, cost: 2, stair: `s${k}` });
    }
    const from = { layer: 0, col: 0, row: 0 };
    lg.layers[0].grid.costs[0] = 10;
    const field = distancesFrom(lg, from);
    for (let layer = 0; layer < 3; layer++) {
      const g = lg.layers[layer].grid;
      for (let row = 0; row < g.height; row++) {
        for (let col = 0; col < g.width; col++) {
          const d = field.dist[layerIndex(lg, { layer, col, row })];
          const p = astarPath(lg, from, { layer, col, row });
          if (d === Infinity) expect(p).toBeNull();
          else expect(p!.cost).toBeCloseTo(d, 3);
        }
      }
    }
  }
});
