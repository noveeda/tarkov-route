// tests/engine/order.test.ts
import { solveGroupedOrder, type GroupedOrderResult } from '../../src/engine/order';

// 시드 고정 난수. [0, 1) 실수를 돌려준다.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 평면 위 점들의 유클리드 거리 행렬.
function euclid(pts: number[][]): number[][] {
  return pts.map(([ax, ay]) => pts.map(([bx, by]) => Math.hypot(ax - bx, ay - by)));
}

// 평면 위 무작위 점 n개의 유클리드 거리 행렬.
function randomMatrix(rand: () => number, n: number): number[][] {
  return euclid(Array.from({ length: n }, () => [rand() * 100, rand() * 100]));
}

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((head, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [head, ...rest]),
  );
}

// 각 목표를 후보 1개짜리 그룹으로.
const singletons = (targets: number[]): number[][] => targets.map((t) => [t]);
const fn = (m: number[][]) => (i: number, j: number) => m[i][j];

// 시작 → order → exit(있으면) 순서로 더한 총합.
function routeCost(dist: number[][], start: number, order: number[], exit: number | null): number {
  const seq = exit === null ? [start, ...order] : [start, ...order, exit];
  let total = 0;
  for (let i = 1; i < seq.length; i++) total += dist[seq[i - 1]][seq[i]];
  return total;
}

const nodes = (r: GroupedOrderResult) => r.visits.map((v) => v.node);

// 노드 0 시작, 그룹 k개(후보 1~maxC개), 탈출구 3개를 평면 위 무작위 점으로 만든다.
function groupedInstance(seed: number, k: number, maxC: number): { dist: number[][]; groups: number[][]; exits: number[] } {
  const rand = mulberry32(seed);
  const groups: number[][] = [];
  let next = 1;
  for (let g = 0; g < k; g++) {
    const size = 1 + Math.floor(rand() * maxC);
    groups.push(Array.from({ length: size }, () => next++));
  }
  const exits = [next, next + 1, next + 2];
  return { dist: randomMatrix(rand, next + 3), groups, exits };
}

// 고정된 그룹 순서에서 후보와 탈출구를 고른 최소 총합(층별 동적 계획).
function orderCost(dist: number[][], groups: number[][], exits: number[], order: number[]): number {
  let cost = new Map(groups[order[0]].map((c) => [c, dist[0][c]]));
  for (let i = 1; i < order.length; i++) {
    const prev = [...cost];
    cost = new Map(groups[order[i]].map((n) => [n, Math.min(...prev.map(([c, d]) => d + dist[c][n]))]));
  }
  return Math.min(...[...cost].flatMap(([c, d]) => exits.map((e) => d + dist[c][e])));
}

// 비교 기준: 최근접 이웃 + 2-opt만 쓴 총합(Or-opt 없음).
function plainTwoOptTotal(dist: number[][], groups: number[][], exits: number[]): number {
  const left = groups.map((_, g) => g);
  let order: number[] = [];
  let cur = 0;
  while (left.length > 0) {
    let bi = 0;
    let bc = -1;
    let bd = Infinity;
    left.forEach((g, i) => {
      for (const c of groups[g]) {
        if (dist[cur][c] < bd) {
          bi = i;
          bc = c;
          bd = dist[cur][c];
        }
      }
    });
    order.push(left[bi]);
    left.splice(bi, 1);
    cur = bc;
  }
  let cost = orderCost(dist, groups, exits, order);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const cand = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        const c = orderCost(dist, groups, exits, cand);
        if (c < cost - 1e-9) {
          order = cand;
          cost = c;
          improved = true;
        }
      }
    }
  }
  return cost;
}

// 그룹마다 후보 하나를 고르는 정확한 최적(후보 단위 Held-Karp). 시작은 노드 0.
function exactTotal(dist: number[][], groups: number[][], exits: number[]): number {
  const k = groups.length;
  const cands = groups.flatMap((g, gi) => g.map((node) => ({ node, gi })));
  const m = cands.length;
  const full = (1 << k) - 1;
  const dp = new Float64Array((full + 1) * m).fill(Infinity);
  cands.forEach((c, i) => {
    dp[(1 << c.gi) * m + i] = dist[0][c.node];
  });
  for (let mask = 1; mask <= full; mask++) {
    for (let i = 0; i < m; i++) {
      const cur = dp[mask * m + i];
      if (cur === Infinity) continue;
      for (let j = 0; j < m; j++) {
        if (mask & (1 << cands[j].gi)) continue;
        const idx = (mask | (1 << cands[j].gi)) * m + j;
        dp[idx] = Math.min(dp[idx], cur + dist[cands[i].node][cands[j].node]);
      }
    }
  }
  let best = Infinity;
  cands.forEach((c, i) => {
    for (const e of exits) best = Math.min(best, dp[full * m + i] + dist[c.node][e]);
  });
  return best;
}

// visits의 group과 node가 groups와 맞는지, 그룹마다 한 번씩인지.
function expectConsistent(r: GroupedOrderResult, groups: number[][]): void {
  for (const v of r.visits) expect(groups[v.group]).toContain(v.node);
  const visited = r.visits.map((v) => v.group);
  expect(new Set(visited).size).toBe(visited.length);
}

test('Held-Karp는 완전 탐색과 같은 총합', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const dist = randomMatrix(mulberry32(seed), 8);
    const targets = [1, 2, 3, 4, 5];
    const exits = [6, 7];
    let best = Infinity;
    for (const perm of permutations(targets)) {
      for (const e of exits) best = Math.min(best, routeCost(dist, 0, perm, e));
    }
    const groups = singletons(targets);
    const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups, exits });
    expect(Math.abs(r.total - best)).toBeLessThan(1e-9);
    expect(routeCost(dist, 0, nodes(r), r.exit)).toBeCloseTo(r.total, 9);
    expect([...nodes(r)].sort((a, b) => a - b)).toEqual(targets);
    expectConsistent(r, groups);
  }
});
test('도달 불가 목표는 빼고 나머지로 계산', () => {
  const I = Infinity;
  const dist = [[0, 1, I, 5], [1, 0, I, 4], [I, I, 0, I], [5, 4, I, 0]];
  expect(solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1], [2]], exits: [3] }))
    .toEqual({ visits: [{ group: 0, node: 1 }], exit: 3, total: 5, unreachableGroups: [1] });
});
test('탈출구에 못 가면 exit null', () => {
  const I = Infinity;
  const dist = [[0, 2, I], [2, 0, I], [I, I, 0]];
  expect(solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1]], exits: [2] }))
    .toEqual({ visits: [{ group: 0, node: 1 }], exit: null, total: 2, unreachableGroups: [] });
});
test('탈출구는 끝 지점 포함 총합으로 고른다', () => {
  // 0→1→2 뒤에는 가까운 탈출구가 없지만(10), 0→2→1 뒤에는 탈출구 4가 1m
  const dist = [
    [0, 1, 1, 9, 9],
    [1, 0, 1, 10, 1],
    [1, 1, 0, 10, 10],
    [9, 10, 10, 0, 5],
    [9, 1, 10, 5, 0],
  ];
  expect(solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1], [2]], exits: [3, 4] }))
    .toEqual({ visits: [{ group: 1, node: 2 }, { group: 0, node: 1 }], exit: 4, total: 3, unreachableGroups: [] });
});
test('목표 20개는 근사 해로 1초 안에 끝나고 모든 목표를 방문', () => {
  // 평면 위 무작위 점 21개 + 탈출구 3개의 유클리드 거리 행렬
  const dist = randomMatrix(mulberry32(42), 24);
  const targets = Array.from({ length: 20 }, (_, i) => i + 1);
  const exits = [21, 22, 23];
  const t0 = performance.now();
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups: singletons(targets), exits });
  const elapsed = performance.now() - t0;
  expect(elapsed).toBeLessThan(1000);
  expect([...nodes(r)].sort((a, b) => a - b)).toEqual(targets);
  expect(r.unreachableGroups).toEqual([]);
  expect(exits).toContain(r.exit);
  expect(routeCost(dist, 0, nodes(r), r.exit)).toBeCloseTo(r.total, 9);
});
test('도달 가능한 목표가 없으면 시작점에서 가장 가까운 탈출구', () => {
  const I = Infinity;
  const dist = [[0, I, 5, 3], [I, 0, I, I], [5, I, 0, 2], [3, I, 2, 0]];
  expect(solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1]], exits: [2, 3] }))
    .toEqual({ visits: [], exit: 3, total: 3, unreachableGroups: [0] });
  expect(solveGroupedOrder({ dist: fn([[0, I], [I, 0]]), start: 0, groups: [[1]], exits: [] }))
    .toEqual({ visits: [], exit: null, total: 0, unreachableGroups: [0] });
});
test('근사 해도 탈출구까지 포함한 총합으로 순서를 고친다', () => {
  // 직선 위: 시작 0, 목표 −1..−4와 1..9(13개), 탈출구 −4.5. 동쪽 끝까지 갔다가 서쪽 탈출구로 가는 22.5가 최적.
  const xs = [0, -1, -2, -3, -4, 1, 2, 3, 4, 5, 6, 7, 8, 9, -4.5];
  const dist = xs.map((a) => xs.map((b) => Math.abs(a - b)));
  const targets = Array.from({ length: 13 }, (_, i) => i + 1);
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups: singletons(targets), exits: [14] });
  expect(r.total).toBeCloseTo(22.5);
  expect(r.exit).toBe(14);
});
test('목표 14개 중 2개가 도달 불가면 남은 12개는 정확한 해', () => {
  // 노드 0 시작, 1~12 목표, 13 탈출구는 1~9 정수 대칭 무작위 비용(시드 2). 14, 15는 어디서도 못 가는 목표.
  // 이 12개의 최적 총합 26은 별도 완전 탐색(분기 한정)으로 확인했다. 근사 해는 같은 배치에서 27이 나온다.
  const rand = mulberry32(2);
  const I = Infinity;
  const dist = Array.from({ length: 16 }, (_, i) => Array.from({ length: 16 }, (_, j) => (i === j ? 0 : I)));
  for (let i = 0; i < 14; i++) {
    for (let j = i + 1; j < 14; j++) dist[i][j] = dist[j][i] = 1 + Math.floor(rand() * 9);
  }
  const targets = [1, 2, 3, 4, 5, 6, 14, 7, 8, 9, 10, 11, 12, 15];
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups: singletons(targets), exits: [13] });
  expect(r.total).toBe(26);
  expect(r.exit).toBe(13);
  expect(r.unreachableGroups).toEqual([6, 13]); // 그룹 인덱스: 14는 6번째, 15는 13번째
  expect([...nodes(r)].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(routeCost(dist, 0, nodes(r), r.exit)).toBe(26);
  // visits의 group은 입력 groups의 인덱스이고 그 목록에 node가 있다. visits와 unreachableGroups가 그룹마다 정확히 한 번씩 덮는다.
  const groups = singletons(targets);
  for (const v of r.visits) {
    expect(Number.isInteger(v.group) && v.group >= 0 && v.group < groups.length).toBe(true);
    expect(groups[v.group]).toContain(v.node);
  }
  const covered = [...r.visits.map((v) => v.group), ...r.unreachableGroups].sort((a, b) => a - b);
  expect(covered).toEqual(groups.map((_, g) => g));
});

test('후보 선택을 포함한 Held-Karp는 완전 탐색과 같은 총합', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rand = mulberry32(seed);
    // 노드 0 시작, 그룹 4개(후보 1~3개), 탈출구 2개.
    const groups: number[][] = [];
    let next = 1;
    for (let g = 0; g < 4; g++) {
      const size = 1 + Math.floor(rand() * 3);
      groups.push(Array.from({ length: size }, () => next++));
    }
    const exits = [next, next + 1];
    const dist = randomMatrix(rand, next + 2);

    let best = Infinity;
    const choose = (order: number[], depth: number, picked: number[]): void => {
      if (depth === order.length) {
        for (const e of exits) best = Math.min(best, routeCost(dist, 0, picked, e));
        return;
      }
      for (const c of groups[order[depth]]) choose(order, depth + 1, [...picked, c]);
    };
    for (const perm of permutations([0, 1, 2, 3])) choose(perm, 0, []);

    const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups, exits });
    expect(Math.abs(r.total - best)).toBeLessThan(1e-9);
    expect(r.visits).toHaveLength(4);
    expectConsistent(r, groups);
    expect(exits).toContain(r.exit);
    expect(routeCost(dist, 0, nodes(r), r.exit)).toBeCloseTo(r.total, 9);
  }
});
test('후보 중 가까운 쪽을 골라 총합을 줄인다', () => {
  // 직선 위: 시작 0, 그룹 A 후보 {−10, 2}, 그룹 B 후보 {3}, 탈출구 {4}. 0→2→3→4 = 4.
  const xs = [0, -10, 2, 3, 4];
  const dist = xs.map((a) => xs.map((b) => Math.abs(a - b)));
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1, 2], [3]], exits: [4] });
  expect(r.total).toBe(4);
  expect(r.exit).toBe(4);
  expect(r.visits).toEqual([{ group: 0, node: 2 }, { group: 1, node: 3 }]);
});
test('근사 해에서도 후보를 고른다', () => {
  // 시작 (0,0), 그룹 i(1..13)의 후보는 직선 위 (i,0)과 멀리 떨어진 (i,50). 탈출구 (14,0).
  const pts: number[][] = [[0, 0]];
  const groups: number[][] = [];
  const onLine = new Set<number>();
  for (let i = 1; i <= 13; i++) {
    // 멀리 있는 후보를 앞에 둬서 순서에 기대지 않게 한다.
    groups.push([pts.length, pts.length + 1]);
    pts.push([i, 50], [i, 0]);
    onLine.add(pts.length - 1);
  }
  const exit = pts.length;
  pts.push([14, 0]);
  const dist = euclid(pts);
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups, exits: [exit] });
  expect(r.visits).toHaveLength(13);
  expectConsistent(r, groups);
  for (const n of nodes(r)) expect(onLine.has(n)).toBe(true);
  expect(r.exit).toBe(exit);
  expect(r.total).toBeCloseTo(14, 9);
});
test('도달 가능한 그룹이 0개면 visits는 비고 가장 가까운 탈출구로', () => {
  const I = Infinity;
  // 0 시작, 1·2는 못 가는 후보(같은 그룹), 3·4 탈출구.
  const dist = [
    [0, I, I, 7, 4],
    [I, 0, 1, I, I],
    [I, 1, 0, I, I],
    [7, I, I, 0, 3],
    [4, I, I, 3, 0],
  ];
  expect(solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1, 2]], exits: [3, 4] }))
    .toEqual({ visits: [], exit: 4, total: 4, unreachableGroups: [0] });
});
test('그룹 안에서 시작점에서 못 가는 후보는 버린다', () => {
  const I = Infinity;
  // 후보 1은 시작점에서 못 가고, 후보 2는 5 거리. 그룹은 도달 가능으로 남고 후보 2를 고른다.
  const dist = [
    [0, I, 5, 9],
    [I, 0, I, 0],
    [5, I, 0, 4],
    [9, 0, 4, 0],
  ];
  expect(solveGroupedOrder({ dist: fn(dist), start: 0, groups: [[1, 2]], exits: [3] }))
    .toEqual({ visits: [{ group: 0, node: 2 }], exit: 3, total: 9, unreachableGroups: [] });
});
test('그룹 12개 × 후보 3개는 정확한 해로 1초 안에 끝난다', () => {
  const dist = randomMatrix(mulberry32(7), 1 + 36 + 3);
  const groups = Array.from({ length: 12 }, (_, g) => [1 + g * 3, 2 + g * 3, 3 + g * 3]);
  const exits = [37, 38, 39];
  const t0 = performance.now();
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups, exits });
  const elapsed = performance.now() - t0;
  expect(elapsed).toBeLessThan(1000);
  expect(r.visits).toHaveLength(12);
  expectConsistent(r, groups);
  expect(exits).toContain(r.exit);
  expect(routeCost(dist, 0, nodes(r), r.exit)).toBeCloseTo(r.total, 9);
});
test('근사 해는 Or-opt로 최근접 이웃 + 2-opt보다 나빠지지 않고 정확한 최적의 5% 안', () => {
  // 시드 3, 그룹 13개(후보 1~3개), 탈출구 3개. 2-opt만 쓰면 최적보다 약 16% 길다.
  const { dist, groups, exits } = groupedInstance(3, 13, 3);
  const exact = exactTotal(dist, groups, exits);
  const plain = plainTwoOptTotal(dist, groups, exits);
  expect(plain).toBeGreaterThan(exact * 1.05); // 이 배치가 2-opt만으로는 부족한 경우임을 확인
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups, exits });
  expect(r.visits).toHaveLength(13);
  expectConsistent(r, groups);
  expect(r.total).toBeLessThanOrEqual(plain + 1e-9);
  expect(r.total).toBeLessThanOrEqual(exact * 1.05);
  expect(routeCost(dist, 0, nodes(r), r.exit)).toBeCloseTo(r.total, 9);
});
test('근사 해는 시작점에 가까운 함정 후보를 고르지 않는다', () => {
  // 직선 위: 시작 0, 그룹 0의 후보는 함정 −1(시작점에서 가장 가깝다)과 14, 그룹 1~12는 2..13, 탈출구 15.
  // 최적은 0→2→…→13→14→15 = 15. 함정을 고르면 최선이 1 + 3 + 11 + 2 = 17이다.
  const xs = [0, -1, 14, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15];
  const dist = xs.map((a) => xs.map((b) => Math.abs(a - b)));
  const groups = [[1, 2], ...Array.from({ length: 12 }, (_, i) => [3 + i])];
  const r = solveGroupedOrder({ dist: fn(dist), start: 0, groups, exits: [15] });
  expect(r.visits).toHaveLength(13);
  expectConsistent(r, groups);
  expect(nodes(r)).not.toContain(1);
  expect(r.visits.find((v) => v.group === 0)?.node).toBe(2);
  expect(r.total).toBe(15);
  expect(r.exit).toBe(15);
});
