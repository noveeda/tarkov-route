// tests/scripts/wall-doors.test.ts — 벽이 끊긴 자리의 문, 닫힌 영역 자동 열기
import { buildDistanceMatrix } from '../../scripts/build-distance-matrix';
import { gapDoors, openSealedRooms, resortTargets } from '../../scripts/wall-doors';
import { walkableComponents } from '../../src/engine/components';
import type { CostGrid } from '../../src/engine/grid';
import { layerIndex, type FloorKey, type LayerCell, type LayeredGrid } from '../../src/engine/layered';
import { bakeWalls, emptyWalls, supercoverCells, type ResortWalls, type Seg } from '../../src/engine/walls';
import type { Poi } from '../../src/data/types';
import { gridFrom } from '../engine/helpers';

const seg = (ax: number, ay: number, bx: number, by: number): Seg => ({ a: { sx: ax, sy: ay }, b: { sx: bx, sy: by } });
const open = (w: number, h: number) => gridFrom(Array.from({ length: h }, () => '.'.repeat(w)));
const single = (grid: CostGrid): LayeredGrid => ({ layers: [{ key: '1', grid, originCol: 0, originRow: 0 }], links: [] });
const autoWalls = (byFloor: Partial<Record<FloorKey, Seg[]>>): ResortWalls => {
  const w = emptyWalls();
  for (const [k, walls] of Object.entries(byFloor) as Array<[FloorKey, Seg[]]>) w.floors[k] = { status: 'auto', walls, doors: [] };
  return w;
};
const bakeAll = (base: LayeredGrid, w: ResortWalls): LayeredGrid => ({
  links: base.links,
  layers: base.layers.map((l) => ({ ...l, grid: bakeWalls(l.grid, l.originCol, l.originRow, w.floors[l.key]) })),
});
const inMain = (lg: LayeredGrid, c: LayerCell) => {
  const { labels, largest } = walkableComponents(lg);
  return labels[layerIndex(lg, c)] === largest;
};
const autoDoorCells = (w: ResortWalls, key: FloorKey) =>
  w.floors[key].doors.filter((d) => d.source === 'auto').map((d) => supercoverCells(d, 1));

describe('벽이 끊긴 자리 = 문', () => {
  test('같은 선 위의 두 벽 사이 끊긴 자리(0.3m 넘음)를 문으로 만든다', () => {
    expect(gapDoors([seg(5, 2.5, 10.3, 2.5), seg(11.8, 2.5, 16, 2.5)])).toEqual([{ ...seg(10.3, 2.5, 11.8, 2.5), source: 'gap' }]);
    expect(gapDoors([seg(2.5, 0, 2.5, 4), seg(2.6, 5.5, 2.6, 9)])).toEqual([{ ...seg(2.55, 4, 2.55, 5.5), source: 'gap' }]);
  });
  test('0.3m 이하 끊김, 3m 넘는 끊김(문이 아니라 트인 곳), 다른 선 위의 벽은 문이 아니다', () => {
    expect(gapDoors([seg(0, 1, 4, 1), seg(4.3, 1, 8, 1)])).toEqual([]);
    expect(gapDoors([seg(0, 1, 4, 1), seg(7.1, 1, 9, 1)])).toEqual([]);
    expect(gapDoors([seg(0, 1, 4, 1), seg(5.5, 1.5, 9, 1.5)])).toEqual([]);
  });
  test('끊긴 자리를 수직 벽이 지나거나 닿으면 문이 아니다(벽이 만나는 자리)', () => {
    const walls = [seg(0, 5, 4, 5), seg(5.5, 5, 9, 5)];
    expect(gapDoors([...walls, seg(4.8, 2, 4.8, 8)])).toEqual([]);
    expect(gapDoors([...walls, seg(4.8, 2, 4.8, 5)])).toEqual([]);
    expect(gapDoors([...walls, seg(4.8, 0, 4.8, 3)])).toHaveLength(1); // 선에 닿지 않는 벽
  });
  test('가운데 벽이 있으면 이웃한 벽끼리만 본다', () => {
    expect(gapDoors([seg(0, 1, 2, 1), seg(8, 1, 9, 1), seg(3.5, 1, 6.5, 1)])).toEqual([
      { ...seg(2, 1, 3.5, 1), source: 'gap' },
      { ...seg(6.5, 1, 8, 1), source: 'gap' },
    ]);
  });
  test('1m 칸에 구우면 문 자리로 지나갈 수 있다(문이 없으면 막힌다)', () => {
    const walls = [seg(0, 2.5, 10.3, 2.5), seg(11.8, 2.5, 20, 2.5)];
    const lg = single(open(20, 5));
    const w = autoWalls({ 1: walls });
    // 문 없이 구우면 아래쪽(행 3~4)이 주 연결 지역과 떨어진다(위·아래 중 하나가 주 지역).
    const closed = bakeAll(lg, w);
    expect(inMain(closed, { layer: 0, col: 10, row: 0 }) && inMain(closed, { layer: 0, col: 10, row: 4 })).toBe(false);
    w.floors['1'].doors = gapDoors(walls);
    const opened = bakeAll(lg, w);
    expect(inMain(opened, { layer: 0, col: 10, row: 0 }) && inMain(opened, { layer: 0, col: 10, row: 4 })).toBe(true);
  });
});

describe('닫힌 영역 자동 열기', () => {
  // 행 0의 칸 0~7이 벽(행 1의 칸 0~8, 열 8의 행 0~1)으로 닫힌 방. 주 연결 지역 = 행 2~3과 열 9.
  const room = [seg(0, 1.5, 8.5, 1.5), seg(8.5, 0, 8.5, 1.5)];
  const lg = single(open(10, 4));

  test('닫힌 방 안의 지점에 가장 가까운 벽 한 칸(1m)을 문(source auto)으로 뚫는다', () => {
    const before = autoWalls({ 1: room });
    expect(inMain(bakeAll(lg, before), { layer: 0, col: 0, row: 0 })).toBe(false);
    const { walls, unreached } = openSealedRooms(lg, before, [{ name: 'p', cell: { layer: 0, col: 0, row: 0 } }]);
    expect(unreached).toEqual([]);
    expect(autoDoorCells(walls, '1')).toEqual([[[0, 1]]]);
    expect(inMain(bakeAll(lg, walls), { layer: 0, col: 0, row: 0 })).toBe(true);
    expect(before.floors['1'].doors).toEqual([]); // 원본은 그대로

    const other = openSealedRooms(lg, before, [{ name: 'q', cell: { layer: 0, col: 5, row: 0 } }]);
    expect(autoDoorCells(other.walls, '1')).toEqual([[[5, 1]]]);
  });
  test('이미 주 연결 지역에 닿는 지점은 그대로 둔다', () => {
    const before = autoWalls({ 1: room });
    const { walls, unreached } = openSealedRooms(lg, before, [{ name: 'p', cell: { layer: 0, col: 3, row: 3 } }]);
    expect(walls.floors['1'].doors).toEqual([]);
    expect(unreached).toEqual([]);
  });
  test('같은 방의 지점이 여럿이어도 문은 하나', () => {
    const { walls } = openSealedRooms(lg, autoWalls({ 1: room }), [
      { name: 'p', cell: { layer: 0, col: 0, row: 0 } },
      { name: 'q', cell: { layer: 0, col: 6, row: 0 } },
    ]);
    expect(autoDoorCells(walls, '1')).toHaveLength(1);
  });
  test('두 칸 두께의 벽은 닿을 때까지 뚫는다', () => {
    const thick = [...room, seg(0, 2.5, 9.5, 2.5), seg(9.5, 0, 9.5, 2.5)];
    const big = single(open(10, 8));
    const { walls, unreached } = openSealedRooms(big, autoWalls({ 1: thick }), [{ name: 'p', cell: { layer: 0, col: 2, row: 0 } }]);
    expect(unreached).toEqual([]);
    expect(autoDoorCells(walls, '1').flat().sort()).toEqual([[2, 1], [2, 2]]);
    expect(inMain(bakeAll(big, walls), { layer: 0, col: 2, row: 0 })).toBe(true);
  });
  test('벽 칸을 가장 적게 뚫는 길을 고른다(가까워도 두 칸 두께 벽보다 먼 한 칸 벽)', () => {
    // 아래쪽 벽은 두 칸 두께(행 1~2), 오른쪽 벽(열 8)은 한 칸. 지점 (0,0)에서는 아래가 가깝다.
    const walls = [...room, seg(0, 2.5, 7.5, 2.5)];
    const big = single(open(10, 8));
    const { walls: out } = openSealedRooms(big, autoWalls({ 1: walls }), [{ name: 'p', cell: { layer: 0, col: 0, row: 0 } }]);
    expect(autoDoorCells(out, '1')).toEqual([[[8, 0]]]);
  });
  test('잠긴 방(원래 0)으로 막힌 영역은 열지 않고 닿지 않은 지점으로 알린다', () => {
    // 행 0의 칸 0~2가 잠긴 방 칸(#)으로 둘러싸여 있다.
    const locked = single(gridFrom(['...#......', '####......', '..........', '..........']));
    const { walls, unreached } = openSealedRooms(locked, autoWalls({ 1: [] }), [
      { name: '안쪽', cell: { layer: 0, col: 1, row: 0 } },
      { name: '잠긴 칸', cell: { layer: 0, col: 3, row: 0 } },
    ]);
    expect(walls.floors['1'].doors).toEqual([]);
    expect(unreached.map((u) => u.name)).toEqual(['안쪽', '잠긴 칸']);
  });
  describe('외벽은 뚫지 않는다', () => {
    // 24×9 지상. 외벽 상자(열 5~13, 행 1~7), 실내 벽 열 9가 서쪽 방(열 6~8)과 동쪽 방(열 10~12)을 나눈다.
    // 출입구는 동쪽 외벽 (13,4). 서쪽 방의 지점 (6,4)는 외벽(열 5)이 가장 가깝다.
    const exterior = [seg(5.5, 1.5, 13.5, 1.5), seg(5.5, 7.5, 13.5, 7.5), seg(5.5, 1.5, 5.5, 7.5), seg(13.5, 1.5, 13.5, 7.5)];
    const building = (walls: Seg[], grid: CostGrid) => {
      const w = emptyWalls();
      w.floors['1'] = { status: 'auto', walls, doors: [], exterior, entrances: [seg(13.5, 4, 13.5, 5)] };
      return { lg: single(grid), w };
    };
    test('외벽 대신 실내 벽을 뚫는다', () => {
      const { lg: g, w } = building([seg(9.5, 1.5, 9.5, 7.5)], open(24, 9));
      const { walls, unreached } = openSealedRooms(g, w, [{ name: 'p', cell: { layer: 0, col: 6, row: 4 } }]);
      expect(unreached).toEqual([]);
      expect(autoDoorCells(walls, '1')).toEqual([[[9, 4]]]);
    });
    test('외벽 너머로만 나갈 수 있으면 열지 않고 알린다', () => {
      // 실내 벽 대신 열 9가 잠긴 방 칸(원래 0)이다.
      const rows = Array.from({ length: 9 }, (_, r) => (r >= 2 && r <= 6 ? '.........#..............' : '........................'));
      const { lg: g, w } = building([], gridFrom(rows));
      const { walls, unreached } = openSealedRooms(g, w, [{ name: 'p', cell: { layer: 0, col: 6, row: 4 } }]);
      expect(walls.floors['1'].doors).toEqual([]);
      expect(unreached).toHaveLength(1);
      expect(unreached[0].reason).toMatch(/외벽/);
    });
  });
  test('잠긴 방 칸은 지나지 않고 벽 쪽으로만 뚫는다', () => {
    // 행 0: 칸 0~3이 방. 오른쪽(칸 4)은 잠긴 방 칸, 아래(행 1)는 벽. 지점은 잠긴 칸 바로 옆 (3,0).
    const base = single(gridFrom(['....#.....', '..........', '..........', '..........']));
    const { walls, unreached } = openSealedRooms(base, autoWalls({ 1: [seg(0, 1.5, 4.5, 1.5)] }), [{ name: 'p', cell: { layer: 0, col: 3, row: 0 } }]);
    expect(unreached).toEqual([]);
    expect(autoDoorCells(walls, '1')).toEqual([[[3, 1]]]);
  });
  test('계단 링크 끝 칸이 벽에 덮이면 그 칸을 연다', () => {
    const before = autoWalls({ 1: [seg(0, 1.5, 10, 1.5)] });
    const { walls, unreached } = openSealedRooms(lg, before, [{ name: '계단', cell: { layer: 0, col: 4, row: 1 } }]);
    expect(unreached).toEqual([]);
    expect(autoDoorCells(walls, '1')).toEqual([[[4, 1]]]);
  });
  test('위층은 계단 링크로 지상과 이어진 지역이 주 연결 지역이다(층 원점 반영)', () => {
    // 2층 격자(원점 100,50): 열 3의 벽으로 왼쪽 방(열 0~2)이 닫힌다. 계단은 오른쪽 (5,0).
    const two: LayeredGrid = {
      layers: [
        { key: '1', grid: open(200, 60), originCol: 0, originRow: 0 },
        { key: '2', grid: open(7, 2), originCol: 100, originRow: 50 },
      ],
      links: [{ a: { layer: 0, col: 105, row: 50 }, b: { layer: 1, col: 5, row: 0 }, cost: 2, stair: 's' }],
    };
    const before = autoWalls({ 2: [seg(103.5, 50, 103.5, 52)] });
    const target = { layer: 1, col: 0, row: 1 };
    expect(inMain(bakeAll(two, before), target)).toBe(false);
    const { walls, unreached } = openSealedRooms(two, before, [{ name: 'p', cell: target }]);
    expect(unreached).toEqual([]);
    expect(autoDoorCells(walls, '2')).toEqual([[[103, 51]]]);
    expect(inMain(bakeAll(two, walls), target)).toBe(true);
  });
});

describe('리조트 지점 → 열어 줄 칸', () => {
  const poi = (id: number, sx: number, sy: number, floor: Poi['floor']): Poi => ({ id, kind: 'objective', sx, sy, floor, label: `p${id}` });
  // 지상 20×10, 2층 격자(원점 5,2, 6×4)의 (2,1)은 잠긴 방 칸.
  const base: LayeredGrid = {
    layers: [
      { key: '1', grid: open(20, 10), originCol: 0, originRow: 0 },
      { key: '2', grid: gridFrom(['......', '..#...', '......', '......']), originCol: 5, originRow: 2 },
    ],
    links: [{ a: { layer: 0, col: 6, row: 2 }, b: { layer: 1, col: 1, row: 0 }, cost: 2, stair: 'L' }],
  };
  const walls = autoWalls({ 2: [seg(5, 4.5, 11, 4.5)] }); // 2층 행 2(지상 기준 행 4)가 벽

  test('계단 링크 양 끝과 리조트 범위 안의 지점을 자기 층 칸으로 옮긴다', () => {
    const { targets, skipped } = resortTargets(base, walls, [poi(0, 8.5, 5.5, '2층'), poi(1, 6.5, 3.5, '지상'), poi(2, 1.5, 1.5, '지상')]);
    expect(targets).toEqual([
      { name: '계단 L 1층', cell: { layer: 0, col: 6, row: 2 } },
      { name: '계단 L 2층', cell: { layer: 1, col: 1, row: 0 } },
      { name: '#0 p0', cell: { layer: 1, col: 3, row: 3 } },
      { name: '#1 p1', cell: { layer: 0, col: 6, row: 3 } },
    ]); // #2는 리조트 범위 밖
    expect(skipped).toEqual([]);
  });
  test('벽 칸 위의 지점은 지점에서 가장 가까운 열린 이웃 칸으로 옮긴다', () => {
    // (8.5, 4.8)은 벽 칸(행 4) 안에서 아래쪽에 치우쳐 있다 → 아래 칸(행 5 = 2층 행 3).
    expect(resortTargets(base, walls, [poi(0, 8.5, 4.8, '2층')]).targets.at(-1)).toEqual({ name: '#0 p0', cell: { layer: 1, col: 3, row: 3 } });
    expect(resortTargets(base, walls, [poi(0, 8.5, 4.2, '2층')]).targets.at(-1)).toEqual({ name: '#0 p0', cell: { layer: 1, col: 3, row: 1 } });
  });
  test('잠긴 방·바닥 밖의 지점은 10m 안의 가장 가까운 열린 칸에서 검사한다(거리 행렬이 옮기는 칸)', () => {
    // (7.7, 3.5)는 잠긴 방 칸(2층 (2,1)) 안에서 동쪽에 치우쳐 있다 → 동쪽 칸 (3,1).
    const { targets, skipped } = resortTargets(base, walls, [poi(0, 7.7, 3.5, '2층')]);
    expect(targets.at(-1)).toEqual({ name: '#0 p0', cell: { layer: 1, col: 3, row: 1 } });
    expect(skipped).toEqual([]);
  });
  test('그 층 격자가 없거나 10m 안에 열린 칸이 없는 지점은 건너뛴다', () => {
    const far: LayeredGrid = {
      layers: [
        { key: '1', grid: open(40, 10), originCol: 0, originRow: 0 },
        { key: '2', grid: gridFrom(['..' + '#'.repeat(28)]), originCol: 5, originRow: 2 },
      ],
      links: [],
    };
    const { targets, skipped } = resortTargets(far, autoWalls({}), [poi(0, 30.5, 2.5, '2층'), poi(1, 7.5, 2.5, '3층')]);
    expect(targets).toEqual([]);
    expect(skipped.map((s) => s.name)).toEqual(['#0 p0', '#1 p1']);
  });
});

describe('닫힌 영역 검사와 거리 행렬이 같은 칸을 쓴다', () => {
  const poi = (sx: number, sy: number): Poi => ({ id: 0, kind: 'objective', sx, sy, floor: '2층', label: 'p0' });
  // 2층 격자(원점 100,50). 계단은 서쪽 끝 (0,0)이라 서쪽이 주 연결 지역이다.
  const two = (rows: string[]): LayeredGrid => ({
    layers: [
      { key: '1', grid: open(200, 60), originCol: 0, originRow: 0 },
      { key: '2', grid: gridFrom(rows), originCol: 100, originRow: 50 },
    ],
    links: [{ a: { layer: 0, col: 100, row: 50 }, b: { layer: 1, col: 0, row: 0 }, cost: 2, stair: 's' }],
  });
  const snappedAfter = (base: LayeredGrid, w: ResortWalls, p: Poi) => {
    const { targets } = resortTargets(base, w, [p]);
    const opened = openSealedRooms(base, w, targets);
    return { target: targets.at(-1)!.cell, walls: opened.walls, snapped: buildDistanceMatrix(bakeAll(base, opened.walls), [p], 'b').meta.snapped[0] };
  };
  test('벽 칸 위의 지점: 지점이 있는 쪽 방의 칸', () => {
    // 열 3의 벽(행 0~1), 행 2는 트여 있다. 지점은 벽 칸 (3,0) 안에서 동쪽에 치우쳐 있다.
    const r = snappedAfter(two(['.......', '.......', '.......']), autoWalls({ 2: [seg(103.4, 50, 103.4, 52)] }), poi(103.7, 50.5));
    expect(r.target).toEqual({ layer: 1, col: 4, row: 0 });
    expect(r.snapped).toEqual(r.target);
  });
  test('바닥 밖의 지점: 가장 가까운 방이 닫혀 있으면 열고 그 방의 칸에 둔다', () => {
    // 열 3의 벽으로 동쪽 방(열 4~5)이 닫혀 있다. 지점은 그 옆 바닥 밖 칸(열 6).
    const r = snappedAfter(two(['......#']), autoWalls({ 2: [seg(103.5, 50, 103.5, 51)] }), poi(106.3, 50.5));
    expect(autoDoorCells(r.walls, '2')).toEqual([[[103, 50]]]);
    expect(r.snapped).toEqual({ layer: 1, col: 5, row: 0 });
  });
});
