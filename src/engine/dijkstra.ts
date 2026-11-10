import type { CostGrid } from './grid.ts';
import { isLayered, layeredSpace, layerIndex, singleLayer, type LayerCell, type LayeredGrid } from './layered.ts';
import { MinHeap } from './heap.ts';

// dist: 시작 칸에서의 가중 거리(도달 불가는 Infinity). prev: 직전 칸 인덱스(시작 칸은 -1).
export type DistanceField = { dist: Float32Array; prev: Int32Array };

// 8방향. 앞 4개는 직선, 뒤 4개는 대각선.
const DC = [1, -1, 0, 0, 1, 1, -1, -1];
const DR = [0, 0, 1, -1, 1, -1, 1, -1];

// 이동 비용 = 기본 길이(직선 cellSize, 대각선 cellSize·√2) × (출발 cost + 도착 cost) / 20.
// cost 0 칸으로는 못 들어가고, 대각선은 양옆 직선 이웃 두 칸이 모두 통과 가능해야 한다.
// 층 격자 묶음이면 계단 링크로 이어진 칸 사이를 링크 비용으로 오간다. dist·prev는 통합 인덱스(layered.ts)로 읽는다.
// 단일 격자는 층 하나짜리 묶음으로 감싸므로 통합 인덱스 = row * width + col이다.
export function distancesFrom(grid: CostGrid, startCol: number, startRow: number): DistanceField;
export function distancesFrom(lg: LayeredGrid, start: LayerCell): DistanceField;
export function distancesFrom(g: CostGrid | LayeredGrid, a: number | LayerCell, b?: number): DistanceField {
  if (!isLayered(g)) return layeredDistances(singleLayer(g), { layer: 0, col: a as number, row: b! });
  return layeredDistances(g, a as LayerCell);
}

function layeredDistances(lg: LayeredGrid, start: LayerCell): DistanceField {
  const { offsets, total: n, adj } = layeredSpace(lg);
  const dist = new Float32Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const startGrid = lg.layers[start.layer]?.grid;
  if (!startGrid || start.col < 0 || start.row < 0 || start.col >= startGrid.width || start.row >= startGrid.height) {
    return { dist, prev };
  }

  const heap = new MinHeap(4096);
  const startIdx = layerIndex(lg, start, offsets);
  dist[startIdx] = 0;
  heap.push(startIdx, 0);

  while (heap.size > 0) {
    const cur = heap.pop();
    if (done[cur]) continue;
    done[cur] = 1;
    let layer = 0;
    while (cur >= offsets[layer + 1]) layer++;
    const { width, height, cellSize, costs } = lg.layers[layer].grid;
    const off = offsets[layer];
    const local = cur - off;
    const row = (local / width) | 0;
    const col = local - row * width;
    const curCost = costs[local];
    const curDist = dist[cur];
    const straight = cellSize / 20;
    const diagonal = (cellSize * Math.SQRT2) / 20;

    for (let k = 0; k < 8; k++) {
      const nc = col + DC[k];
      const nr = row + DR[k];
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const nextLocal = nr * width + nc;
      const next = off + nextLocal;
      if (done[next]) continue;
      const nextCost = costs[nextLocal];
      if (nextCost === 0) continue;
      let base = straight;
      if (k >= 4) {
        // 모서리 뚫기 금지: (nc,row)와 (col,nr)이 모두 통과 가능해야 한다. 둘 다 격자 안이다.
        if (costs[row * width + nc] === 0 || costs[nr * width + col] === 0) continue;
        base = diagonal;
      }
      const nd = curDist + base * (curCost + nextCost);
      if (nd < dist[next]) {
        dist[next] = nd;
        prev[next] = cur;
        heap.push(next, nd);
      }
    }
    const links = adj.get(cur);
    if (links) {
      for (const [next, cost] of links) {
        if (done[next] || !passable(lg, offsets, next)) continue;
        const nd = curDist + cost;
        if (nd < dist[next]) {
          dist[next] = nd;
          prev[next] = cur;
          heap.push(next, nd);
        }
      }
    }
  }
  return { dist, prev };
}

// 통합 인덱스 칸이 통과 가능한가.
export function passable(lg: LayeredGrid, offsets: Int32Array, idx: number): boolean {
  let layer = 0;
  while (idx >= offsets[layer + 1]) layer++;
  return lg.layers[layer].grid.costs[idx - offsets[layer]] !== 0;
}

// 시작 칸부터 (col,row)까지의 칸 목록. 도달 불가(또는 격자 밖)면 빈 배열.
export function pathTo(field: DistanceField, grid: CostGrid, col: number, row: number): Array<{ col: number; row: number }> {
  const { width, height } = grid;
  if (col < 0 || row < 0 || col >= width || row >= height) return [];
  let idx = row * width + col;
  if (field.dist[idx] === Infinity) return [];
  const path: Array<{ col: number; row: number }> = [];
  while (idx !== -1) {
    const r = (idx / width) | 0;
    path.push({ col: idx - r * width, row: r });
    idx = field.prev[idx];
  }
  return path.reverse();
}

// (col,row)가 고를 수 없는 칸이면 유클리드 거리 maxRadiusCells 이내(경계 포함)의 가장 가까운 고를 수 있는 칸으로 옮긴다.
// 고를 수 있는 칸: 격자 안이고 accept(인덱스)가 참인 칸. accept를 주지 않으면 통과 가능한 칸.
// 거리가 같으면 row가 작은 쪽, 그다음 col이 작은 쪽. 없으면 null. 훑는 범위는 격자 안으로 자르므로 반경이 Infinity여도 끝난다.
// point(칸 단위의 정확한 위치, 칸 (c,r)의 중심 = (c+0.5, r+0.5))를 주면 거리와 반경을 칸 (col,row)의 중심이 아니라
// 그 위치에서 잰다. 벽 칸 위의 지점이 벽 반대편이 아니라 지점이 있는 쪽 칸으로 가게 하려는 것이다.
export function snapToWalkable(
  grid: CostGrid,
  col: number,
  row: number,
  maxRadiusCells: number,
  accept: (idx: number) => boolean = (idx) => grid.costs[idx] !== 0,
  point?: { x: number; y: number },
): { col: number; row: number } | null {
  const { width, height } = grid;
  if (col >= 0 && row >= 0 && col < width && row < height && accept(row * width + col)) return { col, row };
  const [fromCol, fromRow] = point ? [point.x - 0.5, point.y - 0.5] : [col, row];
  const r = Math.floor(maxRadiusCells) + (point ? 1 : 0); // 위치는 칸 중심에서 반 칸까지 벗어난다
  const maxD2 = maxRadiusCells * maxRadiusCells;
  const rowLo = Math.max(0, row - r);
  const rowHi = Math.min(height - 1, row + r);
  const colLo = Math.max(0, col - r);
  const colHi = Math.min(width - 1, col + r);
  let best: { col: number; row: number } | null = null;
  let bestD2 = Infinity;
  // row, col 오름차순으로 훑고 더 가까울 때만 바꾸므로 동점이면 먼저 본 칸이 남는다.
  for (let rr = rowLo; rr <= rowHi; rr++) {
    for (let cc = colLo; cc <= colHi; cc++) {
      const d2 = (cc - fromCol) * (cc - fromCol) + (rr - fromRow) * (rr - fromRow);
      if (d2 > maxD2 || d2 >= bestD2) continue;
      if (!accept(rr * width + cc)) continue;
      best = { col: cc, row: rr };
      bestD2 = d2;
    }
  }
  return best;
}
