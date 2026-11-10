// tests/app/state.test.ts
import { doneInRaid, loadState, nextStopIndex, reducer, saveState, type AppState } from '../../src/app/state';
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
    plannedTaskIds: null,
    plannedDoneIds: null,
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

// 한창 레이드 중인 상태: 퀘스트 t1 선택, 스폰 3, 루트 있음, 목표 o1 완료(스폰 뒤에 기록해서 루트에 남아 있다).
const inRaid = state({
  selectedTaskIds: ['t1'],
  spawnPoiId: 3,
  doneObjectiveIds: ['o1'],
  route: route(3, ['o1', 'o2']),
  plannedTaskIds: ['t1'],
  plannedDoneIds: [],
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
    expect(s.plannedTaskIds).toBeNull();
    expect(s.plannedDoneIds).toBeNull();
  });

  test('toggleTask: 완료한 퀘스트도 다시 선택할 수 있다', () => {
    const s = reducer(state({ completedTaskIds: ['t1'] }), { type: 'toggleTask', taskId: 't1' });
    expect(s.selectedTaskIds).toEqual(['t1']);
    expect(s.completedTaskIds).toEqual(['t1']);
  });

  test('선택을 바꾼 뒤 늦게 도착한 이전 요청 결과는 무시한다', () => {
    let s = reducer(state({ selectedTaskIds: ['t1'] }), { type: 'pickSpawn', poiId: 3, requestId: 1, plannedTaskIds: ['t1'], plannedDoneIds: [] });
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
    const s = reducer(inRaid, { type: 'pickSpawn', poiId: 4, requestId: 2, plannedTaskIds: ['t1'], plannedDoneIds: ['o1'] });
    expect(s.spawnPoiId).toBe(4);
    expect(s.pendingRequestId).toBe(2);
    expect(s.route).toBeNull();
  });

  test('pickSpawn: 누른 순간의 선택과 완료 목표를 루트 계산 기준으로 담는다', () => {
    const s = reducer(state({ selectedTaskIds: ['t1', 't2'], doneObjectiveIds: ['o3'] }), {
      type: 'pickSpawn',
      poiId: 3,
      requestId: 1,
      plannedTaskIds: ['t1', 't2'],
      plannedDoneIds: ['o3'],
    });
    expect(s.plannedTaskIds).toEqual(['t1', 't2']);
    expect(s.plannedDoneIds).toEqual(['o3']);
    // 레이드 중에 목표를 완료해도 기준은 그대로다.
    const after = reducer(s, { type: 'toggleObjectiveDone', objectiveId: 'o1' });
    expect(after.doneObjectiveIds).toEqual(['o3', 'o1']);
    expect(after.plannedDoneIds).toEqual(['o3']);
  });

  test('routeResult: 대기 중인 요청과 같으면 반영하고 대기를 비운다', () => {
    const r = route(4, ['o2']);
    const s = reducer(state({ spawnPoiId: 4, pendingRequestId: 2 }), { type: 'routeResult', requestId: 2, route: r });
    expect(s.route).toBe(r);
    expect(s.pendingRequestId).toBeNull();
  });

  test('routeResult: 다른 요청 결과(스폰을 다시 고르기 전 것)는 무시한다', () => {
    let s = reducer(state(), { type: 'pickSpawn', poiId: 3, requestId: 1, plannedTaskIds: ['t1'], plannedDoneIds: [] });
    s = reducer(s, { type: 'pickSpawn', poiId: 4, requestId: 2, plannedTaskIds: ['t1'], plannedDoneIds: [] });
    const after = reducer(s, { type: 'routeResult', requestId: 1, route: route(3) });
    expect(after).toBe(s);
    expect(after.pendingRequestId).toBe(2);
  });

  test('resetSpawn: 스폰·루트·대기 요청·계산 기준을 비우고 선택과 완료 목표는 유지한다', () => {
    const s = reducer({ ...inRaid, pendingRequestId: 5 }, { type: 'resetSpawn' });
    expect(s.spawnPoiId).toBeNull();
    expect(s.route).toBeNull();
    expect(s.pendingRequestId).toBeNull();
    expect(s.plannedTaskIds).toBeNull();
    expect(s.plannedDoneIds).toBeNull();
    expect(s.selectedTaskIds).toEqual(['t1']);
    expect(s.doneObjectiveIds).toEqual(['o1']);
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

  test('markTaskCompleted: 완료 목록에 넣고 선택에서 빼며, 스폰·루트·대기 요청은 그대로 둔다', () => {
    const before = { ...inRaid, selectedTaskIds: ['t1', 't2'], pendingRequestId: 5 };
    const s = reducer(before, { type: 'markTaskCompleted', taskId: 't1', objectiveIds: ['o1', 'o2'] });
    expect(s.completedTaskIds).toEqual(['t1']);
    expect(s.selectedTaskIds).toEqual(['t2']);
    expect(s.route).toBe(inRaid.route);
    expect(s.spawnPoiId).toBe(3);
    expect(s.pendingRequestId).toBe(5);
    expect(s.plannedTaskIds).toEqual(['t1']);
    expect(s.plannedDoneIds).toEqual([]);
  });

  test('markTaskCompleted: 그 퀘스트의 완료 목표만 지운다', () => {
    const s = reducer(state({ doneObjectiveIds: ['o1', 'o3', 'o2'] }), {
      type: 'markTaskCompleted',
      taskId: 't1',
      objectiveIds: ['o1', 'o2'],
    });
    expect(s.doneObjectiveIds).toEqual(['o3']);
  });

  test('markTaskCompleted: 마지막 선택 퀘스트를 기록해도 스폰·루트·탈출구가 남는다', () => {
    const s = reducer(inRaid, { type: 'markTaskCompleted', taskId: 't1', objectiveIds: ['o1', 'o2'] });
    expect(s.completedTaskIds).toEqual(['t1']);
    expect(s.selectedTaskIds).toEqual([]);
    expect(s.route).toBe(inRaid.route);
    expect(s.route?.exitPoiId).toBe(99);
    expect(s.spawnPoiId).toBe(3);
    expect(s.pendingRequestId).toBeNull();
  });

  test('markTaskCompleted: 이미 완료한 퀘스트는 두 번 넣지 않는다', () => {
    const s = reducer(state({ completedTaskIds: ['t1'] }), { type: 'markTaskCompleted', taskId: 't1', objectiveIds: ['o1', 'o2'] });
    expect(s.completedTaskIds).toEqual(['t1']);
  });

  test('markTaskCompleted: 선택하지 않은 퀘스트면 진행 중인 루트를 건드리지 않는다', () => {
    const s = reducer(inRaid, { type: 'markTaskCompleted', taskId: 't2', objectiveIds: ['o3'] });
    expect(s.completedTaskIds).toEqual(['t2']);
    expect(s.selectedTaskIds).toEqual(['t1']);
    expect(s.route).toBe(inRaid.route);
    expect(s.spawnPoiId).toBe(3);
  });

  test('endRaid: 스폰·루트·대기 요청·계산 기준을 비우고 선택과 완료 목표는 다음 레이드로 넘긴다', () => {
    const s = reducer({ ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5 }, { type: 'endRaid' });
    expect(s.spawnPoiId).toBeNull();
    expect(s.route).toBeNull();
    expect(s.doneObjectiveIds).toEqual(['o1']);
    expect(s.pendingRequestId).toBeNull();
    expect(s.plannedTaskIds).toBeNull();
    expect(s.plannedDoneIds).toBeNull();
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

  test('레이드 중에 완료로 기록한 퀘스트의 정류장은 완료 기록이 지워져도 건너뛴다', () => {
    const s = reducer({ ...inRaid, doneObjectiveIds: ['o1', 'o2'] }, {
      type: 'markTaskCompleted',
      taskId: 't1',
      objectiveIds: ['o1', 'o2'],
    });
    expect(s.doneObjectiveIds).toEqual([]);
    expect(nextStopIndex(s)).toBeNull();
  });
});

describe('doneInRaid', () => {
  const tasks: Record<string, string> = { o1: 't1', o2: 't1', o3: 't2' };
  const taskOf = (id: string) => tasks[id];

  test('완료 기록한 목표', () => {
    expect([...doneInRaid(inRaid, taskOf)]).toEqual(['o1']);
  });

  test('레이드 중에 완료로 기록해 선택에서 빠진 퀘스트의 루트 목표(가는 길에 포함)', () => {
    const r = { ...route(3, ['o1']), onTheWay: ['o2', 'o3'] };
    const s = state({ selectedTaskIds: ['t2'], completedTaskIds: ['t1'], route: r, spawnPoiId: 3 });
    expect([...doneInRaid(s, taskOf)].sort()).toEqual(['o1', 'o2']);
  });

  test('다시 고른 완료 퀘스트는 완료로 보지 않는다', () => {
    const s = state({ selectedTaskIds: ['t1'], completedTaskIds: ['t1'], route: route(3, ['o1']), spawnPoiId: 3 });
    expect([...doneInRaid(s, taskOf)]).toEqual([]);
  });
});

describe('saveState / loadState', () => {
  test('저장: 선택·스폰·완료 목표·완료 퀘스트·계산 기준만 정해진 키에 JSON으로 저장한다', () => {
    const storage = memStorage();
    saveState(storage, { ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5, search: '해안' });
    expect([...storage.data.keys()]).toEqual([KEY]);
    expect(JSON.parse(storage.data.get(KEY)!)).toEqual({
      selectedTaskIds: ['t1'],
      spawnPoiId: 3,
      doneObjectiveIds: ['o1'],
      completedTaskIds: ['t3'],
      plannedTaskIds: ['t1'],
      plannedDoneIds: [],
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
      state({
        selectedTaskIds: ['t1'],
        spawnPoiId: 3,
        doneObjectiveIds: ['o1'],
        completedTaskIds: ['t3'],
        plannedTaskIds: ['t1'],
        plannedDoneIds: [],
      }),
    );
  });

  test('새로고침: 계산 기준(누른 순간의 선택·완료 목표)을 그대로 복원한다', () => {
    const storage = memStorage();
    let s = reducer(state({ selectedTaskIds: ['t1', 't2'], doneObjectiveIds: ['o3'] }), {
      type: 'pickSpawn',
      poiId: 4,
      requestId: 1,
      plannedTaskIds: ['t1', 't2'],
      plannedDoneIds: ['o3'],
    });
    s = reducer(s, { type: 'toggleObjectiveDone', objectiveId: 'o1' });
    saveState(storage, s);
    const restored = load(storage);
    expect(restored.spawnPoiId).toBe(4);
    expect(restored.plannedTaskIds).toEqual(['t1', 't2']);
    expect(restored.plannedDoneIds).toEqual(['o3']);
    expect(restored.doneObjectiveIds).toEqual(['o3', 'o1']);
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

  const saved = (over: Record<string, unknown>) =>
    JSON.stringify({
      selectedTaskIds: ['t1'],
      spawnPoiId: 3,
      doneObjectiveIds: ['o1'],
      completedTaskIds: [],
      plannedTaskIds: ['t1'],
      plannedDoneIds: ['o1'],
      ...over,
    });

  test('복원: 계산 기준의 사라진 id는 버린다', () => {
    const s = load(memStorage(saved({ plannedTaskIds: ['gone', 't1'], plannedDoneIds: ['o1', 'gone-obj'] })));
    expect(s.spawnPoiId).toBe(3);
    expect(s.plannedTaskIds).toEqual(['t1']);
    expect(s.plannedDoneIds).toEqual(['o1']);
  });

  test.each([
    ['기준이 없음(이전 형식)', { plannedTaskIds: undefined, plannedDoneIds: undefined }],
    ['기준이 null', { plannedTaskIds: null, plannedDoneIds: null }],
    ['기준 퀘스트가 모두 사라짐', { plannedTaskIds: ['gone'] }],
    ['기준 퀘스트가 비어 있음', { plannedTaskIds: [] }],
    ['기준 완료 목표가 없음', { plannedDoneIds: null }],
  ])('복원: 쓸 수 있는 계산 기준이 없으면(%s) 스폰을 풀고 나머지는 살린다', (_name, over) => {
    expect(load(memStorage(saved(over)))).toEqual(state({ selectedTaskIds: ['t1'], doneObjectiveIds: ['o1'] }));
  });

  test('복원: 스폰이 사라졌으면 계산 기준도 버린다', () => {
    expect(load(memStorage(saved({ spawnPoiId: 77 })))).toEqual(
      state({ selectedTaskIds: ['t1'], doneObjectiveIds: ['o1'] }),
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
    ['기준 퀘스트가 문자열', saved({ plannedTaskIds: 't1' })],
    ['기준 완료 목표에 숫자', saved({ plannedDoneIds: ['o1', 5] })],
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
