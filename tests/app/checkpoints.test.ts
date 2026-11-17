// tests/app/checkpoints.test.ts
import {
  checkpointFinished,
  checkpointIndexOf,
  checkpointObjectivesToComplete,
  checkpointObjectivesToSkip,
  groupCheckpoints,
  missionOrderRank,
  SAME_SPOT_M,
} from '../../src/app/checkpoints';
import type { FloorKey } from '../../src/engine/layered';
import type { QuestRoute } from '../../src/engine/questRoute';

type Spot = { sx: number; sy: number; floor?: FloorKey };
// spots[i]는 정류장 i의 경로 위치(그 정류장으로 가는 구간의 끝점).
function route(spots: Array<Spot | null>): Pick<QuestRoute, 'stops' | 'legs'> {
  return {
    stops: spots.map((_, i) => ({ objectiveId: `o${i}`, taskId: `t${i}`, poiId: i, approx: false })),
    legs: spots.map((s) => (s ? [{ sx: 0, sy: 0, floor: '1' as FloorKey }, { sx: s.sx, sy: s.sy, floor: s.floor ?? '1' }] : [])),
  };
}
const groups = (spots: Array<Spot | null>) => groupCheckpoints(route(spots)).map((c) => c.stops);

describe('groupCheckpoints', () => {
  it('같은 층에서 5 m 안인 연달은 정류장을 하나로 묶는다', () => {
    expect(SAME_SPOT_M).toBe(5);
    expect(groups([{ sx: 10, sy: 10 }, { sx: 10, sy: 10 }, { sx: 14, sy: 10 }])).toEqual([[0, 1, 2]]);
  });

  it('6 m 떨어졌으면 따로 둔다', () => {
    expect(groups([{ sx: 10, sy: 10 }, { sx: 16, sy: 10 }])).toEqual([[0], [1]]);
  });

  it('5 m 정확히는 묶는다', () => {
    expect(groups([{ sx: 0, sy: 0 }, { sx: 3, sy: 4 }])).toEqual([[0, 1]]);
  });

  it('층이 다르면 가까워도 따로 둔다', () => {
    expect(groups([{ sx: 10, sy: 10, floor: '1' }, { sx: 10, sy: 10, floor: '2' }])).toEqual([[0], [1]]);
  });

  it('연달아 나올 때만 묶는다(사이에 다른 자리가 끼면 따로)', () => {
    expect(groups([{ sx: 0, sy: 0 }, { sx: 50, sy: 0 }, { sx: 0, sy: 0 }])).toEqual([[0], [1], [2]]);
  });

  it('묶음의 첫 정류장을 기준으로 해서 조금씩 밀려 가며 이어 묶이지 않는다', () => {
    expect(groups([{ sx: 0, sy: 0 }, { sx: 4, sy: 0 }, { sx: 8, sy: 0 }])).toEqual([[0, 1], [2]]);
  });

  it('경로 위치가 없는 정류장은 혼자 둔다', () => {
    expect(groups([{ sx: 0, sy: 0 }, null, null])).toEqual([[0], [1], [2]]);
  });

  it('층 격자가 없는 맵은 경로 층이 같아도 지점의 층(기숙사 2층·3층)이 다르면 따로 둔다', () => {
    const r = route([{ sx: 0, sy: 0 }, { sx: 1, sy: 0 }, { sx: 2, sy: 0 }]);
    const pois = new Map([[0, { floor: '2층' as const }], [1, { floor: '3층' as const }], [2, { floor: '3층' as const }]]);
    expect(groupCheckpoints(r, pois).map((c) => c.stops)).toEqual([[0], [1, 2]]);
    expect(groupCheckpoints(r).map((c) => c.stops)).toEqual([[0, 1, 2]]);
  });

  it('루트가 없으면 빈 목록', () => {
    expect(groupCheckpoints(null)).toEqual([]);
  });

  it('정류장 번호로 체크포인트를 찾는다', () => {
    const cps = groupCheckpoints(route([{ sx: 0, sy: 0 }, { sx: 1, sy: 0 }, { sx: 50, sy: 0 }]));
    expect([0, 1, 2].map((i) => checkpointIndexOf(cps, i))).toEqual([0, 0, 1]);
    expect(checkpointIndexOf(cps, 9)).toBe(-1);
  });
});

describe('묶음 안 미션 순서', () => {
  const at = { sx: 0, sy: 0 };
  const types = (ts: string[]) => {
    const r = route(ts.map(() => at));
    const objs = new Map(ts.map((type, i) => [`o${i}`, { type }]));
    return groupCheckpoints(r, undefined, objs).map((c) => c.stops);
  };

  it('숨기기 → 획득 순으로 들어온 묶음은 획득 → 숨기기로 보인다(황금빛 스웩)', () => {
    expect(types(['plantItem', 'findItem'])).toEqual([[1, 0]]);
  });

  it('획득 계열 → 그 밖 → 두기 계열, 같은 계열 안은 원래 순서', () => {
    expect(types(['mark', 'visit', 'findQuestItem', 'plantQuestItem', 'giveQuestItem', 'findItem'])).toEqual([[2, 4, 5, 1, 0, 3]]);
  });

  it('타입 정보가 없으면 순서를 바꾸지 않는다', () => {
    expect(groupCheckpoints(route([at, at]), undefined, undefined).map((c) => c.stops)).toEqual([[0, 1]]);
  });

  it('순위 표: 모르는 타입은 가운데', () => {
    expect(missionOrderRank('findItem')).toBeLessThan(missionOrderRank('shoot'));
    expect(missionOrderRank('shoot')).toBeLessThan(missionOrderRank('plantItem'));
    expect(missionOrderRank(undefined)).toBe(missionOrderRank('shoot'));
  });
});

describe('checkpoint 완료·패스', () => {
  const r = route([{ sx: 0, sy: 0 }, { sx: 1, sy: 0 }, { sx: 50, sy: 0 }]);
  const [cp] = groupCheckpoints(r);
  const none = new Set<string>();

  it('완료는 아직 안 한 미션 전부(패스한 것 포함)를 완료로 기록한다', () => {
    expect(checkpointObjectivesToComplete(cp, r.stops, none)).toEqual(['o0', 'o1']);
    expect(checkpointObjectivesToComplete(cp, r.stops, new Set(['o0']))).toEqual(['o1']);
  });

  it('패스는 완료도 패스도 안 한 미션만 패스한다', () => {
    expect(checkpointObjectivesToSkip(cp, r.stops, new Set(['o0']), none)).toEqual(['o1']);
    expect(checkpointObjectivesToSkip(cp, r.stops, none, new Set(['o1']))).toEqual(['o0']);
  });

  it('체크포인트는 안의 미션이 모두 완료(또는 패스)되면 끝난다', () => {
    expect(checkpointFinished(cp, r.stops, none, none)).toBe(false);
    expect(checkpointFinished(cp, r.stops, new Set(['o0']), none)).toBe(false);
    expect(checkpointFinished(cp, r.stops, new Set(['o0', 'o1']), none)).toBe(true);
    expect(checkpointFinished(cp, r.stops, new Set(['o0']), new Set(['o1']))).toBe(true);
  });
});
