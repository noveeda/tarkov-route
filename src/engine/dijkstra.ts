import type { CostGrid } from './grid';
import { MinHeap } from './heap';

// dist: 시작 칸에서의 가중 거리(도달 불가는 Infinity). prev: 직전 칸 인덱스(시작 칸은 -1).
export type DistanceField = { dist: Float32Array; prev: Int32Array };

// 8방향. 앞 4개는 직선, 뒤 4개는 대각선.
const DC = [1, -1, 0, 0, 1, 1, -1, -1];
const DR = [0, 0, 1, -1, 1, -1, 1, -1];

// 이동 비용 = 기본 길이(직선 cellSize, 대각선 cellSize·√2) × (출발 cost + 도착 cost) / 20.
// cost 0 칸으로는 못 들어가고, 대각선은 양옆 직선 이웃 두 칸이 모두 통과 가능해야 한다.
export function distancesFrom(grid: CostGrid, startCol: number, startRow: number): DistanceField {
  const { width, height, cellSize, costs } = grid;
  const n = width * height;
  const dist = new Float32Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  if (startCol < 0 || startRow < 0 || startCol >= width || startRow >= height) return { dist, prev };

  const straight = cellSize / 20;
  const diagonal = (cellSize * Math.SQRT2) / 20;
  const heap = new MinHeap(4096);
  const start = startRow * width + startCol;
  dist[start] = 0;
  heap.push(start, 0);

  while (heap.size > 0) {
    const cur = heap.pop();
    if (done[cur]) continue;
    done[cur] = 1;
    const row = (cur / width) | 0;
    const col = cur - row * width;
    const curCost = costs[cur];
    const curDist = dist[cur];

    for (let k = 0; k < 8; k++) {
      const nc = col + DC[k];
      const nr = row + DR[k];
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const next = nr * width + nc;
      if (done[next]) continue;
      const nextCost = costs[next];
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
  }
  return { dist, prev };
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
