// tests/scripts/build-distance-matrix.test.ts
import { buildDistanceMatrix } from '../../scripts/build-distance-matrix';
import type { Poi, PoiKind } from '../../src/data/types';
import type { LayeredGrid } from '../../src/engine/layered';
import { gridFrom } from '../engine/helpers';

// 칸 (col,row)의 중심에 놓인 지점.
function poi(id: number, kind: PoiKind, col: number, row: number): Poi {
  return { id, kind, sx: col + 0.5, sy: row + 0.5, floor: '지상', label: `p${id}` };
}

const grid = gridFrom(['.....', '.###.', '.#.#.', '.###.', '.....']);
const pois = [
  poi(0, 'spawn', 0, 0),
  poi(1, 'objective', 4, 0),
  poi(2, 'objective', 2, 2), // 담에 둘러싸인 한 칸짜리 지역
  poi(3, 'exit', 4, 4),
  poi(4, 'spawn', 0, 4),
];
const { meta, dist } = buildDistanceMatrix(grid, pois, '2026-11-10T00:00:00.000Z');
const n = pois.length;
const at = (i: number, j: number) => dist[i * n + j];

test('n과 행렬 크기, 짝이 되는 quests.json의 빌드 시각', () => {
  expect(meta.n).toBe(n);
  expect(meta.questsBuiltAt).toBe('2026-11-10T00:00:00.000Z');
  expect(dist.length).toBe(n * n);
});

test('대칭이고 대각선 0', () => {
  for (let i = 0; i < n; i++) {
    expect(at(i, i)).toBe(0);
    for (let j = 0; j < n; j++) expect(at(i, j)).toBe(at(j, i));
  }
});

test('둘러싸인 목표는 보정 불가가 아니라 가장 큰 지역으로 옮겨진다', () => {
  expect(meta.snapped[2]).not.toBeNull();
  expect(meta.snapped[2]).not.toEqual({ col: 2, row: 2 });
  expect(meta.snapped[2]).toEqual({ col: 2, row: 0 }); // 거리가 같으면 row가 작은 쪽
  expect(meta.snapped[0]).toEqual({ col: 0, row: 0 });
});

test('스폰끼리는 Infinity', () => {
  expect(at(0, 4)).toBe(Infinity);
});

test('거리 값', () => {
  expect(at(0, 1)).toBeCloseTo(4);
  expect(at(1, 3)).toBeCloseTo(4);
  expect(at(0, 2)).toBeCloseTo(2); // 옮긴 칸 (2,0)까지
  expect(at(4, 3)).toBeCloseTo(4);
});

test('반경 밖이면 null과 Infinity', () => {
  // 막힌 칸 35개 뒤에야 통과 가능한 칸이 있다. 0번 지점에서 35칸이라 목표 반경 30 밖이다.
  const far = gridFrom(['#'.repeat(35) + '.']);
  const r = buildDistanceMatrix(far, [poi(0, 'objective', 0, 0), poi(1, 'exit', 35, 0)], '');
  expect(r.meta.snapped[0]).toBeNull();
  expect(r.meta.snapMeters[0]).toBeNull();
  expect(r.meta.snapped[1]).toEqual({ col: 35, row: 0 });
  expect([...r.dist]).toEqual([Infinity, Infinity, Infinity, 0]);
});

describe('막힌 주머니 안의 지점 (큰 지역까지 16칸)', () => {
  // 0열은 한 칸짜리 주머니, 16~20열이 가장 큰 지역이다. 0열 중심에서 16열 중심까지 16m.
  const pocket = gridFrom(['.' + '#'.repeat(15) + '.....']);
  const r = buildDistanceMatrix(pocket, [poi(0, 'objective', 0, 0), poi(1, 'spawn', 0, 0), poi(2, 'exit', 20, 0)], '');
  const d = (i: number, j: number) => r.dist[i * 3 + j];

  test('목표는 30m 반경으로 다시 찾아 옮긴다', () => {
    expect(r.meta.snapped[0]).toEqual({ col: 16, row: 0 });
    expect(r.meta.snapMeters[0]).toBeCloseTo(16);
    expect(r.meta.snapMeters[0]).toBeGreaterThan(10);
    expect(d(0, 2)).toBeCloseTo(4);
    expect(d(0, 0)).toBe(0);
  });

  test('스폰은 10m만 보므로 null과 Infinity', () => {
    expect(r.meta.snapped[1]).toBeNull();
    expect(r.meta.snapMeters[1]).toBeNull();
    for (let j = 0; j < 3; j++) {
      expect(d(1, j)).toBe(Infinity);
      expect(d(j, 1)).toBe(Infinity);
    }
  });

  test('제자리 지점의 snapMeters는 원래 위치에서 칸 중심까지 거리', () => {
    expect(r.meta.snapMeters[2]).toBe(0);
  });
});

describe('스폰 무리의 중심을 옮길 수 없을 때', () => {
  // 0열 주머니에 중심이 있고, 멤버는 17열·20열(큰 지역)과 0열에 있다.
  const pocket = gridFrom(['.' + '#'.repeat(15) + '.....']);
  const spawn = (memberCols: number[]): Poi => ({
    ...poi(0, 'spawn', 0, 0),
    members: memberCols.length,
    memberPoints: memberCols.map((c) => ({ sx: c + 0.5, sy: 0.5 })),
  });

  test('옮길 수 있는 멤버 중 중심에 가장 가까운 멤버 위치로 옮긴다', () => {
    const r = buildDistanceMatrix(pocket, [spawn([20, 0, 17]), poi(1, 'exit', 20, 0)], '');
    expect(r.meta.snapped[0]).toEqual({ col: 17, row: 0 });
    expect(r.meta.snapMeters[0]).toBeCloseTo(17); // 중심에서 잰 거리
    expect(r.dist[1]).toBeCloseTo(3);
  });

  test('멤버도 모두 옮길 수 없으면 null', () => {
    const r = buildDistanceMatrix(pocket, [spawn([0]), poi(1, 'exit', 20, 0)], '');
    expect(r.meta.snapped[0]).toBeNull();
  });
});

describe('막힌 칸(벽) 위의 지점', () => {
  // 칸 (1,0)이 벽. 양옆 (0,0)·(2,0)과 아래 (1,1)이 모두 같은 지역이다.
  const walled = gridFrom(['.#.', '...']);
  const on = (sx: number): Poi => ({ id: 0, kind: 'objective', sx, sy: 0.5, floor: '지상', label: 'p0' });
  test('칸 번호가 아니라 지점의 위치에서 가까운 쪽 칸으로 옮긴다', () => {
    expect(buildDistanceMatrix(walled, [on(1.7)], 'b').meta.snapped[0]).toEqual({ col: 2, row: 0 });
    expect(buildDistanceMatrix(walled, [on(1.3)], 'b').meta.snapped[0]).toEqual({ col: 0, row: 0 });
  });
  test('층 격자에서도 지점이 있는 쪽 칸으로 옮긴다', () => {
    const lg: LayeredGrid = {
      layers: [
        { key: '1', grid: gridFrom(Array(3).fill('........')), originCol: 0, originRow: 0 },
        { key: '2', grid: gridFrom(['.#..', '....', '....']), originCol: 2, originRow: 0 },
      ],
      links: [{ a: { layer: 0, col: 3, row: 1 }, b: { layer: 1, col: 1, row: 1 }, cost: 2, stair: 's' }],
    };
    const p: Poi = { id: 0, kind: 'objective', sx: 3.7, sy: 0.5, floor: '2층', label: 'p0' }; // 2층 칸 (1,0) = 벽, 동쪽으로 치우침
    expect(buildDistanceMatrix(lg, [p], 'b').meta.snapped[0]).toEqual({ layer: 1, col: 2, row: 0 });
  });
});

describe('층 격자 묶음', () => {
  // 지상 8×3, 2층 4×3(원점 (2,0), 바닥은 가운데 2×3), 계단은 지상 (3,1) ↔ 2층 (1,1).
  const lg: LayeredGrid = {
    layers: [
      { key: '1', grid: gridFrom(['........', '........', '........']), originCol: 0, originRow: 0 },
      { key: '2', grid: gridFrom(['#..#', '#..#', '#..#']), originCol: 2, originRow: 0 },
    ],
    links: [{ a: { layer: 0, col: 3, row: 1 }, b: { layer: 1, col: 1, row: 1 }, cost: 2, stair: 's' }],
  };
  const at2 = (col: number, row: number, id: number, floor: Poi['floor']): Poi => ({ ...poi(id, 'objective', col, row), floor });
  const layered = [
    at2(0, 1, 0, '지상'),
    at2(4, 1, 1, '2층'), // 2층 바닥 위
    at2(7, 1, 2, '2층'), // 층 격자 범위 밖(실외)
    at2(4, 1, 3, '3층'), // 3층 격자가 없음
  ];
  const r = buildDistanceMatrix(lg, layered, 'b');
  const d = (i: number, j: number) => r.dist[i * layered.length + j];

  test('미션 지점을 자기 층에 두고, 지상은 layer를 적지 않는다', () => {
    expect(r.meta.snapped[0]).toEqual({ col: 0, row: 1 });
    expect(r.meta.snapped[1]).toEqual({ layer: 1, col: 2, row: 1 });
  });
  test('층을 오가는 거리 = 평면 거리 + 계단 비용', () => {
    // 지상 (0,1) → (3,1) 3m, 계단 2, 2층 (1,1) → (2,1) 1m
    expect(d(0, 1)).toBeCloseTo(6, 5);
  });
  test('범위 밖이거나 그 층 격자가 없으면 지상에 두고 사유를 남긴다', () => {
    expect(r.meta.snapped[2]).toEqual({ col: 7, row: 1 });
    expect(r.meta.snapped[3]).toEqual({ col: 4, row: 1 });
    expect(r.floorFallbacks.map((f) => f.id)).toEqual([2, 3]);
    expect(r.floorFallbacks[0].reason).toMatch(/범위 밖/);
    expect(r.floorFallbacks[1].reason).toMatch(/층 격자 없음/);
  });
  // 층 격자 범위 안이지만 바닥(2층 칸 (1~2, *))에서 멀리 떨어진 실외 점.
  const wide = (floorRow: string): LayeredGrid => ({
    layers: [
      { key: '1', grid: gridFrom(Array(3).fill('.'.repeat(20))), originCol: 0, originRow: 0 },
      { key: '2', grid: gridFrom(Array(3).fill(floorRow)), originCol: 2, originRow: 0 },
    ],
    links: [{ a: { layer: 0, col: 3, row: 1 }, b: { layer: 1, col: 1, row: 1 }, cost: 2, stair: 's' }],
  });
  test('그 층 바닥에서 10m 넘게 떨어진 점은 지상에 둔다', () => {
    const off = buildDistanceMatrix(wide('#..' + '#'.repeat(15)), [at2(0, 1, 0, '지상'), at2(18, 1, 1, '2층')], 'b');
    expect(off.meta.snapped[1]).toEqual({ col: 18, row: 1 });
    expect(off.floorFallbacks[0].reason).toMatch(/바닥 밖/);
  });
  test('잠긴 방처럼 바닥 칸이 아니어도 10m 안에 그 층 바닥이 있으면 그 층에 둔다', () => {
    const near = buildDistanceMatrix(wide('#..' + '#'.repeat(15)), [at2(0, 1, 0, '지상'), at2(10, 1, 1, '2층')], 'b');
    expect(near.meta.snapped[1]).toEqual({ layer: 1, col: 2, row: 1 });
    expect(near.floorFallbacks).toEqual([]);
  });
});
