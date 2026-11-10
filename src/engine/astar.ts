import type { CostGrid } from './grid.ts';
import { MinHeap } from './heap.ts';

type Cell = { col: number; row: number };

// 8방향. 앞 4개는 직선, 뒤 4개는 대각선(dijkstra.ts와 같은 순서).
const DC = [1, -1, 0, 0, 1, 1, -1, -1];
const DR = [0, 0, 1, -1, 1, -1, 1, -1];

// 탐색 공간은 격자 크기가 같으면 재사용한다. stamp가 이번 호출의 gen과 같은 칸만 g·prev가 유효하고,
// closed가 gen과 같으면 확정된 칸이다. 그래서 호출마다 배열을 채우지 않아도 된다.
type Scratch = { n: number; g: Float64Array; prev: Int32Array; stamp: Uint32Array; closed: Uint32Array; gen: number };
let scratch: Scratch | null = null;

function scratchFor(n: number): Scratch {
  if (!scratch || scratch.n !== n) {
    scratch = {
      n,
      g: new Float64Array(n),
      prev: new Int32Array(n),
      stamp: new Uint32Array(n),
      closed: new Uint32Array(n),
      gen: 0,
    };
  }
  scratch.gen++;
  return scratch;
}

// from에서 to까지의 최소 비용 경로. 이동 규칙과 비용은 distancesFrom과 같다:
// 8방향, cost 0 칸으로는 못 들어가고, 대각선은 양옆 직선 이웃이 모두 통과 가능해야 하며,
// 비용 = 기본 길이(cellSize 또는 cellSize·√2) × (출발 cost + 도착 cost) / 20.
// 휴리스틱은 옥타일 거리 × cellSize. 최소 칸 비용이 10이라 한 걸음 비용이 기본 길이 이상이므로 일관적이고,
// 확정 집합(closed)을 써도 최적이다. 도달 불가거나 격자 밖이면 null.
export function astarPath(grid: CostGrid, from: Cell, to: Cell): { cost: number; cells: Cell[] } | null {
  const { width, height, cellSize, costs } = grid;
  const inside = (c: Cell) => c.col >= 0 && c.row >= 0 && c.col < width && c.row < height;
  if (!inside(from) || !inside(to)) return null;
  if (from.col === to.col && from.row === to.row) return { cost: 0, cells: [{ col: from.col, row: from.row }] };
  const goal = to.row * width + to.col;
  if (costs[goal] === 0) return null;

  const s = scratchFor(width * height);
  const { g, prev, stamp, closed, gen } = s;
  const heap = new MinHeap(4096);

  const straight = cellSize / 20;
  const diagonal = (cellSize * Math.SQRT2) / 20;
  const diagExtra = (Math.SQRT2 - 2) * cellSize;
  const tc = to.col;
  const tr = to.row;
  const h = (col: number, row: number) => {
    const dx = col > tc ? col - tc : tc - col;
    const dy = row > tr ? row - tr : tr - row;
    return cellSize * (dx + dy) + diagExtra * (dx < dy ? dx : dy);
  };

  const start = from.row * width + from.col;
  g[start] = 0;
  prev[start] = -1;
  stamp[start] = gen;
  heap.push(start, h(from.col, from.row));

  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen;
    if (cur === goal) break;
    const row = (cur / width) | 0;
    const col = cur - row * width;
    const curCost = costs[cur];
    const curG = g[cur];

    for (let k = 0; k < 8; k++) {
      const nc = col + DC[k];
      const nr = row + DR[k];
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const next = nr * width + nc;
      if (closed[next] === gen) continue;
      const nextCost = costs[next];
      if (nextCost === 0) continue;
      let base = straight;
      if (k >= 4) {
        if (costs[row * width + nc] === 0 || costs[nr * width + col] === 0) continue;
        base = diagonal;
      }
      const ng = curG + base * (curCost + nextCost);
      if (stamp[next] !== gen || ng < g[next]) {
        stamp[next] = gen;
        g[next] = ng;
        prev[next] = cur;
        heap.push(next, ng + h(nc, nr));
      }
    }
  }

  if (closed[goal] !== gen) return null;
  const cells: Cell[] = [];
  for (let idx = goal; idx !== -1; idx = prev[idx]) {
    const r = (idx / width) | 0;
    cells.push({ col: idx - r * width, row: r });
  }
  cells.reverse();
  return { cost: g[goal], cells };
}
