// dist[i][j]: 노드 i→j 거리(도달 불가는 Infinity). start/targets/exits는 행렬 노드 인덱스다.
export type OrderInput = { dist: number[][]; start: number; targets: number[]; exits: number[] };

// order: 도달 가능한 목표의 방문 순서. total: 시작부터 탈출구까지(탈출구가 없으면 마지막 목표까지).
export type OrderResult = { order: number[]; exit: number | null; total: number; unreachable: number[] };

const EXACT_LIMIT = 12;
const EPS = 1e-9;

export function solveOrder(input: OrderInput): OrderResult {
  const { dist, start, targets, exits } = input;
  const reachable = targets.filter((t) => dist[start][t] !== Infinity);
  const unreachable = targets.filter((t) => dist[start][t] === Infinity);

  if (reachable.length === 0) {
    const exit = nearestExit(dist, start, exits);
    return { order: [], exit, total: exit === null ? 0 : dist[start][exit], unreachable };
  }
  if (reachable.length <= EXACT_LIMIT) return { ...heldKarp(dist, start, reachable, exits), unreachable };

  const order = twoOpt(dist, start, nearestNeighbour(dist, start, reachable), exits);
  const exit = nearestExit(dist, order[order.length - 1], exits);
  return { order, exit, total: routeCost(dist, start, order, exits), unreachable };
}

// from에서 가장 가까운 도달 가능 탈출구. 같으면 앞의 것. 없으면 null.
function nearestExit(dist: number[][], from: number, exits: number[]): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (const e of exits) {
    if (dist[from][e] < bestD) {
      best = e;
      bestD = dist[from][e];
    }
  }
  return best;
}

// "시작 → 모든 목표 → 탈출구 하나"의 최소 총합을 순서와 탈출구까지 함께 구한다.
// 마지막 목표에서 갈 수 있는 탈출구가 하나도 없으면 마지막 목표에서 끝나는 최소 순서를 쓴다.
function heldKarp(
  dist: number[][],
  start: number,
  nodes: number[],
  exits: number[],
): { order: number[]; exit: number | null; total: number } {
  const k = nodes.length;
  const full = (1 << k) - 1;
  // dp[mask * k + j]: mask의 목표를 모두 거쳐 nodes[j]에서 끝나는 최소 거리.
  const dp = new Float64Array((full + 1) * k).fill(Infinity);
  const parent = new Int8Array((full + 1) * k).fill(-1);
  for (let j = 0; j < k; j++) dp[(1 << j) * k + j] = dist[start][nodes[j]];

  for (let mask = 1; mask <= full; mask++) {
    for (let j = 0; j < k; j++) {
      const cur = dp[mask * k + j];
      if (!(mask & (1 << j)) || cur === Infinity) continue;
      for (let n = 0; n < k; n++) {
        if (mask & (1 << n)) continue;
        const next = (mask | (1 << n)) * k + n;
        const nd = cur + dist[nodes[j]][nodes[n]];
        if (nd < dp[next]) {
          dp[next] = nd;
          parent[next] = j;
        }
      }
    }
  }

  let bestLast = -1;
  let bestExit: number | null = null;
  let best = Infinity;
  for (let j = 0; j < k; j++) {
    for (const e of exits) {
      const total = dp[full * k + j] + dist[nodes[j]][e];
      if (total < best) {
        best = total;
        bestLast = j;
        bestExit = e;
      }
    }
  }
  if (bestLast === -1) {
    for (let j = 0; j < k; j++) {
      if (bestLast === -1 || dp[full * k + j] < best) {
        best = dp[full * k + j];
        bestLast = j;
      }
    }
  }

  const order: number[] = [];
  let mask = full;
  let j = bestLast;
  while (j !== -1) {
    order.push(nodes[j]);
    const p = parent[mask * k + j];
    mask ^= 1 << j;
    j = p;
  }
  return { order: order.reverse(), exit: bestExit, total: best };
}

// 시작점에서 매번 가장 가까운 미방문 목표로 간다.
function nearestNeighbour(dist: number[][], start: number, nodes: number[]): number[] {
  const left = [...nodes];
  const order: number[] = [];
  let cur = start;
  while (left.length > 0) {
    let bi = 0;
    for (let i = 1; i < left.length; i++) if (dist[cur][left[i]] < dist[cur][left[bi]]) bi = i;
    cur = left[bi];
    order.push(cur);
    left.splice(bi, 1);
  }
  return order;
}

function pathCost(dist: number[][], start: number, order: number[]): number {
  let total = 0;
  let prev = start;
  for (const n of order) {
    total += dist[prev][n];
    prev = n;
  }
  return total;
}

// 2-opt의 목적값: 경로 길이 + 마지막 목표에서 가장 가까운 도달 가능 탈출구까지(없으면 경로 길이만).
function routeCost(dist: number[][], start: number, order: number[], exits: number[]): number {
  const last = order[order.length - 1];
  const exit = nearestExit(dist, last, exits);
  return pathCost(dist, start, order) + (exit === null ? 0 : dist[last][exit]);
}

// 시작점은 고정, 끝은 자유인 열린 경로에 대한 2-opt. 구간을 뒤집어 탈출구까지 포함한 총합이 줄면 받아들인다.
// 행렬이 비대칭일 수 있어 뒤집은 경로 전체를 다시 잰다.
function twoOpt(dist: number[][], start: number, initial: number[], exits: number[]): number[] {
  let order = initial;
  let cost = routeCost(dist, start, order, exits);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const cand = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        const c = routeCost(dist, start, cand, exits);
        if (c < cost - EPS) {
          order = cand;
          cost = c;
          improved = true;
        }
      }
    }
  }
  return order;
}
