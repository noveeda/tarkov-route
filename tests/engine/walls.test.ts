// tests/engine/walls.test.ts — 리조트 벽·문 굽기
import { distancesFrom } from '../../src/engine/dijkstra';
import { bakeApplied, bakeWalls, emptyWalls, parseWalls, serializeWalls, supercoverCells, type ResortWalls } from '../../src/engine/walls';
import { gridFrom } from './helpers';

const seg = (ax: number, ay: number, bx: number, by: number) => ({ a: { sx: ax, sy: ay }, b: { sx: bx, sy: by } });
const open = (w: number, h: number) => gridFrom(Array.from({ length: h }, () => '.'.repeat(w)));
const at = (g: ReturnType<typeof open>, col: number, row: number) => g.costs[row * g.width + col];

describe('빈틈 없는 칸 채우기', () => {
  test('수직 선분은 그 열의 칸들', () => {
    expect(supercoverCells(seg(2.5, 0.5, 2.5, 3.5), 1)).toEqual([
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ]);
  });
  test('대각선이 칸 모서리를 지나면 양옆 칸도 넣는다(4방향으로 끊김 없음)', () => {
    const cells = supercoverCells(seg(0, 0, 3, 3), 1);
    const has = (c: number, r: number) => cells.some(([x, y]) => x === c && y === r);
    for (let i = 0; i < 3; i++) expect(has(i, i)).toBe(true);
    // 모서리 (1,1)을 지날 때 (1,0) 또는 (0,1) 중 하나 이상
    expect(has(1, 0) || has(0, 1)).toBe(true);
    expect(has(2, 1) || has(1, 2)).toBe(true);
  });
});

describe('벽 굽기', () => {
  test('대각선 벽 사이로 새지 않는다', () => {
    const g = open(8, 8);
    const baked = bakeWalls(g, 0, 0, { walls: [seg(0, 0, 8, 8)], doors: [] });
    // 벽 위쪽 (6,1)에서 아래쪽 (1,6)으로 가지 못한다.
    expect(distancesFrom(baked, 6, 1).dist[6 * 8 + 1]).toBe(Infinity);
    expect(g.costs.every((c) => c === 10)).toBe(true); // 원본은 그대로
  });
  test('완만한 기울기의 벽도 새지 않는다(칸 중심 샘플링이면 틈이 생기는 경우)', () => {
    const g = open(12, 6);
    const baked = bakeWalls(g, 0, 0, { walls: [seg(0, 0.2, 12, 4.9)], doors: [] });
    // 벽 위 (11,0)에서 벽 아래 (0,5)로 가지 못한다.
    expect(distancesFrom(baked, 11, 0).dist[5 * 12 + 0]).toBe(Infinity);
  });
  test('문 선분 칸은 원래 값으로 되돌린다', () => {
    const g = open(7, 5);
    const baked = bakeWalls(g, 0, 0, { walls: [seg(3.5, 0, 3.5, 5)], doors: [seg(3.5, 2, 3.5, 3)] });
    expect(at(baked, 3, 0)).toBe(0);
    expect(at(baked, 3, 2)).toBe(10);
    expect(distancesFrom(baked, 0, 0).dist[4 * 7 + 6]).toBeLessThan(Infinity);
  });
  test('잠긴 방(원래 0)은 문으로도 열리지 않는다', () => {
    const g = gridFrom(['...#...', '...#...', '...#...']);
    const baked = bakeWalls(g, 0, 0, { walls: [], doors: [seg(3.5, 0, 3.5, 3)] });
    expect([0, 1, 2].map((r) => at(baked, 3, r))).toEqual([0, 0, 0]);
  });
  test('원점이 있는 층 격자는 SVG 좌표를 층 칸으로 옮긴다', () => {
    const g = open(4, 4);
    const baked = bakeWalls(g, 10, 20, { walls: [seg(11.5, 20, 11.5, 24)], doors: [] });
    expect([0, 1, 2, 3].map((r) => at(baked, 1, r))).toEqual([0, 0, 0, 0]);
    expect(at(baked, 0, 0)).toBe(10);
  });
});

describe('외벽과 출입구(1층)', () => {
  // 열 3의 외벽(행 0~4), 출입구는 행 2.
  const exterior = [seg(3.5, 0, 3.5, 5)];
  const entrance = seg(3.5, 2, 3.5, 3);

  test('출입구가 없으면 외벽을 굽지 않는다', () => {
    const g = open(7, 5);
    const baked = bakeWalls(g, 0, 0, { walls: [], doors: [], exterior, entrances: [] });
    expect([0, 1, 2, 3, 4].map((r) => at(baked, 3, r))).toEqual([10, 10, 10, 10, 10]);
  });
  test('출입구가 있으면 외벽을 굽고 출입구 자리만 연다', () => {
    const g = open(7, 5);
    const baked = bakeWalls(g, 0, 0, { walls: [], doors: [], exterior, entrances: [entrance] });
    expect([0, 1, 2, 3, 4].map((r) => at(baked, 3, r))).toEqual([0, 0, 10, 0, 0]);
  });
  test('실내 문(doors)은 외벽을 열지 않는다', () => {
    const g = open(7, 5);
    const baked = bakeWalls(g, 0, 0, { walls: [], doors: [seg(3.5, 0, 3.5, 1)], exterior, entrances: [entrance] });
    expect(at(baked, 3, 0)).toBe(0);
  });
  test('JSON 왕복에서 외벽·출입구를 지키고, 없는 층에는 쓰지 않는다', () => {
    const w: ResortWalls = emptyWalls();
    w.floors['1'] = { status: 'auto', walls: [], doors: [], exterior: [seg(0, 0, 4.123, 0)], entrances: [seg(1, 0, 2.5, 0)] };
    const text = serializeWalls(w);
    const back = parseWalls(text);
    expect(back.floors['1'].exterior).toEqual([seg(0, 0, 4.12, 0)]);
    expect(back.floors['1'].entrances).toEqual([seg(1, 0, 2.5, 0)]);
    expect(back.floors['2'].exterior).toBeUndefined();
    expect(text.match(/"exterior"/g)).toHaveLength(1);
  });
});

describe('반영하는 층만 굽기', () => {
  test('draft면 같은 격자, auto·reviewed면 구운 격자', () => {
    const g = open(4, 2);
    const w = emptyWalls();
    w.floors['1'].walls = [seg(1.5, 0, 1.5, 2)];
    expect(bakeApplied(g, 0, 0, w, '1')).toBe(g);
    w.floors['1'].status = 'reviewed';
    expect(at(bakeApplied(g, 0, 0, w, '1'), 1, 0)).toBe(0);
    w.floors['1'].status = 'auto';
    expect(at(bakeApplied(g, 0, 0, w, '1'), 1, 0)).toBe(0);
  });
});

describe('JSON 읽기·쓰기', () => {
  test('왕복하면 같고, 숫자는 소수 둘째 자리까지', () => {
    const w: ResortWalls = emptyWalls();
    w.floors['2'] = { status: 'reviewed', walls: [seg(1.234, 2, 3, 4.5678)], doors: [seg(0, 0, 1, 0)] };
    const text = serializeWalls(w);
    const back = parseWalls(text);
    expect(back.floors['2'].status).toBe('reviewed');
    expect(back.floors['2'].walls).toEqual([seg(1.23, 2, 3, 4.57)]);
    expect(back.floors['2'].doors).toEqual([seg(0, 0, 1, 0)]);
    expect(parseWalls(serializeWalls(back))).toEqual(back);
    expect(Object.keys(back.floors).sort()).toEqual(['1', '2', '3', 'U']);
  });
  test('auto 상태와 문의 출처(source)를 지킨다', () => {
    const w: ResortWalls = emptyWalls();
    w.floors['3'] = {
      status: 'auto',
      walls: [seg(0, 0, 4, 0)],
      doors: [{ ...seg(1, 0, 2, 0), source: 'gap' }, { ...seg(3.25, 0.5, 3.75, 0.5), source: 'auto' }, seg(5, 0, 6, 0)],
    };
    const back = parseWalls(serializeWalls(w));
    expect(back.floors['3']).toEqual(w.floors['3']);
    expect(() => parseWalls('{"version":1,"floors":{"2":{"status":"auto","walls":[],"doors":[{"a":{"sx":0,"sy":0},"b":{"sx":1,"sy":0},"source":"x"}]}}}')).toThrow(/source/);
  });
  test('형식이 틀리면 멈춘다', () => {
    expect(() => parseWalls('{"version":2,"floors":{}}')).toThrow(/version/);
    expect(() => parseWalls('{"version":1,"floors":{"2":{"status":"x","walls":[],"doors":[]}}}')).toThrow(/status/);
  });
});
