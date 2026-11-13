import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { findMap } from '../../src/maps/registry';
import { ROUTE_MAPS } from '../../src/maps/route-maps';
import { WOODS, WOODS_LABELS } from '../../src/maps/woods';

test('우드는 루트 맵 표에 있고 지상 한 층이다', () => {
  expect(ROUTE_MAPS.woods).toBe(WOODS);
  expect(WOODS.hasFloors).toBe(false);
  expect(WOODS.floorOf({ x: 0, y: 30, z: 0 })).toBe('지상');
});

test('지명 라벨은 registry 우드 라벨과 이름·위치가 같고(영어 그대로) 모두 지도 안에 놓인다', () => {
  const reg = findMap('woods')!.labels;
  expect(WOODS.labels).toBe(WOODS_LABELS);
  expect(WOODS_LABELS.map((l) => [l.text, l.x, l.z])).toEqual(reg.map((l) => [l.text, l.position[0], l.position[1]]));
  for (const l of WOODS_LABELS) {
    const { sx, sy } = gameToSvg(WOODS.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(WOODS.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(WOODS.config.viewBox.height);
  }
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_SVG = 'data/raw/Woods.svg';
const RAW_DIR = 'data/raw/json';
describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_DIR}/maps.json`))('우드 비용 격자(실데이터)', () => {
  let svg: string;
  let grid: CostGrid;
  let comp: Components;
  beforeAll(() => {
    svg = readFileSync(RAW_SVG, 'utf8');
    grid = buildCostGrid(svg, WOODS.config.viewBox, WOODS.paintOrder, 1);
    comp = walkableComponents(grid);
  }, 120_000);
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

  test('격자 크기는 평면 크기(1407×1356)', () => {
    expect([grid.width, grid.height]).toEqual([1407, 1356]);
  });

  test('바탕은 숲(15)이고 길·공터·건물도 칠해진다', () => {
    const count = new Map<number, number>();
    for (const c of grid.costs) count.set(c, (count.get(c) ?? 0) + 1);
    expect(count.get(15)).toBeGreaterThan(0);
    expect(count.get(10)).toBeGreaterThan(0);
    expect(count.get(20)).toBeGreaterThan(0);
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
    const maps = JSON.parse(readFileSync(`${RAW_DIR}/maps.json`, 'utf8')) as {
      data: { maps: Record<string, { normalizedName: string; spawns: Array<{ position: { x: number; z: number }; sides: string[]; categories: string[] }> }> };
    };
    const woods = Object.values(maps.data.maps).find((m) => m.normalizedName === 'woods')!;
    const spawns = woods.spawns.filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'));
    expect(spawns.length).toBe(140);
    const far = spawns.filter((s) => {
      const { sx, sy } = gameToSvg(WOODS.config, s.position.x, s.position.z);
      return !near(sx, sy, 30, inLargest);
    });
    expect(far.map((s) => s.position)).toEqual([]);
  });

  test('지도 바탕(Base_Terrain) 밖 칸은 모두 막힘(경계 밖으로 그려진 길로 돌아가지 않는다)', () => {
    const base = buildCostGrid(svg, WOODS.config.viewBox, [{ ids: ['Base_Terrain'], cost: 10 }], 1);
    let outsideOpen = 0;
    for (let i = 0; i < base.costs.length; i++) if (base.costs[i] === 0 && grid.costs[i] !== 0) outsideOpen++;
    expect(outsideOpen).toBe(0);
  });

  test('지뢰밭(Minefield) 칸은 모두 막힘(0)', () => {
    const mines = buildCostGrid(svg, WOODS.config.viewBox, [{ ids: ['Minefield'], cost: 10 }], 1);
    let n = 0;
    const open: number[] = [];
    for (let i = 0; i < mines.costs.length; i++) {
      if (mines.costs[i] === 0) continue;
      n++;
      if (grid.costs[i] !== 0) open.push(i);
    }
    expect(n).toBeGreaterThan(1000);
    expect(open).toEqual([]);
  });
});

describe.skipIf(!existsSync(`${RAW_DIR}/maps.json`))('우드 탈출구·맵 이동 표(실데이터)', () => {
  const raw = readBundle(RAW_DIR);

  test('표의 키가 원본 PMC 탈출구(공용 포함) 10개와 모두 맞고, 트랜짓 4개가 표에 있다', () => {
    expect(curatedTableMismatches(raw, WOODS)).toEqual([]);
    const woods = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === 'woods')!;
    const pmc = woods.extracts.filter((e) => e.faction === 'pmc' || e.faction === 'shared').map((e) => e.name).sort();
    const table = [...WOODS.exitUnconditional, ...WOODS.exitExcluded, ...Object.keys(WOODS.exitRequirements)].sort();
    expect(pmc).toHaveLength(10);
    expect(table).toEqual(pmc);
    expect(Object.keys(WOODS.transitConditions).sort()).toEqual(['customs', 'factory', 'lighthouse', 'reserve']);
  });

  test('조건 없는 탈출구는 Outskirts, UN Roadblock, Northern UN Roadblock 셋이고 V-Ex는 20,000루블', () => {
    const data = buildMapData(raw, { map: WOODS });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits).toHaveLength(10);
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual(['Outskirts', 'UN Roadblock', 'un-sec']);
    expect(exits.find((p) => p.exitKey === 'South V-Ex')?.conditionReason).toContain('20,000루블');
    expect(data.transits).toHaveLength(4);
    expect(data.transits.every((t) => t.condition?.startsWith('레이드 시작 1분 후'))).toBe(true);
  });
});
