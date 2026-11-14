// tests/app/floorView.test.ts
import type { MapData } from '../../src/data/types';
import type { FloorKey, FloorsMeta } from '../../src/engine/layered';
import type { QuestRoute, RoutePoint } from '../../src/engine/questRoute';
import { buildIndex } from '../../src/app/view';
import {
  autoFloor,
  chooseFloor,
  DIM_OPACITY,
  entranceTip,
  entrancesToShow,
  FLOOR_AUTO_KEY,
  legSegments,
  locksOn,
  markerOpacity,
  parseFloorAuto,
  poiFloor,
  roughLegText,
  shownFloor,
  stairBadge,
  stairInfos,
  stairSteps,
  stairStepText,
  stairTip,
  stopStairText,
  wheelFloor,
} from '../../src/app/floorView';

const pt = (sx: number, floor: RoutePoint['floor']): RoutePoint => ({ sx, sy: 0, floor });

function route(legs: RoutePoint[][]): QuestRoute {
  return {
    spawnPoiId: 0,
    stops: legs.slice(0, -1).map((_, i) => ({ objectiveId: `o${i}`, taskId: 't', poiId: 10 + i, approx: false })),
    exitPoiId: 99,
    exitRestricted: false,
    exitRestrictionMissing: false,
    legs,
    totalMeters: 0,
    onTheWay: [],
    offRaid: [],
    unreachable: [],
  };
}

// 스폰(지상) → 정류장 0(3층) → 정류장 1(지하) → 탈출구(지상)
const r = route([
  [pt(0, '1'), pt(10, '1'), pt(10, '2'), pt(10, '3'), pt(12, '3')],
  [pt(12, '3'), pt(10, '3'), pt(10, '2'), pt(10, '1'), pt(10, 'U'), pt(14, 'U')],
  [pt(14, 'U'), pt(10, 'U'), pt(10, '1'), pt(30, '1')],
]);

describe('자동 층 전환', () => {
  test('루트 전에는 1층, 루트 뒤에는 다음 정류장의 층, 다 마치면 탈출구 층', () => {
    expect(autoFloor(null, null)).toBe('1');
    expect(autoFloor(r, 0)).toBe('3');
    expect(autoFloor(r, 1)).toBe('U');
    expect(autoFloor(r, null)).toBe('1');
  });
  test('직접 고른 층은 다음 정류장이 바뀔 때까지 유지하고, 바뀌면 다시 따라간다', () => {
    const choice = chooseFloor('2', r, 0);
    expect(shownFloor(true, choice, r, 0)).toBe('2');
    expect(shownFloor(true, choice, r, 1)).toBe('U');
  });
  test('루트를 다시 계산하면(다른 루트) 직접 고른 층을 풀고 다시 따라간다', () => {
    const choice = chooseFloor('2', r, 0);
    const other = route([[pt(0, '1'), pt(5, '1'), pt(5, 'U')], [pt(5, 'U'), pt(30, '1')]]);
    expect(shownFloor(true, choice, other, 0)).toBe('U');
  });
  test('자동을 끄면 고른 층을 계속 보이고, 고른 적 없으면 1층', () => {
    expect(shownFloor(false, chooseFloor('2', r, 0), r, 1)).toBe('2');
    expect(shownFloor(false, { manual: null, key: null }, r, 0)).toBe('1');
  });
});

describe('층별 거르기·흐리기', () => {
  test('스폰·탈출구는 지상, 미션은 자기 층', () => {
    expect(poiFloor({ kind: 'spawn', floor: '2층' })).toBe('1');
    expect(poiFloor({ kind: 'exit', floor: '2층' })).toBe('1');
    expect(poiFloor({ kind: 'objective', floor: '3층' })).toBe('3');
    expect(poiFloor({ kind: 'objective', floor: '지하' })).toBe('U');
    expect(poiFloor({ kind: 'objective', floor: '지상' })).toBe('1');
  });
  test('다른 층 마커는 0.35로 흐리게', () => {
    expect(markerOpacity('3', '3')).toBe(1);
    expect(markerOpacity('1', '3')).toBe(DIM_OPACITY);
    expect(DIM_OPACITY).toBe(0.35);
  });
  test('경로 구간을 층이 같은 토막으로 나눈다', () => {
    expect(legSegments(r.legs[0]).map((s) => [s.floor, s.points.length])).toEqual([
      ['1', 2],
      ['2', 1],
      ['3', 2],
    ]);
  });
  test('잠긴 문은 그 층 것만', () => {
    const locks = [
      { sx: 0, sy: 0, floor: '2층' as const, keyName: 'a' },
      { sx: 0, sy: 0, floor: '지상' as const, keyName: 'b' },
    ];
    expect(locksOn(locks, '2').map((l) => l.keyName)).toEqual(['a']);
    expect(locksOn(locks, '1').map((l) => l.keyName)).toEqual(['b']);
    expect(locksOn(undefined, '1')).toEqual([]);
  });
});

describe('출입구 표시', () => {
  const entrances = [{ n: 1, sx: 5, sy: 6 }, { n: 2, sx: 7, sy: 8 }];
  test('1층이고 합치기 줌이 아닐 때만 그린다', () => {
    expect(entrancesToShow(entrances, '1', false)).toEqual(entrances);
    for (const floor of ['U', '2', '3'] as const) expect(entrancesToShow(entrances, floor, false)).toEqual([]);
    expect(entrancesToShow(entrances, '1', true)).toEqual([]);
  });
  test('툴팁은 "리조트 출입구 N"', () => {
    expect(entranceTip(entrances[1])).toBe('리조트 출입구 2');
  });
});

describe('계단', () => {
  const meta: FloorsMeta = {
    mapId: 'shoreline', builtAt: '', cellSize: 1, walls: { U: 'draft', 1: 'draft', 2: 'draft', 3: 'draft' },
    layers: [
      { key: '1', file: null, originCol: 0, originRow: 0, width: 40, height: 10 },
      { key: 'U', file: 'floor-U.bin', originCol: 0, originRow: 0, width: 40, height: 10 },
      { key: '2', file: 'floor-2.bin', originCol: 0, originRow: 0, width: 40, height: 10 },
      { key: '3', file: 'floor-3.bin', originCol: 0, originRow: 0, width: 40, height: 10 },
    ],
    stairs: [
      { id: 'W-outer', label: '서관 외측 계단', cells: {}, centers: { U: { sx: 10, sy: 0 }, 1: { sx: 10, sy: 0 }, 2: { sx: 10, sy: 0 }, 3: { sx: 10, sy: 0 } } },
      { id: 'E-inner', label: '동관 내측 계단', cells: {}, centers: { 1: { sx: 30, sy: 0 }, 2: { sx: 30, sy: 0 }, 3: { sx: 30, sy: 0 } } },
    ],
    links: [
      { a: { layer: 1, col: 10, row: 0 }, b: { layer: 0, col: 10, row: 0 }, cost: 2, stair: 'W-outer' },
      { a: { layer: 0, col: 10, row: 0 }, b: { layer: 2, col: 10, row: 0 }, cost: 2, stair: 'W-outer' },
      { a: { layer: 2, col: 10, row: 0 }, b: { layer: 3, col: 10, row: 0 }, cost: 2, stair: 'W-outer' },
      { a: { layer: 0, col: 30, row: 0 }, b: { layer: 2, col: 30, row: 0 }, cost: 2, stair: 'E-inner' },
      { a: { layer: 2, col: 30, row: 0 }, b: { layer: 3, col: 30, row: 0 }, cost: 2, stair: 'E-inner' },
    ],
  };
  const stairs = stairInfos(meta);

  test('계단마다 링크로 이어진 층(아래에서 위로)', () => {
    expect(stairs.map((s) => [s.id, s.floors])).toEqual([
      ['W-outer', ['U', '1', '2', '3']],
      ['E-inner', ['1', '2', '3']],
    ]);
  });
  test('출입구는 floors.json에서 그대로 인덱스로 간다(구버전 floors.json은 빈 목록)', () => {
    const entrances = [{ n: 1, sx: 5, sy: 6 }];
    expect(buildIndex({ quests: [], pois: [] } as unknown as MapData, { ...meta, entrances }).entrances).toEqual(entrances);
    expect(buildIndex({ quests: [], pois: [] } as unknown as MapData, meta).entrances).toEqual([]);
    expect(buildIndex({ quests: [], pois: [] } as unknown as MapData).entrances).toEqual([]);
  });
  test('계단 툴팁: 이름 · 다른 층 연결', () => {
    expect(stairTip(stairs[0], '1')).toBe('서관 외측 계단 · 지하/2층/3층 연결');
    expect(stairTip(stairs[1], '3')).toBe('동관 내측 계단 · 1층/2층 연결');
  });
  test('같은 계단으로 잇달아 오르내리면 한 걸음으로 합친다', () => {
    const steps = stairSteps(r.legs[1], stairs);
    expect(steps.map((s) => [s.stairId, s.from, s.to])).toEqual([['W-outer', '3', 'U']]);
    expect(stairStepText(steps[0])).toBe('서관 외측 계단 → 지하');
    expect(stairBadge(steps[0])).toBe('↓ 지하');
    expect(stairBadge(stairSteps(r.legs[0], stairs)[0])).toBe('↑ 3층');
  });
  test('정류장 안내: 그 정류장으로 가는 구간의 계단, 층이 안 바뀌면 null', () => {
    expect(stopStairText(r, 0, stairs)).toBe('서관 외측 계단 → 3층');
    expect(stopStairText(route([[pt(0, '1'), pt(5, '1')], [pt(5, '1'), pt(9, '1')]]), 0, stairs)).toBeNull();
  });
  test('계단 표에서 못 찾으면 "계단"', () => {
    expect(stairSteps([pt(0, '1'), pt(0, '2')], stairs)[0].label).toBe('계단');
  });
});

describe('자동 켜기/끄기 저장', () => {
  test('기본은 켬, 저장한 값은 그대로, 깨진 값은 켬', () => {
    expect(FLOOR_AUTO_KEY).toBe('tarkov-route.v1.floorAuto');
    expect(parseFloorAuto(null)).toBe(true);
    expect(parseFloorAuto('false')).toBe(false);
    expect(parseFloorAuto('true')).toBe(true);
    expect(parseFloorAuto('x')).toBe(true);
  });
});

describe('벽 미확인 층의 층 안 경로', () => {
  const draft = { U: 'draft', 1: 'draft', 2: 'reviewed', 3: 'draft' } as const;
  test('지하·2층·3층 중 벽을 확인하지 않은 층을 지나면 "대략"', () => {
    expect(roughLegText(r.legs[0], draft)).toBe('층 안 경로 대략(벽 미확인)'); // 3층
    expect(roughLegText([pt(0, '1'), pt(1, '2')], draft)).toBeNull(); // 2층은 확인함
    expect(roughLegText([pt(0, '1'), pt(1, '1')], draft)).toBeNull(); // 지상만
    expect(roughLegText(r.legs[0], null)).toBeNull(); // 층 격자 없는 맵
  });
  test('벽을 자동으로 반영한(auto) 층은 "대략"이 아니다', () => {
    expect(roughLegText(r.legs[0], { U: 'auto', 1: 'auto', 2: 'auto', 3: 'auto' })).toBeNull();
  });
});

describe('wheelFloor (Ctrl+휠 층 바꾸기)', () => {
  const base = { ctrl: true, acc: 0, hasFloors: true };

  it('1틱(100) = 즉시 한 층: 휠 위 = 위, 아래 = 아래 (지하 < 1 < 2 < 3)', () => {
    expect(wheelFloor({ ...base, floor: '1', deltaY: -100 })).toEqual({ consume: true, next: '2', acc: 0 });
    expect(wheelFloor({ ...base, floor: '1', deltaY: 100 })).toEqual({ consume: true, next: 'U', acc: 0 });
  });

  it('연달아 굴려도 칸이 씹히지 않는다', () => {
    let floor: FloorKey = 'U';
    let acc = 0;
    for (const want of ['1', '2', '3'] as FloorKey[]) {
      const r = wheelFloor({ ...base, floor, deltaY: -100, acc });
      expect(r.next).toBe(want);
      [floor, acc] = [r.next!, r.acc];
    }
  });

  it('줄 단위(deltaMode 1)는 1줄 = 1틱', () => {
    expect(wheelFloor({ ...base, floor: '1', deltaY: -1, deltaMode: 1 }).next).toBe('2');
    expect(wheelFloor({ ...base, floor: '1', deltaY: 3, deltaMode: 1 }).next).toBe('U');
  });

  it('작은 이벤트(10×9)는 안 바뀌고 10번째에 바뀐다', () => {
    let acc = 0;
    for (let n = 1; n <= 9; n++) {
      const r = wheelFloor({ ...base, floor: '1', deltaY: -10, acc });
      expect(r).toMatchObject({ consume: true, next: null });
      acc = r.acc;
    }
    expect(wheelFloor({ ...base, floor: '1', deltaY: -10, acc })).toEqual({ consume: true, next: '2', acc: 0 });
  });

  it('방향이 바뀌면 모은 양을 비운다', () => {
    const r = wheelFloor({ ...base, floor: '1', deltaY: 30, acc: -90 });
    expect(r).toEqual({ consume: true, next: null, acc: 30 });
  });

  it('끝 층에서는 더 가지 않는다', () => {
    expect(wheelFloor({ ...base, floor: '3', deltaY: -100 })).toEqual({ consume: true, next: null, acc: 0 });
    expect(wheelFloor({ ...base, floor: 'U', deltaY: 100 })).toEqual({ consume: true, next: null, acc: 0 });
  });

  it('층이 없는 맵이나 Ctrl 없는 휠은 건드리지 않는다', () => {
    expect(wheelFloor({ ...base, floor: '1', deltaY: -100, hasFloors: false })).toEqual({ consume: false, next: null, acc: 0 });
    expect(wheelFloor({ ...base, floor: '1', deltaY: -100, ctrl: false })).toEqual({ consume: false, next: null, acc: 0 });
  });
});
