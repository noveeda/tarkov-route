import { passable } from './dijkstra.ts';
import type { CostGrid } from './grid.ts';
import { isLayered, layeredSpace, singleLayer, type LayeredGrid } from './layered.ts';

// labels: 칸마다 덩어리 번호(막힌 칸은 -1). 번호는 행 우선으로 훑으며 처음 만난 순서다.
// largest: 칸이 가장 많은 덩어리 번호(같으면 번호가 작은 쪽). 통과 가능한 칸이 없으면 -1.
export type Components = { labels: Int32Array; largest: number };

const cache = new WeakMap<CostGrid | LayeredGrid, Components>();

// 다익스트라와 같은 연결 규칙으로 통과 가능한 칸을 덩어리로 나눈다. 격자(또는 묶음) 객체마다 한 번만 계산한다.
// 다익스트라의 대각선 이동은 양옆 직선 이웃 두 칸이 모두 통과 가능할 때만 되므로, 그 대각선은 언제나
// 직선 두 번으로도 갈 수 있다. 그래서 직선 4방향만 따라가도 다익스트라로 서로 닿는 칸끼리 같은 덩어리가 된다.
// 층 격자 묶음이면 계단 링크도 따라간다. labels는 통합 인덱스(layered.ts)로 읽는다.
export function walkableComponents(g: CostGrid | LayeredGrid): Components {
  const hit = cache.get(g);
  if (hit) return hit;

  const lg = isLayered(g) ? g : singleLayer(g);
  const { offsets, total: n, adj } = layeredSpace(lg);
  const labels = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let largest = -1;
  let largestSize = 0;
  let next = 0;

  for (let seed = 0; seed < n; seed++) {
    if (labels[seed] !== -1 || !passable(lg, offsets, seed)) continue;
    const id = next++;
    labels[seed] = id;
    queue[0] = seed;
    let head = 0;
    let tail = 1;
    const visit = (idx: number) => {
      if (labels[idx] === -1 && passable(lg, offsets, idx)) {
        labels[idx] = id;
        queue[tail++] = idx;
      }
    };
    while (head < tail) {
      const cur = queue[head++];
      let layer = 0;
      while (cur >= offsets[layer + 1]) layer++;
      const { width, height } = lg.layers[layer].grid;
      const local = cur - offsets[layer];
      const row = (local / width) | 0;
      const col = local - row * width;
      if (col > 0) visit(cur - 1);
      if (col < width - 1) visit(cur + 1);
      if (row > 0) visit(cur - width);
      if (row < height - 1) visit(cur + width);
      for (const [to] of adj.get(cur) ?? []) visit(to);
    }
    if (tail > largestSize) {
      largestSize = tail;
      largest = id;
    }
  }

  const result = { labels, largest };
  cache.set(g, result);
  return result;
}
