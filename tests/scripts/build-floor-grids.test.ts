// tests/scripts/build-floor-grids.test.ts
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildFloorGrids, floorSvgs, type FloorBuildConfig } from '../../scripts/build-floor-grids';
import { costAt } from '../../src/engine/grid';
import { emptyWalls } from '../../src/engine/walls';
import type { FloorKey, LayerCell } from '../../src/engine/layered';
import { SHORELINE, SHORELINE_PAINT_ORDER } from '../../src/maps/shoreline';
import {
  RESORT_BASEMENT_STAIRS,
  RESORT_LAYERS,
  RESORT_MARGIN,
  RESORT_STAIR_LAYERS,
  RESORT_STAIRS,
  STAIR_LINK_COST,
  STAIR_MAX_OFFSET,
} from '../../src/maps/shoreline-resort';

// 장난감 SVG: 지하·1층·2층에 같은 계단 원본(<use>)을 쓴다. 왼쪽 계단 L(칸 8–9, 5–6), 오른쪽 계단 R(칸 26–27, 5–6).
const fixture = readFileSync('tests/fixtures/floors.svg', 'utf8');
const fixtureView = { width: 40, height: 20 };
const fixtureGround = buildCostGrid(fixture, fixtureView, SHORELINE_PAINT_ORDER, 1);
const box = (b: [number, number, number, number]) => ({ U: b, 1: b, 2: b });
const fixtureConfig: FloorBuildConfig = {
  layers: [
    { key: '1', rules: null },
    { key: 'U', rules: [{ ids: ['Floors-U'], cost: 10 }, { ids: ['Stairs-U'], cost: 10 }] },
    {
      key: '2',
      rules: [
        { ids: ['Floors-2'], cost: 10 },
        { ids: ['Floors-Locked-2'], cost: 0 },
        { ids: ['Stairs-2'], cost: 10 },
      ],
    },
  ],
  stairLayers: { U: 'Stairs-U', 1: 'Stairs-1', 2: 'Stairs-2' },
  stairs: [
    { id: 'L', label: '왼쪽', boxes: box([6, 3, 12, 9]) },
    { id: 'R', label: '오른쪽', boxes: box([24, 3, 30, 9]) },
  ],
  basementStairs: new Set(['L']),
  margin: 2,
  linkCost: 2,
  maxOffset: 3,
};

describe('장난감 층 격자', () => {
  const built = buildFloorGrids(fixture, fixtureView, fixtureGround, fixtureConfig);
  const layer = (key: FloorKey) => built.layers.find((l) => l.key === key)!;

  test('0번 층은 지상 격자 그대로', () => {
    expect(built.layers[0]).toMatchObject({ key: '1', originCol: 0, originRow: 0 });
    expect(built.layers[0].grid).toBe(fixtureGround);
  });
  test('다른 층은 바닥·계단 범위 + 여유만큼 잘라 같은 원점을 쓴다', () => {
    for (const key of ['U', '2'] as const) {
      expect(layer(key)).toMatchObject({ originCol: 4, originRow: 2 });
      expect([layer(key).grid.width, layer(key).grid.height]).toEqual([26, 9]);
    }
  });
  test('바닥 10, 잠긴 방 0, 바닥 밖 0', () => {
    const g = layer('2').grid;
    expect(costAt(g, 10 - 4, 6 - 2)).toBe(10);
    expect(costAt(g, 15 - 4, 6 - 2)).toBe(0);
    expect(costAt(g, 0, 0)).toBe(0);
  });
  test('계단마다 위아래 이웃 층을 링크로 잇고, 지하는 지하 계단 표에 있는 계단만 잇는다', () => {
    const pairs = built.links.map((l) => `${l.stair}:${built.layers[l.a.layer].key}-${built.layers[l.b.layer].key}`);
    expect(pairs.sort()).toEqual(['L:1-2', 'L:U-1', 'R:1-2']);
    expect(built.links.every((l) => l.cost === 2)).toBe(true);
  });
  test('링크 양 끝은 각 층의 계단 칸(층 안 칸 번호)', () => {
    const link = built.links.find((l) => l.stair === 'L' && built.layers[l.a.layer].key === 'U')!;
    expect(link.a).toEqual({ layer: 1, col: 8 - 4, row: 5 - 2 });
    expect(link.b).toEqual({ layer: 0, col: 8, row: 5 });
  });
  test('계단 칸과 중심을 층별로 남긴다(지상 격자 기준)', () => {
    const l = built.stairs.find((s) => s.id === 'L')!;
    expect(l.cells['1']).toEqual([[8, 5], [9, 5], [8, 6], [9, 6]]);
    expect(l.centers['U']).toEqual({ sx: 9, sy: 6 });
  });
  test('어느 계단 상자에도 들지 않는 계단 칸이 있으면 멈춘다', () => {
    const config = { ...fixtureConfig, stairs: fixtureConfig.stairs.slice(0, 1) };
    expect(() => buildFloorGrids(fixture, fixtureView, fixtureGround, config)).toThrow(/계단 상자 밖/);
  });
  test('계단 상자에 칸이 하나도 없으면 멈춘다', () => {
    const config = {
      ...fixtureConfig,
      stairs: [...fixtureConfig.stairs, { id: 'X', label: '빈 상자', boxes: { 2: [35, 15, 39, 19] as [number, number, number, number] } }],
    };
    expect(() => buildFloorGrids(fixture, fixtureView, fixtureGround, config)).toThrow(/X.*칸이 없/);
  });
});

// 실데이터(data/raw/Shoreline.svg, npm run build:data가 내려받음).
const RAW = 'data/raw/Shoreline.svg';
describe.skipIf(!existsSync(RAW))('쇼어라인 리조트 층 격자(실데이터)', () => {
  const svg = existsSync(RAW) ? readFileSync(RAW, 'utf8') : '';
  const ground = existsSync(RAW) ? buildCostGrid(svg, SHORELINE.viewBox, SHORELINE_PAINT_ORDER, 1) : null!;
  const built = existsSync(RAW)
    ? buildFloorGrids(svg, SHORELINE.viewBox, ground, {
        layers: RESORT_LAYERS,
        stairLayers: RESORT_STAIR_LAYERS,
        stairs: RESORT_STAIRS,
        basementStairs: RESORT_BASEMENT_STAIRS,
        margin: RESORT_MARGIN,
        linkCost: STAIR_LINK_COST,
        maxOffset: STAIR_MAX_OFFSET,
      })
    : null!;
  const keyOf = (c: LayerCell) => built.layers[c.layer].key;
  const pairs = (a: FloorKey, b: FloorKey) =>
    built.links.filter((l) => keyOf(l.a) === a && keyOf(l.b) === b).map((l) => l.stair).sort();

  test('서관 계단 2개, 동관 2개, 본관 3개', () => {
    const ids = built.stairs.map((s) => s.id);
    expect(ids.filter((id) => id.startsWith('W-'))).toHaveLength(2);
    expect(ids.filter((id) => id.startsWith('E-'))).toHaveLength(2);
    expect(ids.filter((id) => id.startsWith('A-'))).toHaveLength(3);
  });
  test('1↔2, 2↔3 링크는 서관·동관 계단마다 하나씩, 1↔2에는 본관 가운데 계단도', () => {
    expect(pairs('1', '2')).toEqual(['A-center', 'E-inner', 'E-outer', 'W-inner', 'W-outer']);
    expect(pairs('2', '3')).toEqual(['E-inner', 'E-outer', 'W-inner', 'W-outer']);
  });
  test('지하↔1층 링크는 서관 외측·내측, 본관 양쪽', () => {
    expect(pairs('U', '1')).toEqual(['A-east', 'A-west', 'W-inner', 'W-outer']);
  });
  test('링크 비용은 모두 2', () => {
    expect(built.links.every((l) => l.cost === 2)).toBe(true);
  });
  test('같은 계단의 층별 중심점 차이 ≤ 3m', () => {
    for (const s of built.stairs) {
      const centers = Object.values(s.centers);
      for (const p of centers) {
        for (const q of centers) expect(Math.hypot(p.sx - q.sx, p.sy - q.sy), s.id).toBeLessThanOrEqual(3);
      }
    }
  });
  test('링크 양 끝의 평면 거리 ≤ 3m, 양 끝 칸은 통과 가능', () => {
    for (const l of built.links) {
      const [a, b] = [l.a, l.b].map((c) => ({ ...c, l: built.layers[c.layer] }));
      const dist = Math.hypot(a.col + a.l.originCol - b.col - b.l.originCol, a.row + a.l.originRow - b.row - b.l.originRow);
      expect(dist, l.stair).toBeLessThanOrEqual(3);
      expect(costAt(a.l.grid, a.col, a.row), `${l.stair} a`).toBeGreaterThan(0);
      expect(costAt(b.l.grid, b.col, b.row), `${l.stair} b`).toBeGreaterThan(0);
    }
  });
});

describe('벽 굽기(확인한 층만)', () => {
  // 2층 칸 (6,4)~(6,6) = SVG x 10.5 세로선. 바닥 10인 칸이다(위 테스트).
  const wall = { a: { sx: 10.5, sy: 5 }, b: { sx: 10.5, sy: 8 } };
  const withWalls = (status: 'draft' | 'auto' | 'reviewed') => {
    const walls = emptyWalls();
    walls.floors['2'] = { status, walls: [wall], doors: [] };
    return buildFloorGrids(fixture, fixtureView, fixtureGround, { ...fixtureConfig, walls });
  };
  const at2 = (b: ReturnType<typeof withWalls>) => costAt(b.layers.find((l) => l.key === '2')!.grid, 10 - 4, 6 - 2);
  test('reviewed 층은 벽 칸을 막는다', () => {
    expect(at2(withWalls('reviewed'))).toBe(0);
  });
  test('auto 층도 벽 칸을 막는다', () => {
    expect(at2(withWalls('auto'))).toBe(0);
    expect(withWalls('auto').walls['2']).toBe('auto');
  });
  test('draft 층은 격자에 넣지 않는다', () => {
    expect(at2(withWalls('draft'))).toBe(10);
  });
  test('층별 벽 상태를 남긴다(화면의 "대략" 표시용)', () => {
    expect(withWalls('reviewed').walls).toEqual({ U: 'draft', 1: 'draft', 2: 'reviewed', 3: 'draft' });
    expect(buildFloorGrids(fixture, fixtureView, fixtureGround, fixtureConfig).walls).toEqual({ U: 'draft', 1: 'draft', 2: 'draft', 3: 'draft' });
  });
});

describe('리조트 1층 출입구(지도 표시용)', () => {
  const seg = (ax: number, ay: number, bx: number, by: number) => ({ a: { sx: ax, sy: ay }, b: { sx: bx, sy: by } });
  test('1층 출입구의 가운데 점과 번호(1부터)를 담는다', () => {
    const walls = emptyWalls();
    walls.floors['1'] = { status: 'draft', walls: [], doors: [], exterior: [], entrances: [seg(10, 5, 12, 5), seg(20, 2, 20, 3)] };
    const built = buildFloorGrids(fixture, fixtureView, fixtureGround, { ...fixtureConfig, walls });
    expect(built.entrances).toEqual([
      { n: 1, sx: 11, sy: 5 },
      { n: 2, sx: 20, sy: 2.5 },
    ]);
  });
  test('출입구가 없거나 벽 표가 없으면 빈 목록', () => {
    expect(buildFloorGrids(fixture, fixtureView, fixtureGround, fixtureConfig).entrances).toEqual([]);
    const walls = emptyWalls();
    walls.floors['2'] = { status: 'auto', walls: [], doors: [], entrances: [seg(10, 5, 12, 5)] };
    expect(buildFloorGrids(fixture, fixtureView, fixtureGround, { ...fixtureConfig, walls }).entrances).toEqual([]);
  });
});

describe('층 지도 그림', () => {
  const svgs = floorSvgs(fixture);
  const hiddenIn = (svg: string | undefined) => /<style>([^<]*)\{ display: none; \}<\/style>/.exec(svg ?? '')?.[1].split(',').map((s) => s.trim()) ?? [];
  test('지상 그림은 Ground_Level만 남기고 층 레이어를 숨긴다', () => {
    expect(hiddenIn(svgs.ground).sort()).toEqual(['#First_Floor', '#Second_Floor', '#Underground_Level', '#Use_XY_Test'].sort());
  });
  test('층 그림은 그 층 레이어만 남긴다(지상도 숨김)', () => {
    expect(hiddenIn(svgs.U)).toContain('#Ground_Level');
    expect(hiddenIn(svgs.U)).not.toContain('#Underground_Level');
    expect(hiddenIn(svgs['2'])).not.toContain('#Second_Floor');
    expect(hiddenIn(svgs['2'])).toContain('#First_Floor');
    expect(svgs['3']).toBeUndefined(); // 장난감에는 3층 레이어가 없다
  });
});
