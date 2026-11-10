// tests/app/floorDebug.test.ts
import { debugLinkMarks, debugPixels, debugRegion, debugStairCells } from '../../src/app/floorDebug';
import type { CostGrid } from '../../src/engine/grid';
import type { FloorsMeta, LayeredGrid } from '../../src/engine/layered';

const grid = (width: number, height: number, costs: number[]): CostGrid => ({ width, height, cellSize: 1, costs: Uint8Array.from(costs) });
// 지상 4×3(오른쪽 위 칸이 건물 20), 2층·지하 2×2(원점 2, 1).
const lg: LayeredGrid = {
  layers: [
    { key: '1', grid: grid(4, 3, [10, 10, 10, 20, 10, 10, 10, 10, 0, 0, 0, 0]), originCol: 0, originRow: 0 },
    { key: 'U', grid: grid(2, 2, [10, 0, 0, 10]), originCol: 2, originRow: 1 },
    { key: '2', grid: grid(2, 2, [10, 10, 0, 0]), originCol: 2, originRow: 1 },
  ],
  links: [
    { a: { layer: 0, col: 2, row: 1 }, b: { layer: 2, col: 0, row: 0 }, cost: 2, stair: 'S' },
    { a: { layer: 1, col: 0, row: 0 }, b: { layer: 0, col: 2, row: 1 }, cost: 2, stair: 'S' },
  ],
};

test('보는 범위는 층 격자(1번 층)의 범위', () => {
  expect(debugRegion(lg)).toEqual({ col: 2, row: 1, width: 2, height: 2 });
});

test('지상 층도 같은 범위로 잘라 비용별 색을 칠한다', () => {
  const px = debugPixels(lg, 0, debugRegion(lg));
  expect(px).toHaveLength(2 * 2 * 4);
  // 범위 (0,0) = 지상 (2,1) = 10, 범위 (1,1) = 지상 (3,2) = 0
  expect([...px.slice(0, 4)]).toEqual([93, 88, 72, 255]);
  expect([...px.slice(12, 16)]).toEqual([18, 17, 16, 255]);
});

test('위층은 자기 격자 그대로(같은 원점)', () => {
  const px = debugPixels(lg, 2, debugRegion(lg));
  expect([...px.slice(4, 8)]).toEqual([93, 88, 72, 255]);
  expect([...px.slice(8, 12)]).toEqual([18, 17, 16, 255]);
});

test('링크 칸에는 계단 id와 이어지는 층을 적는다(범위 기준 칸)', () => {
  expect(debugLinkMarks(lg, 0, debugRegion(lg))).toEqual([{ stair: 'S', col: 0, row: 0, text: 'S ↑2층 ↓지하', side: 'right' }]);
  expect(debugLinkMarks(lg, 2, debugRegion(lg))).toEqual([{ stair: 'S', col: 0, row: 0, text: 'S ↓1층', side: 'right' }]);
});

test('계단 칸은 floors.json의 층별 칸을 범위 기준으로 옮긴다', () => {
  const stairs: FloorsMeta['stairs'] = [{ id: 'S', label: '계단', cells: { 1: [[2, 1], [3, 1]] }, centers: {} }];
  expect(debugStairCells(stairs, '1', debugRegion(lg))).toEqual([
    { stair: 'S', col: 0, row: 0 },
    { stair: 'S', col: 1, row: 0 },
  ]);
  expect(debugStairCells(stairs, '2', debugRegion(lg))).toEqual([]);
});

test('오른쪽에 가까운 표시가 있거나 오른쪽 끝이면 글자를 왼쪽에 둔다', () => {
  const region = { col: 0, row: 0, width: 100, height: 20 };
  const base = { a: { layer: 0, col: 0, row: 0 }, cost: 2 };
  const flat: LayeredGrid = {
    layers: [{ key: '1', grid: grid(100, 20, []), originCol: 0, originRow: 0 }, { key: '2', grid: grid(1, 1, [0]), originCol: 0, originRow: 0 }],
    links: [
      { ...base, a: { layer: 0, col: 10, row: 5 }, b: { layer: 1, col: 0, row: 0 }, stair: 'W' },
      { ...base, a: { layer: 0, col: 30, row: 6 }, b: { layer: 1, col: 0, row: 0 }, stair: 'E' },
      { ...base, a: { layer: 0, col: 50, row: 15 }, b: { layer: 1, col: 0, row: 0 }, stair: 'M' },
      { ...base, a: { layer: 0, col: 95, row: 15 }, b: { layer: 1, col: 0, row: 0 }, stair: 'R' },
    ],
  };
  const side = Object.fromEntries(debugLinkMarks(flat, 0, region).map((m) => [m.stair, m.side]));
  expect(side).toEqual({ W: 'left', E: 'right', M: 'right', R: 'left' });
});
