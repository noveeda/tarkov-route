// tests/scripts/build-distance-matrix.test.ts
import { buildDistanceMatrix } from '../../scripts/build-distance-matrix';
import type { Poi, PoiKind } from '../../src/data/types';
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
