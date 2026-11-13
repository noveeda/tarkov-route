import { passable } from './dijkstra.ts';
import type { CostGrid } from './grid.ts';
import {
  fromLayerIndex,
  isLayered,
  layeredSpace,
  layerIndex,
  singleLayer,
  toGlobalCell,
  type LayerCell,
  type LayeredGrid,
} from './layered.ts';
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
// 비용 = 기본 길이(cellSize 또는 cellSize·√2) × (출발 cost + 도착 cost) / 20. 층 격자 묶음이면 계단 링크도 건넌다.
// 휴리스틱은 층을 무시한 평면 옥타일 거리 × cellSize × heuristicWeight(layered.ts). 최소 칸 비용이 10이라
// 한 걸음 비용이 기본 길이 이상이고, 링크 끝점의 평면 거리 × 가중치 ≤ 링크 비용이므로 일관적이다.
// 그래서 확정 집합(closed)을 써도 최적이다. 도달 불가거나 격자 밖이면 null.
export function astarPath(grid: CostGrid, from: Cell, to: Cell): { cost: number; cells: Cell[] } | null;
export function astarPath(lg: LayeredGrid, from: LayerCell, to: LayerCell): { cost: number; cells: LayerCell[] } | null;
export function astarPath(
  g: CostGrid | LayeredGrid,
  from: Cell | LayerCell,
  to: Cell | LayerCell,
): { cost: number; cells: Array<Cell | LayerCell> } | null {
  if (isLayered(g)) return layeredAstar(g, from as LayerCell, to as LayerCell);
  const path = layeredAstar(singleLayer(g), { layer: 0, col: from.col, row: from.row }, { layer: 0, col: to.col, row: to.row });
  return path && { cost: path.cost, cells: path.cells.map(({ col, row }) => ({ col, row })) };
}

function layeredAstar(lg: LayeredGrid, from: LayerCell, to: LayerCell): { cost: number; cells: LayerCell[] } | null {
  const inside = (c: LayerCell) => {
    const grid = lg.layers[c.layer]?.grid;
    return !!grid && c.col >= 0 && c.row >= 0 && c.col < grid.width && c.row < grid.height;
  };
  if (!inside(from) || !inside(to)) return null;
  if (from.layer === to.layer && from.col === to.col && from.row === to.row) return { cost: 0, cells: [{ ...from }] };
  const { offsets, total, adj, heuristicWeight } = layeredSpace(lg);
  const goal = layerIndex(lg, to, offsets);
  if (lg.layers[to.layer].grid.costs[goal - offsets[to.layer]] === 0) return null;

  const s = scratchFor(total);
  const { g, prev, stamp, closed, gen } = s;
  const heap = new MinHeap(4096);

  const cellSize = lg.layers[0].grid.cellSize;
  const hs = cellSize * heuristicWeight;
  const diagExtra = (Math.SQRT2 - 2) * hs;
  const goalGlobal = toGlobalCell(lg, to);
  const tc = goalGlobal.col;
  const tr = goalGlobal.row;
  // 지상 격자 기준 칸 (col,row)에서의 휴리스틱.
  const h = (col: number, row: number) => {
    const dx = col > tc ? col - tc : tc - col;
    const dy = row > tr ? row - tr : tr - row;
    return hs * (dx + dy) + diagExtra * (dx < dy ? dx : dy);
  };

  const start = layerIndex(lg, from, offsets);
  g[start] = 0;
  prev[start] = -1;
  stamp[start] = gen;
  const fromGlobal = toGlobalCell(lg, from);
  heap.push(start, h(fromGlobal.col, fromGlobal.row));

  const relax = (next: number, ng: number, cur: number, gc: number, gr: number) => {
    if (stamp[next] !== gen || ng < g[next]) {
      stamp[next] = gen;
      g[next] = ng;
      prev[next] = cur;
      heap.push(next, ng + h(gc, gr));
    }
  };

  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen;
    if (cur === goal) break;
    let layer = 0;
    while (cur >= offsets[layer + 1]) layer++;
    const { grid, originCol, originRow } = lg.layers[layer];
    const { width, height, costs } = grid;
    const off = offsets[layer];
    const local = cur - off;
    const row = (local / width) | 0;
    const col = local - row * width;
    const curCost = costs[local];
    const curG = g[cur];
    const straight = grid.cellSize / 20;
    const diagonal = (grid.cellSize * Math.SQRT2) / 20;

    for (let k = 0; k < 8; k++) {
      const nc = col + DC[k];
      const nr = row + DR[k];
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const nextLocal = nr * width + nc;
      const next = off + nextLocal;
      if (closed[next] === gen) continue;
      const nextCost = costs[nextLocal];
      if (nextCost === 0) continue;
      let base = straight;
      if (k >= 4) {
        if (costs[row * width + nc] === 0 || costs[nr * width + col] === 0) continue;
        base = diagonal;
      }
      relax(next, curG + base * (curCost + nextCost), cur, nc + originCol, nr + originRow);
    }
    const links = adj.get(cur);
    if (links) {
      for (const [next, cost] of links) {
        if (closed[next] === gen || !passable(lg, offsets, next)) continue;
        const c = fromLayerIndex(lg, next, offsets);
        const gc = toGlobalCell(lg, c);
        relax(next, curG + cost, cur, gc.col, gc.row);
      }
    }
  }

  if (closed[goal] !== gen) return null;
  const cells: LayerCell[] = [];
  for (let idx = goal; idx !== -1; idx = prev[idx]) cells.push(fromLayerIndex(lg, idx, offsets));
  cells.reverse();
  return { cost: g[goal], cells };
}
