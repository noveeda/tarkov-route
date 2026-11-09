// tests/engine/order.test.ts
import { solveOrder } from '../../src/engine/order';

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

// 평면 위 무작위 점 n개의 유클리드 거리 행렬.
function randomMatrix(rand: () => number, n: number): number[][] {
  const pts = Array.from({ length: n }, () => [rand() * 100, rand() * 100]);
  return pts.map(([ax, ay]) => pts.map(([bx, by]) => Math.hypot(ax - bx, ay - by)));
}

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((head, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [head, ...rest]),
  );
}

// 시작 → order → exit(있으면) 순서로 더한 총합.
function routeCost(dist: number[][], start: number, order: number[], exit: number | null): number {
  const seq = exit === null ? [start, ...order] : [start, ...order, exit];
  let total = 0;
  for (let i = 1; i < seq.length; i++) total += dist[seq[i - 1]][seq[i]];
  return total;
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
    const r = solveOrder({ dist, start: 0, targets, exits });
    expect(Math.abs(r.total - best)).toBeLessThan(1e-9);
    expect(routeCost(dist, 0, r.order, r.exit)).toBeCloseTo(r.total, 9);
    expect([...r.order].sort((a, b) => a - b)).toEqual(targets);
  }
});
test('도달 불가 목표는 빼고 나머지로 계산', () => {
  const I = Infinity;
  const dist = [[0, 1, I, 5], [1, 0, I, 4], [I, I, 0, I], [5, 4, I, 0]];
  expect(solveOrder({ dist, start: 0, targets: [1, 2], exits: [3] }))
    .toEqual({ order: [1], exit: 3, total: 5, unreachable: [2] });
});
test('탈출구에 못 가면 exit null', () => {
  const I = Infinity;
  const dist = [[0, 2, I], [2, 0, I], [I, I, 0]];
  expect(solveOrder({ dist, start: 0, targets: [1], exits: [2] }))
    .toEqual({ order: [1], exit: null, total: 2, unreachable: [] });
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
  expect(solveOrder({ dist, start: 0, targets: [1, 2], exits: [3, 4] }))
    .toEqual({ order: [2, 1], exit: 4, total: 3, unreachable: [] });
});
test('목표 20개는 근사 해로 1초 안에 끝나고 모든 목표를 방문', () => {
  // 평면 위 무작위 점 21개 + 탈출구 3개의 유클리드 거리 행렬
  const dist = randomMatrix(mulberry32(42), 24);
  const targets = Array.from({ length: 20 }, (_, i) => i + 1);
  const exits = [21, 22, 23];
  const t0 = performance.now();
  const r = solveOrder({ dist, start: 0, targets, exits });
  const elapsed = performance.now() - t0;
  expect(elapsed).toBeLessThan(1000);
  expect([...r.order].sort((a, b) => a - b)).toEqual(targets);
  expect(r.unreachable).toEqual([]);
  expect(exits).toContain(r.exit);
  expect(routeCost(dist, 0, r.order, r.exit)).toBeCloseTo(r.total, 9);
});
test('도달 가능한 목표가 없으면 시작점에서 가장 가까운 탈출구', () => {
  const I = Infinity;
  const dist = [[0, I, 5, 3], [I, 0, I, I], [5, I, 0, 2], [3, I, 2, 0]];
  expect(solveOrder({ dist, start: 0, targets: [1], exits: [2, 3] }))
    .toEqual({ order: [], exit: 3, total: 3, unreachable: [1] });
  expect(solveOrder({ dist: [[0, I], [I, 0]], start: 0, targets: [1], exits: [] }))
    .toEqual({ order: [], exit: null, total: 0, unreachable: [1] });
});
