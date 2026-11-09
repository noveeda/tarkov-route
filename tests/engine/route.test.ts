// tests/engine/route.test.ts
import { planRoute } from '../../src/engine/route';
import type { MapConfig } from '../../src/maps/shoreline';
import { gridFrom } from './helpers';

// SHORELINE과 같은 회전 규칙. sx = −x, sy = z.
const TEST_MAP: MapConfig = {
  id: 'test',
  svgUrl: '',
  bounds: [[0, 0], [-20, 20]],
  rotation: 180,
  viewBox: { width: 20, height: 20 },
};

// 칸 (col, row) 중심의 게임 좌표.
function at(col: number, row: number): { x: number; z: number } {
  return { x: -(col + 0.5), z: row + 0.5 };
}

test('벽 너머 목표를 돌아서 방문하고 탈출', () => {
  const g = gridFrom(['..#..', '..#..', '.....']);
  const r = planRoute(TEST_MAP, g, at(0, 0), [at(4, 0)], [at(4, 2)]);
  expect(r.order).toEqual([0]);
  expect(r.exit).toBe(0);
  expect(r.legs).toHaveLength(2);
  expect(r.legs[1][0]).toEqual(r.legs[0][r.legs[0].length - 1]);
  expect(r.totalMeters).toBeCloseTo(4 + 2 * Math.SQRT2 + 2);
  expect(r.totalCost).toBeCloseTo(4 + 2 * Math.SQRT2 + 2);   // 전부 비용 10이라 같음
});
test('숲을 지나면 환산 거리만 늘고 실제 길이는 그대로', () => {
  const r = planRoute(TEST_MAP, gridFrom(['.ff']), at(0, 0), [at(2, 0)], []);
  expect(r.totalMeters).toBeCloseTo(2);
  expect(r.totalCost).toBeCloseTo(2.75);
});
test('막힌 칸에 찍힌 시작점은 옮기고 snapped에 -1', () => {
  const r = planRoute(TEST_MAP, gridFrom(['#....']), at(0, 0), [at(4, 0)], []);
  expect(r.snapped).toEqual([-1]);
  expect(r.legs[0][0]).toEqual({ sx: 1.5, sy: 0.5 });
  expect(r.exit).toBeNull();
});
test('둘러싸인 목표는 10 m 안의 큰 덩어리로 옮긴다', () => {
  const g = gridFrom(['.....', '.###.', '.#.#.', '.###.']);
  const r = planRoute(TEST_MAP, g, at(0, 0), [at(2, 2), at(4, 3)], []);
  expect(r.unreachableTargets).toEqual([]);
  expect(r.snapped).toEqual([0]);
  expect(r.order).toHaveLength(2);
});
test('시작점을 옮길 수 없으면 빈 루트', () => {
  const r = planRoute(TEST_MAP, gridFrom(['###############']), at(0, 0), [at(14, 0)], []);
  expect(r).toMatchObject({ order: [], exit: null, unreachableTargets: [0], legs: [] });
});
test('옮길 수 없거나 막힌 점은 입력 배열 인덱스로 보고', () => {
  const g = gridFrom(['.....', '.###.', '.#.#.', '.###.']);
  // 목표 0, 탈출구 0, 탈출구 1은 격자에서 멀어 옮길 수 없다.
  const r = planRoute(TEST_MAP, g, at(0, 0), [at(50, 0), at(4, 3)], [at(2, -20), at(40, 0), at(0, 3)]);
  expect(r.unreachableTargets).toEqual([0]);
  expect(r.order).toEqual([1]);
  expect(r.exit).toBe(2);
  expect(r.unreachableExits).toEqual([0, 1]);
  expect(r.legs).toHaveLength(2);
  expect(r.legs[1][r.legs[1].length - 1]).toEqual({ sx: 0.5, sy: 3.5 });
});

// 0행은 큰 덩어리, (3,2)는 막힌 칸에 둘러싸인 1칸짜리 주머니.
const POCKET = ['..........', '##########', '###.######', '##########'];

test('막힌 시작점은 더 가까운 주머니가 아니라 큰 덩어리로 옮긴다', () => {
  const r = planRoute(TEST_MAP, gridFrom(POCKET), at(3, 3), [at(9, 0)], []);
  expect(r.snapped).toEqual([-1]);
  expect(r.order).toEqual([0]);
  expect(r.legs[0][0]).toEqual({ sx: 3.5, sy: 0.5 });
});
test('주머니 안의 시작점도 큰 덩어리로 옮긴다', () => {
  const r = planRoute(TEST_MAP, gridFrom(POCKET), at(3, 2), [at(9, 0)], []);
  expect(r.snapped).toEqual([-1]);
  expect(r.order).toEqual([0]);
  expect(r.legs[0][0]).toEqual({ sx: 3.5, sy: 0.5 });
});
test('주머니 안의 탈출구도 큰 덩어리로 옮겨 고른다', () => {
  const r = planRoute(TEST_MAP, gridFrom(POCKET), at(9, 0), [], [at(3, 2)]);
  expect(r.exit).toBe(0);
  expect(r.unreachableExits).toEqual([]);
  expect(r.legs[0].at(-1)).toEqual({ sx: 3.5, sy: 0.5 });
});
test('큰 덩어리가 10 m 밖이면 주머니 안의 목표는 unreachableTargets', () => {
  const rows = ['..........'];
  for (let i = 1; i < 14; i++) rows.push(i === 12 ? '###.######' : '##########');
  const r = planRoute(TEST_MAP, gridFrom(rows), at(0, 0), [at(3, 12), at(9, 0)], []);
  expect(r.unreachableTargets).toEqual([0]);
  expect(r.snapped).toEqual([]);
  expect(r.order).toEqual([1]);
});
