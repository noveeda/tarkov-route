// dist(i, j): 노드 i→j 거리(도달 불가는 Infinity). 행렬을 복사하지 않도록 함수로 받는다.
// start/groups/exits는 행렬 노드 인덱스다. groups[g]는 목표 g의 후보 노드들이고, 그중 하나만 방문하면 된다.
export type GroupedOrderInput = { dist: (i: number, j: number) => number; start: number; groups: number[][]; exits: number[] };

// visits: 방문 순서. group은 groups의 인덱스, node는 그 그룹에서 고른 후보.
// total: 시작부터 탈출구까지(탈출구가 없으면 마지막 방문까지). unreachableGroups: 후보가 하나도 도달 가능하지 않은 그룹.
export type GroupedOrderResult = {
  visits: Array<{ group: number; node: number }>;
  exit: number | null;
  total: number;
  unreachableGroups: number[];
};

const EXACT_LIMIT = 12;
const EPS = 1e-9;

// 도달 가능한 그룹의 후보를 한 줄로 편 문제. 후보 c는 cands[c]번 노드이고 그룹 cg[c](로컬 인덱스)에 속한다.
type Problem = {
  k: number; // 도달 가능한 그룹 수
  m: number; // 후보 수
  cands: number[];
  cg: number[];
  byGroup: number[][]; // 로컬 그룹 → 후보 인덱스들
  fromStart: Float64Array; // [c]
  between: Float64Array; // [a * m + b]
  exitCost: Float64Array; // [c]: c에서 가장 가까운 도달 가능 탈출구까지(없으면 Infinity)
  exitOf: Int32Array; // [c]: 그 탈출구 노드(없으면 -1)
};

export function solveGroupedOrder(input: GroupedOrderInput): GroupedOrderResult {
  const { dist, start, groups, exits } = input;

  // 시작점에서 못 가는 후보는 버리고, 남는 후보가 없는 그룹은 도달 불가로 뺀다.
  const groupIds: number[] = []; // 로컬 그룹 → 원래 그룹 인덱스
  const unreachableGroups: number[] = [];
  const cands: number[] = [];
  const cg: number[] = [];
  const byGroup: number[][] = [];
  groups.forEach((group, g) => {
    const ok = group.filter((n) => dist(start, n) !== Infinity);
    if (ok.length === 0) {
      unreachableGroups.push(g);
      return;
    }
    const local = groupIds.length;
    groupIds.push(g);
    byGroup.push(ok.map((n) => {
      cands.push(n);
      cg.push(local);
      return cands.length - 1;
    }));
  });

  if (groupIds.length === 0) {
    const [exit, d] = nearestExit(dist, start, exits);
    return { visits: [], exit: exit === -1 ? null : exit, total: exit === -1 ? 0 : d, unreachableGroups };
  }

  const p = buildProblem(dist, start, exits, cands, cg, byGroup);
  const { path, exit, total } = p.k <= EXACT_LIMIT ? heldKarp(p) : approximate(p);
  const visits = path.map((c) => ({ group: groupIds[p.cg[c]], node: p.cands[c] }));
  return { visits, exit: exit === -1 ? null : exit, total, unreachableGroups };
}

// from에서 가장 가까운 도달 가능 탈출구와 그 거리. 같으면 앞의 것. 없으면 [-1, Infinity].
function nearestExit(dist: (i: number, j: number) => number, from: number, exits: number[]): [number, number] {
  let best = -1;
  let bestD = Infinity;
  for (const e of exits) {
    const d = dist(from, e);
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return [best, bestD];
}

function buildProblem(
  dist: (i: number, j: number) => number,
  start: number,
  exits: number[],
  cands: number[],
  cg: number[],
  byGroup: number[][],
): Problem {
  const m = cands.length;
  const fromStart = new Float64Array(m);
  const between = new Float64Array(m * m);
  const exitCost = new Float64Array(m);
  const exitOf = new Int32Array(m);
  for (let a = 0; a < m; a++) {
    fromStart[a] = dist(start, cands[a]);
    for (let b = 0; b < m; b++) between[a * m + b] = dist(cands[a], cands[b]);
    const [e, d] = nearestExit(dist, cands[a], exits);
    exitOf[a] = e;
    exitCost[a] = d;
  }
  return { k: byGroup.length, m, cands, cg, byGroup, fromStart, between, exitCost, exitOf };
}

type Solved = { path: number[]; exit: number; total: number };

// 마지막 후보 c까지의 비용 end[c]에 탈출구를 붙여 끝을 고른다.
// 탈출구로 끝낼 수 있는 후보가 있으면 "끝 비용 + 가장 가까운 탈출구"의 최소를, 하나도 없으면 탈출구 없이 끝 비용의 최소를 쓴다.
function pickEnd(p: Problem, ends: number[], end: (c: number) => number): { last: number; exit: number; total: number } {
  let last = -1;
  let best = Infinity;
  for (const c of ends) {
    const t = end(c) + p.exitCost[c];
    if (t < best) {
      best = t;
      last = c;
    }
  }
  if (last !== -1) return { last, exit: p.exitOf[last], total: best };
  for (const c of ends) {
    if (last === -1 || end(c) < best) {
      best = end(c);
      last = c;
    }
  }
  return { last, exit: -1, total: best };
}

// 상태 (방문한 그룹 집합, 마지막 후보). "시작 → 그룹마다 후보 하나 → 탈출구 하나"의 최소 총합을 구한다.
function heldKarp(p: Problem): Solved {
  const { k, m, cg, byGroup, fromStart, between } = p;
  const full = (1 << k) - 1;
  // dp[mask * m + c]: mask의 그룹을 모두 거쳐 후보 c에서 끝나는 최소 거리. c의 그룹은 mask에 들어 있다.
  const dp = new Float64Array((full + 1) * m).fill(Infinity);
  const parent = new Int32Array((full + 1) * m).fill(-1);
  for (let c = 0; c < m; c++) dp[(1 << cg[c]) * m + c] = fromStart[c];

  for (let mask = 1; mask <= full; mask++) {
    for (let c = 0; c < m; c++) {
      const cur = dp[mask * m + c];
      if (!(mask & (1 << cg[c])) || cur === Infinity) continue;
      for (let g = 0; g < k; g++) {
        if (mask & (1 << g)) continue;
        const base = (mask | (1 << g)) * m;
        for (const n of byGroup[g]) {
          const nd = cur + between[c * m + n];
          if (nd < dp[base + n]) {
            dp[base + n] = nd;
            parent[base + n] = c;
          }
        }
      }
    }
  }

  const all = Array.from({ length: m }, (_, c) => c);
  const { last, exit, total } = pickEnd(p, all, (c) => dp[full * m + c]);

  const path: number[] = [];
  let mask = full;
  let c = last;
  while (c !== -1) {
    path.push(c);
    const prev = parent[mask * m + c];
    mask ^= 1 << cg[c];
    c = prev;
  }
  return { path: path.reverse(), exit, total };
}

// 고정된 그룹 순서에서 층마다 후보 하나와 마지막 탈출구를 동적 계획으로 고른 최소 총합.
function layered(p: Problem, order: number[]): Solved {
  const { m, byGroup, fromStart, between } = p;
  const cost = new Float64Array(m).fill(Infinity);
  const parent = new Int32Array(m).fill(-1);
  for (const c of byGroup[order[0]]) cost[c] = fromStart[c];
  for (let i = 1; i < order.length; i++) {
    for (const n of byGroup[order[i]]) {
      for (const c of byGroup[order[i - 1]]) {
        const nd = cost[c] + between[c * m + n];
        if (nd < cost[n]) {
          cost[n] = nd;
          parent[n] = c;
        }
      }
    }
  }
  const { last, exit, total } = pickEnd(p, byGroup[order[order.length - 1]], (c) => cost[c]);
  const path: number[] = [];
  for (let c = last; c !== -1; c = parent[c]) path.push(c);
  return { path: path.reverse(), exit, total };
}

// 13개 이상: 그룹 순서를 최근접 이웃으로 만들고, 순서 비용(layered)으로 개선한다.
// 2-opt를 더 줄지 않을 때까지 돌린 뒤 Or-opt 한 바퀴를 돌고, Or-opt도 못 줄이면 멈춘다.
// 첫 단계가 "최근접 이웃 + 2-opt" 그대로라서 결과는 그보다 나빠지지 않는다.
function approximate(p: Problem): Solved {
  let order = nearestNeighbour(p);
  let cost = layered(p, order).total;
  const tryOrder = (cand: number[]): boolean => {
    const c = layered(p, cand).total;
    if (c < cost - EPS) {
      order = cand;
      cost = c;
      return true;
    }
    return false;
  };
  // 2-opt: 구간 [i, j]를 뒤집는다.
  const twoOptPass = (): boolean => {
    let improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        if (tryOrder([...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)])) improved = true;
      }
    }
    return improved;
  };
  // Or-opt: 그룹 하나를 빼서 다른 모든 자리에 넣어 본다.
  const orOptPass = (): boolean => {
    let improved = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = 0; j < order.length; j++) {
        if (i === j) continue;
        const rest = order.filter((_, x) => x !== i);
        if (tryOrder([...rest.slice(0, j), order[i], ...rest.slice(j)])) improved = true;
      }
    }
    return improved;
  };
  do {
    while (twoOptPass());
  } while (orOptPass());
  return layered(p, order);
}

// 시작점에서 매번 가장 가까운 미방문 그룹(그 그룹 후보 중 최솟값)의 그 후보로 간다. 그룹 순서를 돌려준다.
function nearestNeighbour(p: Problem): number[] {
  const { k, m, byGroup, fromStart, between } = p;
  const visited = new Uint8Array(k);
  const order: number[] = [];
  let cur = -1; // -1 = 시작점
  for (let step = 0; step < k; step++) {
    let bestG = -1;
    let bestC = -1;
    let bestD = Infinity;
    for (let g = 0; g < k; g++) {
      if (visited[g]) continue;
      for (const c of byGroup[g]) {
        const d = cur === -1 ? fromStart[c] : between[cur * m + c];
        if (bestG === -1 || d < bestD) {
          bestG = g;
          bestC = c;
          bestD = d;
        }
      }
    }
    visited[bestG] = 1;
    order.push(bestG);
    cur = bestC;
  }
  return order;
}
