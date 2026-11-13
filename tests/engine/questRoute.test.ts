// tests/engine/questRoute.test.ts
import { buildDistanceMatrix } from '../../scripts/build-distance-matrix';
import type { MapData, MatrixMeta, Objective, Poi, PoiKind, Quest } from '../../src/data/types';
import { buildKit, planQuestRoute, type QuestRoute } from '../../src/engine/questRoute';
import type { LayeredGrid } from '../../src/engine/layered';
import { gridFrom } from './helpers';

// 21 × 11 빈 격자(cellSize 1). 비용 10이라 환산 거리 = 실제 길이.
const grid = gridFrom(Array.from({ length: 11 }, () => '.'.repeat(21)));

function poi(id: number, kind: PoiKind, col: number, row: number, extra?: Partial<Poi>): Poi {
  return { id, kind, sx: col + 0.5, sy: row + 0.5, floor: '지상', label: `p${id}`, ...extra };
}

const pois: Poi[] = [
  poi(0, 'spawn', 1, 5),
  poi(1, 'spawn', 19, 1),
  poi(2, 'objective', 5, 5), // o1a
  poi(3, 'objective', 10, 5), // o1b
  poi(4, 'objective', 14, 9), // o2a 후보(먼 쪽)
  poi(5, 'objective', 6, 2), // o2a 후보(가까운 쪽)
  poi(6, 'objective', 8, 8), // o4a (보정 불가로 만든다)
  poi(7, 'objective', 12, 2), // o4b (도달 불가로 만든다)
  poi(8, 'objective', 3, 3), // o4c
  poi(9, 'exit', 20, 5, { exitKey: 'East' }),
  poi(10, 'exit', 0, 10, { exitKey: 'SouthWest' }),
  poi(11, 'exit', 10, 0, { exitKey: 'North_coop', conditional: true }),
];
const E1 = 9;
const E2 = 10;
const E3 = 11;

function obj(id: string, taskId: string, kind: Objective['kind'], extra?: Partial<Objective>): Objective {
  return { id, taskId, type: 'visit', kind, description: id, optional: false, candidates: [], keys: [], ...extra };
}

function quest(id: string, objectives: Objective[]): Quest {
  return { id, name: id, trader: 't', minPlayerLevel: 1, kappa: false, wikiLink: '', objectives, otherMapObjectives: 0 };
}

const data: MapData = {
  mapId: 'shoreline',
  builtAt: '',
  source: '',
  pois,
  transits: [],
  quests: [
    quest('q1', [
      obj('o1a', 'q1', 'route', { candidates: [2] }),
      obj('o1b', 'q1', 'route', { candidates: [3] }),
      obj('o1c', 'q1', 'onTheWay', { type: 'shoot' }),
      obj('o1d', 'q1', 'offRaid', { type: 'giveItem' }),
    ]),
    quest('q2', [obj('o2a', 'q2', 'route', { candidates: [4, 5] })]),
    quest('q3', [obj('o3a', 'q3', 'onTheWay', { type: 'findItem' }), obj('o3b', 'q3', 'offRaid', { type: 'giveItem' })]),
    quest('q4', [
      obj('o4a', 'q4', 'route', { candidates: [6] }),
      obj('o4b', 'q4', 'route', { candidates: [7] }),
      obj('o4c', 'q4', 'route', { candidates: [8] }),
    ]),
    quest('q5', [obj('o5a', 'q5', 'onTheWay', { type: 'extract', exitKey: 'North_coop' })]),
    quest('q6', [obj('o6a', 'q6', 'onTheWay', { type: 'extract', exitKey: 'Nowhere' })]),
  ],
};

const built = buildDistanceMatrix(grid, pois, data.builtAt);
const n = pois.length;

// 시험마다 고칠 수 있게 복사본을 만든다.
function matrix(): { meta: MatrixMeta; dist: Float32Array } {
  return {
    meta: { ...built.meta, snapped: [...built.meta.snapped], snapMeters: [...built.meta.snapMeters] },
    dist: built.dist.slice(),
  };
}

// 지점 i를 보정 불가로 만든다(빌드 스크립트와 같은 모양).
function unsnap(m: { meta: MatrixMeta; dist: Float32Array }, i: number): void {
  m.meta.snapped[i] = null;
  m.meta.snapMeters[i] = null;
  for (let j = 0; j < n; j++) {
    m.dist[i * n + j] = Infinity;
    m.dist[j * n + i] = Infinity;
  }
}

function plan(taskIds: string[], done: string[] = [], m = matrix(), spawn = 0): QuestRoute {
  return planQuestRoute(data, m.meta, m.dist, grid, spawn, taskIds, done);
}

const centre = (i: number) => ({ sx: pois[i].sx, sy: pois[i].sy, floor: '1' });
const polylineLength = (legs: QuestRoute['legs']) =>
  legs.reduce((sum, leg) => sum + leg.slice(1).reduce((s, p, k) => s + Math.hypot(p.sx - leg[k].sx, p.sy - leg[k].sy), 0), 0);

test('루트 순서와 경로선이 이어진다', () => {
  const r = plan(['q1']);
  expect(r.spawnPoiId).toBe(0);
  expect(r.stops.map((s) => [s.objectiveId, s.taskId, s.poiId])).toEqual([
    ['o1a', 'q1', 2],
    ['o1b', 'q1', 3],
  ]);
  expect(r.exitPoiId).toBe(E1);
  expect(r.exitRestricted).toBe(false);
  expect(r.exitRestrictionMissing).toBe(false);
  expect(r.legs).toHaveLength(3);
  expect(r.legs[0][0]).toEqual(centre(0));
  expect(r.legs[0].at(-1)).toEqual(centre(2));
  expect(r.legs[1].at(-1)).toEqual(centre(3));
  expect(r.legs[2].at(-1)).toEqual(centre(E1));
  for (let k = 1; k < r.legs.length; k++) expect(r.legs[k][0]).toEqual(r.legs[k - 1].at(-1));
  expect(r.totalMeters).toBeCloseTo(19, 6);
  expect(r.totalMeters).toBeCloseTo(polylineLength(r.legs), 6);
  expect(r.onTheWay).toEqual(['o1c']);
  expect(r.offRaid).toEqual(['o1d']);
  expect(r.unreachable).toEqual([]);
});

test('완료한 목표는 루트와 목록에서 빠진다', () => {
  const r = plan(['q1'], ['o1a', 'o1c', 'o1d']);
  expect(r.stops.map((s) => s.objectiveId)).toEqual(['o1b']);
  expect(r.legs).toHaveLength(2);
  expect(r.legs[0].at(-1)).toEqual(centre(3));
  expect(r.onTheWay).toEqual([]);
  expect(r.offRaid).toEqual([]);
});

test('후보 2개 중 가까운 쪽을 고른다', () => {
  const r = plan(['q2']);
  expect(r.stops).toEqual([{ objectiveId: 'o2a', taskId: 'q2', poiId: 5, approx: false }]);
  expect(r.exitPoiId).toBe(E2);
});

test('루트로 갈 목표가 없으면 스폰에서 가장 가까운 탈출구로 간다', () => {
  const r = plan(['q3']);
  expect(r.stops).toEqual([]);
  expect(r.exitPoiId).toBe(E2);
  expect(r.legs).toHaveLength(1);
  expect(r.legs[0][0]).toEqual(centre(0));
  expect(r.legs[0].at(-1)).toEqual(centre(E2));
  expect(r.totalMeters).toBeCloseTo(4 + Math.SQRT2, 6);
  expect(r.onTheWay).toEqual(['o3a']);
  expect(r.offRaid).toEqual(['o3b']);
  expect(r.unreachable).toEqual([]);
});

test('보정 불가 후보만 있는 목표와 도달 불가 목표는 unreachable이고 나머지는 계산한다', () => {
  const m = matrix();
  // o4a: 후보가 하나도 안 남음. 행렬 값과 상관없이 snapped만 보고 판단해야 한다.
  m.meta.snapped[6] = null;
  m.meta.snapMeters[6] = null;
  // o4b: 보정은 됐지만 다른 지점과 이어지지 않음(풀이기가 unreachableGroups로 돌려준다)
  for (let j = 0; j < n; j++) {
    if (j === 7) continue;
    m.dist[7 * n + j] = Infinity;
    m.dist[j * n + 7] = Infinity;
  }
  const r = plan(['q4', 'q1'], [], m);
  expect(r.unreachable.sort()).toEqual(['o4a', 'o4b']);
  expect(r.stops.map((s) => s.objectiveId).sort()).toEqual(['o1a', 'o1b', 'o4c']);
  expect(r.stops.find((s) => s.objectiveId === 'o4c')!.poiId).toBe(8);
  expect(r.exitPoiId).not.toBeNull();
  for (let k = 1; k < r.legs.length; k++) expect(r.legs[k][0]).toEqual(r.legs[k - 1].at(-1));
});

test('걸어서 못 가는 곳(noWalk)의 목표는 후보가 보정돼 있어도 루트에 넣지 않고 unreachable', () => {
  const walled: MapData = {
    ...data,
    quests: data.quests.map((q) => ({
      ...q,
      objectives: q.objectives.map((o) => (o.id === 'o1a' ? { ...o, noWalk: 'Depot: 걸어서 못 감' } : o)),
    })),
  };
  const m = matrix();
  const r = planQuestRoute(walled, m.meta, m.dist, grid, 0, ['q1'], []);
  expect(r.stops.map((s) => s.objectiveId)).toEqual(['o1b']);
  expect(r.unreachable).toEqual(['o1a']);
});

test('스폰을 보정할 수 없으면 정류장 없이 모든 루트 목표가 unreachable', () => {
  const m = matrix();
  unsnap(m, 0);
  const r = plan(['q1', 'q2'], ['o1b'], m);
  expect(r.stops).toEqual([]);
  expect(r.exitPoiId).toBeNull();
  expect(r.legs).toEqual([]);
  expect(r.totalMeters).toBe(0);
  expect(r.unreachable).toEqual(['o1a', 'o2a']);
  expect(r.onTheWay).toEqual(['o1c']);
});

test('10 m 넘게 옮긴 지점은 approx', () => {
  const m = matrix();
  m.meta.snapMeters[2] = 15;
  const r = plan(['q1'], [], m);
  expect(r.stops.map((s) => s.approx)).toEqual([true, false]);
});

test('exitKey가 있으면 그 탈출구로 간다(조건부여도)', () => {
  const r = plan(['q3', 'q5']);
  expect(r.exitPoiId).toBe(E3);
  expect(r.exitRestricted).toBe(true);
  expect(r.exitRestrictionMissing).toBe(false);
  expect(r.legs[0].at(-1)).toEqual(centre(E3));
  expect(r.onTheWay).toEqual(['o3a', 'o5a']);
});

test('완료한 탈출 목표는 탈출구를 제한하지 않는다', () => {
  const r = plan(['q3', 'q5'], ['o5a']);
  expect(r.exitPoiId).toBe(E2);
  expect(r.exitRestricted).toBe(false);
});

test('exitKey에 맞는 탈출구가 없으면 제한하지 않고 exitRestrictionMissing', () => {
  const r = plan(['q3', 'q6']);
  expect(r.exitPoiId).toBe(E2);
  expect(r.exitRestricted).toBe(false);
  expect(r.exitRestrictionMissing).toBe(true);
});

test('조건부 탈출구는 기본 후보가 아니다', () => {
  // 스폰 1(19,1)에서는 조건부 E3(10,0)이 E1(20,5)보다 멀지만, 둘을 비교할 수 있게 E1을 막는다.
  const m = matrix();
  unsnap(m, E1);
  const r = plan(['q3'], [], m, 1);
  expect(r.exitPoiId).toBe(E2);
});

describe('buildKit', () => {
  const kitData: MapData = {
    ...data,
    quests: [
      quest('k1', [
        obj('a', 'k1', 'route', {
          type: 'mark',
          keys: [['키1', '키2'], ['키3']],
          markerItem: { id: 'm', name: '마커', count: 1 },
        }),
        obj('b', 'k1', 'route', {
          type: 'mark',
          keys: [['키2', '키1']],
          markerItem: { id: 'm', name: '마커', count: 1 },
        }),
        obj('c', 'k1', 'route', { type: 'plantItem', plantItems: [{ id: 'p', name: '설치', count: 1 }] }),
        // 찾기와 건네기가 같은 아이템을 가리킨다: 퀘스트 안에서는 큰 수 하나만 센다.
        obj('d', 'k1', 'onTheWay', { type: 'findItem', findItems: [{ id: 'f', name: 'FIR', count: 4, fir: true }] }),
        obj('e', 'k1', 'offRaid', {
          type: 'giveItem',
          findItems: [
            { id: 'f', name: 'FIR', count: 3, fir: true },
            { id: 'g', name: '그냥', count: 2, fir: false },
          ],
        }),
        obj('s1', 'k1', 'onTheWay', {
          type: 'shoot',
          shoot: { targets: ['스캐브', '스캐브', '저격수'], count: 10, weapons: ['AKM', 'AK-74', 'AKM'], wearing: [['6B43']], zoneNames: [] },
        }),
      ]),
      quest('k2', [
        obj('h', 'k2', 'route', { type: 'plantItem', keys: [['키4']], plantItems: [{ id: 'p', name: '설치', count: 2 }] }),
        obj('i', 'k2', 'onTheWay', { type: 'findItem', findItems: [{ id: 'f', name: 'FIR', count: 1, fir: true }] }),
        obj('s2', 'k2', 'onTheWay', {
          type: 'shoot',
          shoot: { targets: ['스캐브'], count: 5, weapons: [], wearing: [['UNTAR', 'MF-UN'], ['6B43']], zoneNames: [] },
        }),
      ]),
      quest('k3', [obj('j', 'k3', 'route', { keys: [['안 고른 키']] })]),
    ],
  };

  test('열쇠 중복 제거, 아이템 합산, 사격 조건 문장', () => {
    const kit = buildKit(kitData, ['k1', 'k2'], []);
    expect(kit.keys).toEqual([
      { names: ['키1', '키2'], taskIds: ['k1'] },
      { names: ['키3'], taskIds: ['k1'] },
      { names: ['키4'], taskIds: ['k2'] },
    ]);
    expect(kit.markers).toEqual([{ id: 'm', name: '마커', count: 2, taskIds: ['k1'] }]);
    expect(kit.plants).toEqual([{ items: [{ id: 'p', name: '설치' }], count: 3, taskIds: ['k1', 'k2'] }]);
    expect(kit.firItems).toEqual([{ items: [{ id: 'f', name: 'FIR' }], count: 5, taskIds: ['k1', 'k2'] }]);
    expect(kit.shootRules).toEqual([
      { taskId: 'k1', text: '스캐브, 저격수 10명 · 무기: AKM, AK-74 · 착용: 6B43' },
      { taskId: 'k2', text: '스캐브 5명 · 착용: UNTAR + MF-UN 또는 6B43' },
    ]);
  });

  test('대안 목록은 묶음 하나로 세고, 같은 묶음끼리 퀘스트 안에서는 큰 수, 퀘스트끼리는 합한다', () => {
    const tags = (count: number, ids = ['d1', 'd2', 'd3']) =>
      ids.map((id) => ({ id, name: `군번줄 ${id}`, count, fir: true }));
    const altData: MapData = {
      ...data,
      quests: [
        quest('a1', [
          obj('f1', 'a1', 'onTheWay', { type: 'findItem', findItems: tags(20) }),
          // 같은 묶음을 순서만 바꿔 건네기: 같은 묶음으로 본다.
          obj('g1', 'a1', 'offRaid', { type: 'giveItem', findItems: tags(20, ['d3', 'd1', 'd2']) }),
          obj('p1', 'a1', 'route', {
            type: 'plantItem',
            plantItems: [
              { id: 'x', name: '설치 X', count: 1 },
              { id: 'y', name: '설치 Y', count: 1 },
            ],
          }),
        ]),
        quest('a2', [
          obj('f2', 'a2', 'onTheWay', { type: 'findItem', findItems: tags(5) }),
          obj('f3', 'a2', 'onTheWay', { type: 'findItem', findItems: tags(2, ['d1']) }),
          obj('p2', 'a2', 'route', {
            type: 'plantItem',
            plantItems: [
              { id: 'y', name: '설치 Y', count: 2 },
              { id: 'x', name: '설치 X', count: 2 },
            ],
          }),
        ]),
      ],
    };
    const kit = buildKit(altData, ['a1', 'a2'], []);
    const d = (id: string) => ({ id, name: `군번줄 ${id}` });
    expect(kit.firItems).toEqual([
      { items: [d('d1'), d('d2'), d('d3')], count: 25, taskIds: ['a1', 'a2'] },
      { items: [d('d1')], count: 2, taskIds: ['a2'] },
    ]);
    expect(kit.plants).toEqual([
      { items: [{ id: 'x', name: '설치 X' }, { id: 'y', name: '설치 Y' }], count: 3, taskIds: ['a1', 'a2'] },
    ]);
  });

  test('고르지 않은 퀘스트는 넣지 않는다', () => {
    expect(buildKit(kitData, [], []).keys).toEqual([]);
    expect(buildKit(kitData, ['k3'], []).keys).toEqual([{ names: ['안 고른 키'], taskIds: ['k3'] }]);
  });

  test('이미 완료한 목표의 준비물은 넣지 않는다', () => {
    // a(열쇠1·2, 3 + 마커), c(설치), s1(사격) 완료. b의 열쇠·마커는 남는다.
    // d(찾기) 완료면 같은 묶음의 건네기(e)도 이미 얻은 것이므로 k1의 FIR은 빠지고 k2의 1개만 남는다.
    const kit = buildKit(kitData, ['k1', 'k2'], ['a', 'c', 'd', 's1']);
    expect(kit.keys).toEqual([
      { names: ['키2', '키1'], taskIds: ['k1'] },
      { names: ['키4'], taskIds: ['k2'] },
    ]);
    expect(kit.markers).toEqual([{ id: 'm', name: '마커', count: 1, taskIds: ['k1'] }]);
    // 설치(c)와 FIR(d)을 끝낸 k1은 그 행의 퀘스트에서도 빠진다.
    expect(kit.plants).toEqual([{ items: [{ id: 'p', name: '설치' }], count: 2, taskIds: ['k2'] }]);
    expect(kit.firItems).toEqual([{ items: [{ id: 'f', name: 'FIR' }], count: 1, taskIds: ['k2'] }]);
    expect(kit.shootRules).toEqual([{ taskId: 'k2', text: '스캐브 5명 · 착용: UNTAR + MF-UN 또는 6B43' }]);
  });

  test('행마다 그 준비물이 필요한 퀘스트를 고른 순서대로, 한 번씩 적는다', () => {
    const shared: MapData = {
      ...data,
      quests: [
        // 데이터 순서는 s1, s2, s3이지만 고른 순서는 s3, s1, s2다.
        quest('s1', [
          obj('x1', 's1', 'route', { keys: [['공용 키']], markerItem: { id: 'm', name: '마커', count: 1 } }),
          // 같은 퀘스트의 두 목표가 같은 열쇠·마커를 써도 퀘스트는 한 번만 적는다.
          obj('x2', 's1', 'route', { keys: [['공용 키']], markerItem: { id: 'm', name: '마커', count: 1 } }),
        ]),
        quest('s2', [obj('y1', 's2', 'route', { keys: [['공용 키']] })]),
        quest('s3', [
          obj('z1', 's3', 'route', { keys: [['공용 키']], markerItem: { id: 'm', name: '마커', count: 1 } }),
          obj('z2', 's3', 'route', { keys: [['혼자 키']] }),
        ]),
      ],
    };
    const kit = buildKit(shared, ['s3', 's1', 's2'], []);
    expect(kit.keys).toEqual([
      { names: ['공용 키'], taskIds: ['s3', 's1', 's2'] },
      { names: ['혼자 키'], taskIds: ['s3'] },
    ]);
    expect(kit.markers).toEqual([{ id: 'm', name: '마커', count: 3, taskIds: ['s3', 's1'] }]);
    // 한 퀘스트의 목표 하나만 끝내도, 같은 준비물을 쓰는 다른 목표가 남아 있으면 그 퀘스트는 남는다.
    expect(buildKit(shared, ['s3', 's1', 's2'], ['x1', 'y1']).keys).toEqual([
      { names: ['공용 키'], taskIds: ['s3', 's1'] },
      { names: ['혼자 키'], taskIds: ['s3'] },
    ]);
  });

  test('퀘스트마다 순서가 다른 같은 열쇠 묶음은 한 행에 두 퀘스트를 적는다', () => {
    const swapped: MapData = {
      ...data,
      quests: [
        quest('u1', [obj('u', 'u1', 'route', { keys: [['키A', '키B']] })]),
        quest('v1', [obj('v', 'v1', 'route', { keys: [['키B', '키A']] })]),
      ],
    };
    // 글자는 데이터에서 처음 나온 순서, 퀘스트는 고른 순서.
    expect(buildKit(swapped, ['v1', 'u1'], []).keys).toEqual([{ names: ['키A', '키B'], taskIds: ['v1', 'u1'] }]);
  });
});

describe('층 격자 묶음', () => {
  // 지상 9×3, 2층 3×3(원점 (3,0)). 계단은 지상 (4,1) ↔ 2층 (1,1). 2층 미션 지점은 2층 (2,1).
  const lg: LayeredGrid = {
    layers: [
      { key: '1', grid: gridFrom(['.........', '.........', '.........']), originCol: 0, originRow: 0 },
      { key: '2', grid: gridFrom(['...', '...', '...']), originCol: 3, originRow: 0 },
    ],
    links: [{ a: { layer: 0, col: 4, row: 1 }, b: { layer: 1, col: 1, row: 1 }, cost: 2, stair: 's' }],
  };
  const lpois: Poi[] = [poi(0, 'spawn', 0, 1), poi(1, 'objective', 5, 1, { floor: '2층' }), poi(2, 'exit', 8, 1)];
  const ldata: MapData = { ...data, pois: lpois, quests: [quest('q', [obj('o', 'q', 'route', { candidates: [1] })])] };
  const m = buildDistanceMatrix(lg, lpois, '');
  const r = planQuestRoute(ldata, m.meta, m.dist, lg, 0, ['q'], []);

  test('경로 점마다 층이 붙고, 계단에서 층이 바뀐다', () => {
    expect(r.legs[0][0]).toEqual({ sx: 0.5, sy: 1.5, floor: '1' });
    expect(r.legs[0].at(-1)).toEqual({ sx: 5.5, sy: 1.5, floor: '2' });
    const k = r.legs[0].findIndex((p) => p.floor === '2');
    expect(r.legs[0][k - 1]).toEqual({ sx: 4.5, sy: 1.5, floor: '1' });
    expect(r.legs[0][k]).toEqual({ sx: 4.5, sy: 1.5, floor: '2' });
    expect(r.legs[1][0]).toEqual(r.legs[0].at(-1));
    expect(r.legs[1].at(-1)).toEqual({ sx: 8.5, sy: 1.5, floor: '1' });
  });
  test('계단을 건너는 점은 길이에 더하지 않는다', () => {
    // 지상 (0,1)→(4,1) 4m + 2층 (1,1)→(2,1) 1m, 다시 계단으로 내려와 (4,1)→(8,1) 4m + 2층 1m
    expect(r.totalMeters).toBeCloseTo(10, 6);
  });
});

test('영역 미션은 루트 쪽 가장자리 진입점을 고른다', () => {
  // 스폰은 서쪽, 탈출구는 남서쪽. 영역(8~12, 2~8)의 진입점 네 개 중 서쪽 가장자리가 가장 싸다.
  const apois: Poi[] = [
    poi(0, 'spawn', 0, 5),
    poi(1, 'objective', 12, 5), // 동쪽
    poi(2, 'objective', 10, 2), // 북쪽
    poi(3, 'objective', 8, 5), // 서쪽
    poi(4, 'objective', 10, 8), // 남쪽
    poi(5, 'exit', 0, 10, { exitKey: 'SW' }),
  ];
  const outline = [{ sx: 8.5, sy: 2.5 }, { sx: 12.5, sy: 2.5 }, { sx: 12.5, sy: 8.5 }, { sx: 8.5, sy: 8.5 }];
  const adata: MapData = { ...data, pois: apois, quests: [quest('qa', [obj('oa', 'qa', 'route', { candidates: [1, 2, 3, 4], area: { outline } })])] };
  const m = buildDistanceMatrix(grid, apois, '');
  const r = planQuestRoute(adata, m.meta, m.dist, grid, 0, ['qa'], []);
  expect(r.stops.map((s) => s.poiId)).toEqual([3]);
});

// 소지품: 목표를 하려면 지니고 들어가야 하는 아이템(등대 섬 = DSP 송신기). 같은 아이템은 한 행, 퀘스트를 모은다.
test('buildKit: 안 한 목표의 소지품을 아이템별 한 행으로 모은다', () => {
  const dsp = { id: 'dsp', name: 'DSP', count: 1 };
  const carryData: MapData = {
    ...data,
    quests: [
      quest('c1', [obj('x', 'c1', 'route', { carryItems: [dsp] }), obj('y', 'c1', 'route', { carryItems: [dsp] })]),
      quest('c2', [obj('z', 'c2', 'route', { carryItems: [dsp] })]),
      quest('c3', [obj('w', 'c3', 'route')]),
    ],
  };
  expect(buildKit(carryData, ['c2', 'c1', 'c3'], []).carry).toEqual([{ ...dsp, taskIds: ['c2', 'c1'] }]);
  expect(buildKit(carryData, ['c1', 'c2'], ['x', 'y', 'z']).carry).toEqual([]);
  expect(buildKit(carryData, ['c3'], []).carry).toEqual([]);
});
