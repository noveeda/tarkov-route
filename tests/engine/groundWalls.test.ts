// tests/engine/groundWalls.test.ts — 지상 격자의 건물 외벽·출입구(스트리트)
import { bakeGroundWalls, DOOR_DEPTH_M } from '../../src/engine/groundWalls';
import type { CostGrid } from '../../src/engine/grid';

// '.' = 바깥 10, 'b' = 건물·실내 20, '#' = 막힘 0
const COST: Record<string, number> = { '.': 10, b: 20, '#': 0 };
function grid(rows: string[]): CostGrid {
  const width = rows[0].length;
  const costs = new Uint8Array(width * rows.length);
  rows.forEach((line, r) => [...line].forEach((ch, c) => (costs[r * width + c] = COST[ch])));
  return { width, height: rows.length, cellSize: 1, costs };
}
const row = (g: CostGrid, r: number) => [...g.costs.slice(r * g.width, (r + 1) * g.width)].join(',');
const seg = (ax: number, ay: number, bx: number, by: number) => ({ a: { sx: ax, sy: ay }, b: { sx: bx, sy: by } });

// 건물 덩어리 열 2~6. 열부 2·3은 벽(닫힌 격자 0), 4~6은 실내. 외벽 고리 = 덩어리 가장자리 칸(열 2, 열 6).
const OPEN = grid(['..bbbbb..', '..bbbbb..', '..bbbbb..']);
const CLOSED = grid(['..##bbb..', '..##bbb..', '..##bbb..']);
const EXTERIOR = [seg(2.5, 0.5, 2.5, 2.5), seg(6.5, 0.5, 6.5, 2.5)];

test('출입구가 없으면 열린 격자(건물 통과 20)를 그대로 쓴다', () => {
  expect(bakeGroundWalls(OPEN, CLOSED, { exterior: EXTERIOR, entrances: [] })).toBe(OPEN);
  expect(bakeGroundWalls(OPEN, CLOSED, { exterior: EXTERIOR })).toBe(OPEN);
});

test('출입구가 있으면 건물은 막고, 외벽에 닿은 실내 칸도 막고, 출입구 자리만 연다', () => {
  const g = bakeGroundWalls(OPEN, CLOSED, { exterior: EXTERIOR, entrances: [seg(6.5, 1.2, 6.5, 1.8)] });
  expect(row(g, 0)).toBe('10,10,0,0,20,20,0,10,10');
  expect(row(g, 1)).toBe('10,10,0,0,20,20,20,10,10');
  expect(row(g, 2)).toBe('10,10,0,0,20,20,0,10,10');
});

test('벽 쪽 출입구는 안쪽 벽 칸을 깊이만큼 뚫어 실내에 잇는다(외벽 고리는 다시 열지 않음)', () => {
  const g = bakeGroundWalls(OPEN, CLOSED, { exterior: EXTERIOR, entrances: [seg(2.5, 1.2, 2.5, 1.8)] });
  expect(row(g, 1)).toBe('10,10,20,20,20,20,0,10,10');
  expect(g.costs[2]).toBe(0); // 고리의 이웃 칸은 그대로 막힘
  expect(g.costs[2 * g.width + 2]).toBe(0);
});

test('뚫는 깊이는 DOOR_DEPTH_M까지다', () => {
  const wide = '#'.repeat(DOOR_DEPTH_M + 2);
  const open = grid([`.${'b'.repeat(DOOR_DEPTH_M + 2)}b.`]);
  const closed = grid([`.${wide}b.`]);
  const g = bakeGroundWalls(open, closed, { exterior: [seg(1.5, 0.2, 1.5, 0.8)], entrances: [seg(1.5, 0.2, 1.5, 0.8)] });
  // 출입구 칸(열 1) + 깊이만큼 열림, 그 뒤 벽 칸은 막힘
  expect(g.costs[1 + DOOR_DEPTH_M]).toBe(20);
  expect(g.costs[2 + DOOR_DEPTH_M]).toBe(0);
});

test('외벽 고리 위의 도로(10)는 막지 않는다(건물 밑을 지나는 길)', () => {
  const open = grid(['..b.b..']);
  const closed = grid(['..#.#..']);
  const g = bakeGroundWalls(open, closed, { exterior: [seg(2.5, 0.5, 4.5, 0.5)], entrances: [seg(4.5, 0.2, 4.5, 0.8)] });
  expect(row(g, 0)).toBe('10,10,0,10,20,10,10');
});
