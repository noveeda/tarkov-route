// tests/engine/layered.test.ts
import type { CostGrid } from '../../src/engine/grid';
import { parseLayeredGrid, toGlobalCell, type FloorsMeta } from '../../src/engine/layered';

const ground: CostGrid = { width: 4, height: 4, cellSize: 1, costs: new Uint8Array(16).fill(10) };
const meta: FloorsMeta = {
  mapId: 't',
  builtAt: '',
  cellSize: 1,
  walls: { U: 'draft', 1: 'draft', 2: 'draft', 3: 'draft' },
  layers: [
    { key: '1', file: null, originCol: 0, originRow: 0, width: 4, height: 4 },
    { key: '2', file: 'floor-2.bin', originCol: 2, originRow: 1, width: 2, height: 2 },
  ],
  stairs: [],
  links: [{ a: { layer: 0, col: 2, row: 1 }, b: { layer: 1, col: 0, row: 0 }, cost: 2, stair: 's' }],
};

test('0번 층은 지상 격자, 나머지는 파일에서', () => {
  const lg = parseLayeredGrid(meta, ground, { 'floor-2.bin': new Uint8Array([10, 0, 0, 10]).buffer });
  expect(lg.layers[0].grid).toBe(ground);
  expect(lg.layers[1]).toMatchObject({ key: '2', originCol: 2, originRow: 1 });
  expect([...lg.layers[1].grid.costs]).toEqual([10, 0, 0, 10]);
  expect(lg.links).toHaveLength(1);
});
test('층 파일이 없거나 크기가 다르면 멈춘다', () => {
  expect(() => parseLayeredGrid(meta, ground, {})).toThrow(/floor-2.bin/);
  expect(() => parseLayeredGrid(meta, ground, { 'floor-2.bin': new Uint8Array(3).buffer })).toThrow(/크기/);
});
test('층 칸 → 지상 격자 기준 칸', () => {
  const lg = parseLayeredGrid(meta, ground, { 'floor-2.bin': new Uint8Array(4).buffer });
  expect(toGlobalCell(lg, { layer: 1, col: 1, row: 1 })).toEqual({ col: 3, row: 2 });
});
