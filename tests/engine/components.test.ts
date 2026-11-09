// tests/engine/components.test.ts
import { walkableComponents } from '../../src/engine/components';
import { distancesFrom } from '../../src/engine/dijkstra';
import type { CostGrid } from '../../src/engine/grid';
import { gridFrom } from './helpers';

test('막힌 칸은 -1, 이어진 칸은 같은 번호', () => {
  const { labels } = walkableComponents(gridFrom(['..#.', '..#.', '##..']));
  expect(Array.from(labels)).toEqual([0, 0, -1, 1, 0, 0, -1, 1, -1, -1, 1, 1]);
});
test('대각선으로만 닿고 양옆이 막혔으면 다른 덩어리', () => {
  const { labels } = walkableComponents(gridFrom(['.#', '#.']));
  expect(labels[0]).not.toBe(-1);
  expect(labels[3]).not.toBe(-1);
  expect(labels[0]).not.toBe(labels[3]);
});
test('largest는 가장 큰 덩어리, 크기가 같으면 먼저 나온 덩어리', () => {
  expect(walkableComponents(gridFrom(['.#...'])).largest).toBe(1);
  expect(walkableComponents(gridFrom(['..#..'])).largest).toBe(0);
  expect(walkableComponents(gridFrom(['###'])).largest).toBe(-1);
});
test('같은 격자 객체에는 같은 결과를 다시 쓴다', () => {
  const g = gridFrom(['..#..']);
  expect(walkableComponents(g)).toBe(walkableComponents(g));
});
test('같은 번호 ⇔ 다익스트라로 서로 닿음 (무작위 격자)', () => {
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x80000000;
  };
  for (let trial = 0; trial < 20; trial++) {
    const width = 9;
    const height = 7;
    const costs = new Uint8Array(width * height);
    for (let i = 0; i < costs.length; i++) costs[i] = rand() < 0.4 ? 0 : 10;
    const g: CostGrid = { width, height, cellSize: 1, costs };
    const { labels } = walkableComponents(g);
    for (let a = 0; a < costs.length; a++) {
      if (costs[a] === 0) continue;
      const { dist } = distancesFrom(g, a % width, (a / width) | 0);
      for (let b = 0; b < costs.length; b++) {
        if (costs[b] === 0) continue;
        expect(labels[a] === labels[b]).toBe(dist[b] !== Infinity);
      }
    }
  }
});
