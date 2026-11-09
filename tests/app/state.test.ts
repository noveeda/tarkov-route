// tests/app/state.test.ts
import { loadState, nextStopIndex, reducer, saveState, type AppState } from '../../src/app/state';
import type { QuestRoute } from '../../src/engine/questRoute';

const KEY = 'tarkov-route.v1.state';

function state(over: Partial<AppState> = {}): AppState {
  return {
    selectedTaskIds: [],
    spawnPoiId: null,
    doneObjectiveIds: [],
    completedTaskIds: [],
    route: null,
    pendingRequestId: null,
    search: '',
    ...over,
  };
}

function route(spawnPoiId: number, objectiveIds: string[] = []): QuestRoute {
  return {
    spawnPoiId,
    stops: objectiveIds.map((objectiveId, i) => ({ objectiveId, taskId: 't1', poiId: 10 + i, approx: false })),
    exitPoiId: 99,
    exitRestricted: false,
    exitRestrictionMissing: false,
    legs: [],
    totalMeters: 0,
    onTheWay: [],
    offRaid: [],
    unreachable: [],
  };
}

const empty = state();

// 한창 레이드 중인 상태: 퀘스트 t1 선택, 스폰 3, 루트 있음, 목표 o1 완료.
const inRaid = state({
  selectedTaskIds: ['t1'],
  spawnPoiId: 3,
  doneObjectiveIds: ['o1'],
  route: route(3, ['o1', 'o2']),
});

function memStorage(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(KEY, initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const validTasks = new Set(['t1', 't2', 't3']);
const validObjectives = new Set(['o1', 'o2', 'o3']);
const validSpawns = new Set([3, 4]);
const load = (storage: Pick<Storage, 'getItem'> | null) => loadState(storage, validTasks, validObjectives, validSpawns);

describe('reducer', () => {
  test('toggleTask: 선택을 켜고 끈다', () => {
    const on = reducer(empty, { type: 'toggleTask', taskId: 't1' });
    expect(on.selectedTaskIds).toEqual(['t1']);
    const off = reducer(on, { type: 'toggleTask', taskId: 't1' });
    expect(off.selectedTaskIds).toEqual([]);
  });

  test('toggleTask: 선택 변경 시 루트·스폰·대기 요청을 지운다(레이드 중에도)', () => {
    const s = reducer({ ...inRaid, pendingRequestId: 7 }, { type: 'toggleTask', taskId: 't2' });
    expect(s.selectedTaskIds).toEqual(['t1', 't2']);
    expect(s.route).toBeNull();
    expect(s.spawnPoiId).toBeNull();
    expect(s.pendingRequestId).toBeNull();
    expect(s.doneObjectiveIds).toEqual(['o1']);
  });

  test('toggleTask: 완료한 퀘스트도 다시 선택할 수 있다', () => {
    const s = reducer(state({ completedTaskIds: ['t1'] }), { type: 'toggleTask', taskId: 't1' });
    expect(s.selectedTaskIds).toEqual(['t1']);
    expect(s.completedTaskIds).toEqual(['t1']);
  });

  test('선택을 바꾼 뒤 늦게 도착한 이전 요청 결과는 무시한다', () => {
    let s = reducer(state({ selectedTaskIds: ['t1'] }), { type: 'pickSpawn', poiId: 3, requestId: 1 });
    s = reducer(s, { type: 'toggleTask', taskId: 't2' });
    s = reducer(s, { type: 'routeResult', requestId: 1, route: route(3, ['o1']) });
    expect(s.route).toBeNull();
    expect(s.spawnPoiId).toBeNull();
  });

  test('setSearch: 검색어만 바꾼다', () => {
    const s = reducer(inRaid, { type: 'setSearch', text: '해안' });
    expect(s).toEqual({ ...inRaid, search: '해안' });
  });

  test('pickSpawn: 스폰과 대기 요청을 정하고 기존 루트를 비운다', () => {
    const s = reducer(inRaid, { type: 'pickSpawn', poiId: 4, requestId: 2 });
    expect(s.spawnPoiId).toBe(4);
    expect(s.pendingRequestId).toBe(2);
    expect(s.route).toBeNull();
  });

  test('routeResult: 대기 중인 요청과 같으면 반영하고 대기를 비운다', () => {
    const r = route(4, ['o2']);
    const s = reducer(state({ spawnPoiId: 4, pendingRequestId: 2 }), { type: 'routeResult', requestId: 2, route: r });
    expect(s.route).toBe(r);
    expect(s.pendingRequestId).toBeNull();
  });

  test('routeResult: 다른 요청 결과(스폰을 다시 고르기 전 것)는 무시한다', () => {
    let s = reducer(state(), { type: 'pickSpawn', poiId: 3, requestId: 1 });
    s = reducer(s, { type: 'pickSpawn', poiId: 4, requestId: 2 });
    const after = reducer(s, { type: 'routeResult', requestId: 1, route: route(3) });
    expect(after).toBe(s);
    expect(after.pendingRequestId).toBe(2);
  });

  test('resetSpawn: 스폰·루트·대기 요청을 비우고 선택은 유지한다', () => {
    const s = reducer({ ...inRaid, pendingRequestId: 5 }, { type: 'resetSpawn' });
    expect(s.spawnPoiId).toBeNull();
    expect(s.route).toBeNull();
    expect(s.pendingRequestId).toBeNull();
    expect(s.selectedTaskIds).toEqual(['t1']);
  });

  test('toggleObjectiveDone: 완료를 켜고 끄며 루트는 그대로 둔다', () => {
    const on = reducer(inRaid, { type: 'toggleObjectiveDone', objectiveId: 'o2' });
    expect(on.doneObjectiveIds).toEqual(['o1', 'o2']);
    expect(on.route).toBe(inRaid.route);
    expect(on.spawnPoiId).toBe(3);
    const off = reducer(on, { type: 'toggleObjectiveDone', objectiveId: 'o1' });
    expect(off.doneObjectiveIds).toEqual(['o2']);
    expect(off.route).toBe(inRaid.route);
  });

  test('markTaskCompleted: 완료 목록에 넣고 선택에서 빼며, 스폰은 남기고 루트·대기 요청을 지운다', () => {
    const s = reducer(
      { ...inRaid, selectedTaskIds: ['t1', 't2'], pendingRequestId: 5 },
      { type: 'markTaskCompleted', taskId: 't1' },
    );
    expect(s.completedTaskIds).toEqual(['t1']);
    expect(s.selectedTaskIds).toEqual(['t2']);
    expect(s.route).toBeNull();
    expect(s.spawnPoiId).toBe(3);
    expect(s.pendingRequestId).toBeNull();
    expect(s.doneObjectiveIds).toEqual(['o1']);
    // 남은 퀘스트로 다시 계산할 요청이 늦게 온 이전 결과로 채워지지 않는다(Review Focus 1).
    expect(reducer(s, { type: 'routeResult', requestId: 5, route: route(3) }).route).toBeNull();
  });

  test('markTaskCompleted: 마지막 선택 퀘스트를 기록하면 스폰도 지운다', () => {
    const s = reducer({ ...inRaid, pendingRequestId: 5 }, { type: 'markTaskCompleted', taskId: 't1' });
    expect(s.completedTaskIds).toEqual(['t1']);
    expect(s.selectedTaskIds).toEqual([]);
    expect(s.route).toBeNull();
    expect(s.spawnPoiId).toBeNull();
    expect(s.pendingRequestId).toBeNull();
  });

  test('markTaskCompleted: 이미 완료한 퀘스트는 두 번 넣지 않는다', () => {
    const s = reducer(state({ completedTaskIds: ['t1'] }), { type: 'markTaskCompleted', taskId: 't1' });
    expect(s.completedTaskIds).toEqual(['t1']);
  });

  test('markTaskCompleted: 선택하지 않은 퀘스트면 진행 중인 루트를 건드리지 않는다', () => {
    const s = reducer(inRaid, { type: 'markTaskCompleted', taskId: 't2' });
    expect(s.completedTaskIds).toEqual(['t2']);
    expect(s.selectedTaskIds).toEqual(['t1']);
    expect(s.route).toBe(inRaid.route);
    expect(s.spawnPoiId).toBe(3);
  });

  test('endRaid: 스폰·루트·완료 목표·대기 요청을 비우고 선택은 유지한다', () => {
    const s = reducer({ ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5 }, { type: 'endRaid' });
    expect(s.spawnPoiId).toBeNull();
    expect(s.route).toBeNull();
    expect(s.doneObjectiveIds).toEqual([]);
    expect(s.pendingRequestId).toBeNull();
    expect(s.selectedTaskIds).toEqual(['t1']);
    expect(s.completedTaskIds).toEqual(['t3']);
  });
});

describe('nextStopIndex', () => {
  test('루트가 없으면 null', () => {
    expect(nextStopIndex(empty)).toBeNull();
  });

  test('완료하지 않은 첫 정류장 번호', () => {
    expect(nextStopIndex(state({ route: route(3, ['o1', 'o2', 'o3']), doneObjectiveIds: ['o1', 'o3'] }))).toBe(1);
    expect(nextStopIndex(state({ route: route(3, ['o1', 'o2']) }))).toBe(0);
  });

  test('모두 완료했으면 null', () => {
    expect(nextStopIndex(state({ route: route(3, ['o1', 'o2']), doneObjectiveIds: ['o2', 'o1'] }))).toBeNull();
  });
});

describe('saveState / loadState', () => {
  test('저장: 선택·스폰·완료 목표·완료 퀘스트만 정해진 키에 JSON으로 저장한다', () => {
    const storage = memStorage();
    saveState(storage, { ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5, search: '해안' });
    expect([...storage.data.keys()]).toEqual([KEY]);
    expect(JSON.parse(storage.data.get(KEY)!)).toEqual({
      selectedTaskIds: ['t1'],
      spawnPoiId: 3,
      doneObjectiveIds: ['o1'],
      completedTaskIds: ['t3'],
    });
  });

  test('저장: 저장소가 없거나 예외를 던져도 조용히 넘어간다', () => {
    expect(() => saveState(null, inRaid)).not.toThrow();
    const full = {
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
    };
    expect(() => saveState(full, inRaid)).not.toThrow();
  });

  test('새로고침: 저장한 선택·스폰·완료 목표가 그대로 복원되고 루트는 다시 계산할 몫으로 남는다', () => {
    const storage = memStorage();
    saveState(storage, { ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5, search: '해안' });
    expect(load(storage)).toEqual(
      state({ selectedTaskIds: ['t1'], spawnPoiId: 3, doneObjectiveIds: ['o1'], completedTaskIds: ['t3'] }),
    );
  });

  test('복원: 사라진 퀘스트·목표·스폰 id는 조용히 버린다', () => {
    const saved = {
      selectedTaskIds: ['t1', 'gone'],
      spawnPoiId: 77,
      doneObjectiveIds: ['o1', 'gone-obj'],
      completedTaskIds: ['old', 't2'],
    };
    expect(load(memStorage(JSON.stringify(saved)))).toEqual(
      state({ selectedTaskIds: ['t1'], spawnPoiId: null, doneObjectiveIds: ['o1'], completedTaskIds: ['t2'] }),
    );
  });

  test('복원: 깨진 JSON이면 빈 상태', () => {
    expect(load(memStorage('{"selectedTaskIds": ['))).toEqual(empty);
  });

  test.each([
    ['배열', '[]'],
    ['null', 'null'],
    ['숫자', '42'],
    ['선택이 문자열', JSON.stringify({ selectedTaskIds: 't1', spawnPoiId: null, doneObjectiveIds: [], completedTaskIds: [] })],
    ['선택에 숫자', JSON.stringify({ selectedTaskIds: ['t1', 5], spawnPoiId: null, doneObjectiveIds: [], completedTaskIds: [] })],
    ['스폰이 문자열', JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: '3', doneObjectiveIds: [], completedTaskIds: [] })],
    ['스폰이 정수 아님', JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: 3.5, doneObjectiveIds: [], completedTaskIds: [] })],
    ['완료 목표 없음', JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: 3, completedTaskIds: [] })],
  ])('복원: 형식이 다르면(%s) 빈 상태', (_name, raw) => {
    expect(load(memStorage(raw))).toEqual(empty);
  });

  test('복원: 저장된 값이 없거나 저장소가 없거나 읽기가 예외를 던지면 빈 상태', () => {
    expect(load(memStorage())).toEqual(empty);
    expect(load(null)).toEqual(empty);
    const blocked = {
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    };
    expect(load(blocked)).toEqual(empty);
  });
});
