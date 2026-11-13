// tests/scripts/build-cost-grid.test.ts
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { CUSTOMS } from '../../src/maps/customs';
import { findMap } from '../../src/maps/registry';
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

// 잘게 렌더해 칸을 정한다(supersample). 통과 규칙은 칸 전체를 덮어야, 막힘 규칙은 칸의 일부만 덮어도 칠한다.
describe('supersample', () => {
  // 바닥 두 장 사이 0.4 m 틈(4.8~5.2, 칸 경계 5에 걸침)과 0.2 m 기둥(7.1~7.3, 칸 7 안)
  const doc =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 2">' +
    '<g id="F"><rect x="0" y="0" width="4.8" height="2"/><rect x="5.2" y="0" width="4.8" height="2"/></g>' +
    '<g id="P"><rect x="7.1" y="0" width="0.2" height="2"/></g></svg>';
  const rules = [{ ids: ['F'], cost: 10 as const }, { ids: ['P'], cost: 0 as const }];
  test('1(기본)이면 칸의 반을 못 채운 틈·기둥은 사라진다(지금까지와 같음)', () => {
    const g = buildCostGrid(doc, { width: 10, height: 2 }, rules, 1);
    expect([4, 5, 7].map((c) => costAt(g, c, 0))).toEqual([10, 10, 10]);
  });
  test('4면 틈에 걸친 칸과 기둥이 걸친 칸은 막힌다', () => {
    const g = buildCostGrid(doc, { width: 10, height: 2 }, rules, 1, 4);
    expect([g.width, g.height]).toEqual([10, 2]);
    expect([3, 4, 5, 6, 7, 8].map((c) => costAt(g, c, 0))).toEqual([10, 0, 0, 10, 0, 10]);
  });
});

// 커스텀 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const CUSTOMS_RAW = 'data/raw/Customs.svg';
const MAPS_JSON = 'data/raw/json/maps.json';
describe.skipIf(!existsSync(CUSTOMS_RAW) || !existsSync(MAPS_JSON))('커스텀 비용 격자(실데이터)', () => {
  let grid: CostGrid;
  let comp: Components;
  beforeAll(() => {
    grid = buildCostGrid(readFileSync(CUSTOMS_RAW, 'utf8'), CUSTOMS.config.viewBox, CUSTOMS.paintOrder, 1);
    comp = walkableComponents(grid);
  }, 60_000);
  // 막힌 칸의 번호(-1)와 덩어리가 없을 때의 largest(-1)가 같으므로 통과 칸인지도 본다.
  const inLargest = (col: number, row: number) =>
    col >= 0 && row >= 0 && col < grid.width && row < grid.height && costAt(grid, col, row) > 0 &&
    comp.labels[row * grid.width + col] === comp.largest;
  const near = (sx: number, sy: number, meters: number, ok: (col: number, row: number) => boolean) => {
    for (let dy = -meters; dy <= meters; dy++) {
      for (let dx = -meters; dx <= meters; dx++) {
        if (dx * dx + dy * dy <= meters * meters && ok(Math.floor(sx) + dx, Math.floor(sy) + dy)) return true;
      }
    }
    return false;
  };

  test('격자 크기는 평면 크기(1070×544)', () => {
    expect([grid.width, grid.height]).toEqual([1070, 544]);
  });
  test('가장 큰 연결 지역이 통과 칸의 95% 이상', () => {
    let open = 0;
    let largest = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (grid.costs[i] > 0) open++;
      if (grid.costs[i] > 0 && comp.labels[i] === comp.largest) largest++;
    }
    expect(open).toBeGreaterThan(0);
    expect(largest / open).toBeGreaterThanOrEqual(0.95);
  });
  test('PMC 스폰은 모두 30m 안에서 큰 연결 지역에 닿는다', () => {
    const maps = JSON.parse(readFileSync(MAPS_JSON, 'utf8')) as {
      data: { maps: Record<string, { normalizedName: string; spawns: Array<{ position: { x: number; z: number }; sides: string[]; categories: string[] }> }> };
    };
    const customs = Object.values(maps.data.maps).find((m) => m.normalizedName === 'customs')!;
    const spawns = customs.spawns.filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'));
    expect(spawns.length).toBe(120);
    const far = spawns.filter((s) => {
      const { sx, sy } = gameToSvg(CUSTOMS.config, s.position.x, s.position.z);
      return !near(sx, sy, 30, inLargest);
    });
    expect(far.map((s) => s.position)).toEqual([]);
  });
  test.each(['Main Bridge', 'Junk Bridge'])('%s 라벨 10m 안에 큰 연결 지역 칸이 있다', (name) => {
    const label = findMap('customs')!.labels.find((l) => l.text === name)!;
    const { sx, sy } = gameToSvg(CUSTOMS.config, label.position[0], label.position[1]);
    expect(near(sx, sy, 10, inLargest)).toBe(true);
  });
});
