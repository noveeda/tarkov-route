// tests/engine/snap.test.ts
import { snapToWalkable } from '../../src/engine/dijkstra';
import { gridFrom } from './helpers';

test('통과 가능하면 그대로', () => {
  expect(snapToWalkable(gridFrom(['...']), 1, 0, 10)).toEqual({ col: 1, row: 0 });
});
test('막힌 칸이면 가장 가까운 칸', () => {
  expect(snapToWalkable(gridFrom(['###', '##.']), 0, 0, 10)).toEqual({ col: 2, row: 1 });
});
test('반경 밖이면 null', () => {
  expect(snapToWalkable(gridFrom(['####.']), 0, 0, 3)).toBeNull();
});
test('격자 밖 좌표도 null 또는 안쪽 칸', () => {
  expect(snapToWalkable(gridFrom(['...']), -5, 0, 2)).toBeNull();
});
test('거리가 같으면 row가 작은 쪽, 그다음 col이 작은 쪽', () => {
  expect(snapToWalkable(gridFrom(['#.#', '.#.', '#.#']), 1, 1, 10)).toEqual({ col: 1, row: 0 });
  expect(snapToWalkable(gridFrom(['.#.']), 1, 0, 10)).toEqual({ col: 0, row: 0 });
});
test('반경과 거리가 같으면 반경 안', () => {
  expect(snapToWalkable(gridFrom(['###.']), 0, 0, 3)).toEqual({ col: 3, row: 0 });
  expect(snapToWalkable(gridFrom(['###.']), 0, 0, 2.9)).toBeNull();
});
test('반경이 Infinity여도 격자 안만 훑고 끝난다', () => {
  expect(snapToWalkable(gridFrom(['####', '###.']), 0, 0, Infinity)).toEqual({ col: 3, row: 1 });
  expect(snapToWalkable(gridFrom(['###']), 1, 0, Infinity)).toBeNull();
  expect(snapToWalkable(gridFrom(['...']), -5, 0, Infinity)).toEqual({ col: 0, row: 0 });
});
test('accept를 주면 그 칸만 고르고, 통과 가능해도 accept 밖이면 옮긴다', () => {
  const g = gridFrom(['....', '#.#.']);
  const accept = (idx: number) => g.costs[idx] !== 0 && idx !== 5 && idx !== 0;
  expect(snapToWalkable(g, 1, 1, 10, accept)).toEqual({ col: 1, row: 0 });
  expect(snapToWalkable(g, 0, 1, 10, accept)).toEqual({ col: 1, row: 0 });
  expect(snapToWalkable(g, 1, 1, 0.5, accept)).toBeNull();
});

test('point를 주면 그 위치에서 칸 중심까지의 거리로 고른다(벽 칸 위의 지점은 지점이 있는 쪽 칸)', () => {
  const g = gridFrom(['.#.']);
  expect(snapToWalkable(g, 1, 0, 10, undefined, { x: 1.7, y: 0.5 })).toEqual({ col: 2, row: 0 });
  expect(snapToWalkable(g, 1, 0, 10, undefined, { x: 1.3, y: 0.5 })).toEqual({ col: 0, row: 0 });
  expect(snapToWalkable(g, 1, 0, 10)).toEqual({ col: 0, row: 0 }); // 주지 않으면 칸 사이 거리, 동점은 col이 작은 쪽
});
test('point를 주면 반경도 그 위치에서 잰다', () => {
  const g = gridFrom(['#..']);
  // (0.9, 0.5)에서 칸 (1,0)의 중심 (1.5, 0.5)까지 0.6
  expect(snapToWalkable(g, 0, 0, 0.7, undefined, { x: 0.9, y: 0.5 })).toEqual({ col: 1, row: 0 });
  expect(snapToWalkable(g, 0, 0, 0.5, undefined, { x: 0.9, y: 0.5 })).toBeNull();
});
