// tests/scripts/build-cost-grid.test.ts
import { readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { costAt } from '../../src/engine/grid';
import { SHORELINE_PAINT_ORDER } from '../../src/maps/shoreline';

const svg = readFileSync('tests/fixtures/mini.svg', 'utf8');
const grid = buildCostGrid(svg, { width: 10, height: 10 }, SHORELINE_PAINT_ORDER, 1);

test('크기', () => { expect([grid.width, grid.height]).toEqual([10, 10]); });
test('숲은 15', () => { expect(costAt(grid, 2, 2)).toBe(15); });
test('물은 막힘', () => { expect(costAt(grid, 9, 4)).toBe(0); });
test('물 위 부두는 덮어써서 10', () => { expect(costAt(grid, 7, 2)).toBe(10); });
test('건물은 20', () => { expect(costAt(grid, 1, 7)).toBe(20); });
test('fill 없는 담장 선도 strokeWidth로 막힘', () => { expect(costAt(grid, 5, 7)).toBe(0); });
test('그 밖의 지형은 10', () => { expect(costAt(grid, 8, 8)).toBe(10); });
test('격자 밖은 0', () => { expect(costAt(grid, -1, 0)).toBe(0); });

// CSS 클래스로 선만 그린 열린 선은 선 자리만 칠하고, 선이 둘러싼 안쪽은 칠하지 않는다.
test('CSS 클래스 선으로만 그린 도로는 물 위에서도 10', () => {
  expect(costAt(grid, 5, 2)).toBe(10);
  expect(costAt(grid, 8, 4)).toBe(10);
});
test('도로 선 옆의 물은 그대로 막힘', () => { expect(costAt(grid, 6, 3)).toBe(0); });
test('CSS 클래스 선으로만 그린 담장은 선 위만 막힘', () => {
  expect(costAt(grid, 6, 8)).toBe(0);
  expect(costAt(grid, 8, 6)).toBe(0);
});
test('담장이 둘러싼 안쪽은 막히지 않음', () => { expect(costAt(grid, 7, 7)).toBe(10); });

// <use>는 defs의 원본(자체 transform 포함)을 use의 transform, 그다음 x/y만큼 옮겨 그린다.
describe('<use>로 다시 쓴 도형', () => {
  const floors = readFileSync('tests/fixtures/floors.svg', 'utf8');
  const cells = (ids: string[]) => {
    const g = buildCostGrid(floors, { width: 40, height: 20 }, [{ ids, cost: 10 }], 1);
    const out: Array<[number, number]> = [];
    for (let row = 0; row < g.height; row++) {
      for (let col = 0; col < g.width; col++) if (costAt(g, col, row) > 0) out.push([col, row]);
    }
    return out;
  };
  test('원본 transform 다음에 use transform을 건다', () => {
    expect(cells(['Stairs-1'])).toEqual([[8, 5], [9, 5], [26, 5], [27, 5], [8, 6], [9, 6], [26, 6], [27, 6]]);
  });
  test('use의 id로도 찾는다', () => {
    expect(cells(['Stairs-U-W'])).toHaveLength(8);
  });
  test('x/y 속성은 transform 다음에 옮긴다', () => {
    expect(cells(['Use_XY_Test'])).toEqual([[10, 15], [11, 15], [28, 15], [29, 15], [10, 16], [11, 16], [28, 16], [29, 16]]);
  });
});

// 지도 그림은 평면(bounds)에 늘여 놓는다. SVG viewBox와 평면 크기가 다르면(커스텀) 격자도 같은 비율로 늘인다.
test('SVG viewBox와 다른 크기면 가로·세로 따로 늘여 칠한다', () => {
  const half = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5"><g id="L"><rect x="0" y="0" width="5" height="5"/></g></svg>';
  const g = buildCostGrid(half, { width: 20, height: 20 }, [{ ids: ['L'], cost: 10 }], 1);
  expect([g.width, g.height]).toEqual([20, 20]);
  expect(costAt(g, 9, 19)).toBe(10);
  expect(costAt(g, 10, 0)).toBe(0);
});
