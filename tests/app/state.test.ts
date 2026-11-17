// tests/app/state.test.ts
import {
  doneInRaid,
  hasSavedRaid,
  loadState,
  migrateLegacyState,
  nextStopIndex,
  reducer,
  saveState,
  loadTracker,
  saveTracker,
  EMPTY_TRACKER,
  TRACKER_KEY,
  type AppState,
} from '../../src/app/state';
import type { QuestRoute } from '../../src/engine/questRoute';

// 저장 키는 맵별이다. 기존 테스트는 쇼어라인 키로 본다.
const KEY = 'tarkov-route.v1.shoreline.state';
const LEGACY_KEY = 'tarkov-route.v1.state';
const CUSTOMS_KEY = 'tarkov-route.v1.customs.state';
const PROGRESS_KEY = 'tarkov-route.v1.progress';

function state(over: Partial<AppState> = {}): AppState {
  return {
    selectedTaskIds: [],
    spawnPoiId: null,
    doneObjectiveIds: [],
    skippedObjectiveIds: [],
    completedTaskIds: [],
    acceptedTaskIds: [],
    failedTaskIds: [],
    profile: {},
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
// 불러온 상태: 루트에 고른 퀘스트(끝낸 것 제외)는 진행 중으로 읽는다.
const loaded = (over: Partial<AppState> = {}) =>
  state({ ...over, acceptedTaskIds: (over.selectedTaskIds ?? []).filter((id) => !(over.completedTaskIds ?? []).includes(id)) });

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
    removeItem: (k: string) => void data.delete(k),
  };
}

const validTasks = new Set(['t1', 't2', 't3']);
const validObjectives = new Set(['o1', 'o2', 'o3']);
const validSpawns = new Set([3, 4]);
const load = (storage: Pick<Storage, 'getItem'> | null, mapId = 'shoreline') =>
  loadState(storage, mapId, validTasks, validObjectives, validSpawns);

describe('reducer', () => {
  test('toggleTask: 선택을 켜고 끈다', () => {
    const on = reducer(empty, { type: 'toggleTask', taskId: 't1' });
    expect(on.selectedTaskIds).toEqual(['t1']);
    const off = reducer(on, { type: 'toggleTask', taskId: 't1' });
    expect(off.selectedTaskIds).toEqual([]);
  });

  test('selectTasks: 여러 퀘스트를 한 번에 더한다(이미 고른 것은 그대로, 더하면 스폰을 푼다, 더할 것이 없으면 그대로)', () => {
    const s = reducer(inRaid, { type: 'selectTasks', taskIds: ['t1', 't2', 't3'] });
    expect(s.selectedTaskIds).toEqual(['t1', 't2', 't3']);
    expect(s.spawnPoiId).toBeNull();
    expect(s.acceptedTaskIds).toEqual(expect.arrayContaining(['t2', 't3']));
    expect(reducer(inRaid, { type: 'selectTasks', taskIds: ['t1'] })).toBe(inRaid);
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
  test('저장: 선택·스폰·계산 기준은 맵 키에, 완료 목표·완료 퀘스트는 진행 키에 JSON으로 저장한다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', { ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5, search: '해안' });
    expect([...storage.data.keys()]).toEqual([KEY, PROGRESS_KEY]);
    expect(JSON.parse(storage.data.get(KEY)!)).toEqual({
      selectedTaskIds: ['t1'],
      spawnPoiId: 3,
      plannedTaskIds: ['t1'],
      plannedDoneIds: [],
      skippedObjectiveIds: [],
    });
    expect(JSON.parse(storage.data.get(PROGRESS_KEY)!)).toEqual({
      doneObjectiveIds: ['o1'],
      completedTaskIds: ['t3'],
      acceptedTaskIds: [],
      failedTaskIds: [],
      profile: {},
    });
  });

  test('저장: 저장소가 없거나 예외를 던져도 조용히 넘어간다', () => {
    expect(() => saveState(null, 'shoreline', inRaid)).not.toThrow();
    const full = {
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
    };
    expect(() => saveState(full, 'shoreline', inRaid)).not.toThrow();
  });

  test('새로고침: 저장한 선택·스폰·완료 목표가 그대로 복원되고 루트는 다시 계산할 몫으로 남는다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', { ...inRaid, completedTaskIds: ['t3'], pendingRequestId: 5, search: '해안' });
    expect(load(storage)).toEqual(
      loaded({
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
    saveState(storage, 'shoreline', s);
    const restored = load(storage);
    expect(restored.spawnPoiId).toBe(4);
    expect(restored.plannedTaskIds).toEqual(['t1', 't2']);
    expect(restored.plannedDoneIds).toEqual(['o3']);
    expect(restored.doneObjectiveIds).toEqual(['o3', 'o1']);
  });

  test('복원: 사라진 퀘스트·스폰 id는 조용히 버리고, 진행 기록은 그대로 둔다(다른 맵의 id일 수 있다)', () => {
    const saved = { selectedTaskIds: ['t1', 'gone'], spawnPoiId: 77 };
    const storage = memStorage(JSON.stringify(saved));
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: ['o1', 'other-obj'], completedTaskIds: ['other', 't2'] }));
    expect(load(storage)).toEqual(
      loaded({ selectedTaskIds: ['t1'], spawnPoiId: null, doneObjectiveIds: ['o1', 'other-obj'], completedTaskIds: ['other', 't2'] }),
    );
  });

  test.each([
    ['깨진 JSON', '{"doneObjectiveIds": ['],
    ['배열', '[]'],
    ['완료 목표 없음', JSON.stringify({ completedTaskIds: [] })],
    ['완료 퀘스트에 숫자', JSON.stringify({ doneObjectiveIds: [], completedTaskIds: ['t1', 5] })],
  ])('복원: 진행 기록 형식이 다르면(%s) 진행은 비우고 선택은 살린다', (_name, raw) => {
    const storage = memStorage(JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: null }));
    storage.data.set(PROGRESS_KEY, raw);
    expect(load(storage)).toEqual(loaded({ selectedTaskIds: ['t1'] }));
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
    expect(load(memStorage(saved(over)))).toEqual(loaded({ selectedTaskIds: ['t1'] }));
  });

  test('복원: 스폰이 사라졌으면 계산 기준도 버린다', () => {
    expect(load(memStorage(saved({ spawnPoiId: 77 })))).toEqual(loaded({ selectedTaskIds: ['t1'] }));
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
    ['스폰 없음', JSON.stringify({ selectedTaskIds: ['t1'] })],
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

describe('맵별 저장', () => {
  const restoredRaid = loaded({
    selectedTaskIds: ['t1'],
    spawnPoiId: 3,
    doneObjectiveIds: ['o1'],
    plannedTaskIds: ['t1'],
    plannedDoneIds: [],
  });

  test('맵마다 다른 키에 저장하고, 쇼어라인의 선택·스폰은 커스텀에서 보이지 않는다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', inRaid);
    expect([...storage.data.keys()]).toEqual([KEY, PROGRESS_KEY]);
    expect(load(storage, 'customs')).toEqual(state({ doneObjectiveIds: ['o1'] }));
    saveState(storage, 'customs', state({ selectedTaskIds: ['t2'], doneObjectiveIds: ['o1'] }));
    expect([...storage.data.keys()].sort()).toEqual([CUSTOMS_KEY, PROGRESS_KEY, KEY]);
    expect(load(storage, 'shoreline')).toEqual(restoredRaid);
    expect(load(storage, 'customs')).toEqual(loaded({ selectedTaskIds: ['t2'], doneObjectiveIds: ['o1'] }));
  });

  // 퀘스트 진행은 맵이 아니라 계정 단위다. 두 맵에 걸친 퀘스트(New Beginning 등)는 한 맵에서 끝내면 다른 맵에서도 끝난 것이다.
  test('진행 기록(완료 목표·완료 퀘스트)은 맵과 상관없이 하나다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', { ...inRaid, completedTaskIds: ['t3'] });
    expect(load(storage, 'customs')).toEqual(state({ doneObjectiveIds: ['o1'], completedTaskIds: ['t3'] }));
    // 커스텀에서 바꾼 진행은 쇼어라인에도 보인다. 선택·스폰은 맵별 그대로다.
    saveState(storage, 'customs', state({ selectedTaskIds: ['t2'], doneObjectiveIds: ['o1', 'o2'], completedTaskIds: ['t3'] }));
    expect(load(storage, 'shoreline')).toEqual({ ...restoredRaid, doneObjectiveIds: ['o1', 'o2'], completedTaskIds: ['t3'] });
  });

  test('진행 기록: 이 맵 데이터에 없는 id(다른 맵의 목표·퀘스트)도 버리지 않는다', () => {
    const storage = memStorage();
    saveState(storage, 'customs', state({ doneObjectiveIds: ['c-obj'], completedTaskIds: ['c-task'] }));
    const s = load(storage, 'shoreline');
    expect(s.doneObjectiveIds).toEqual(['c-obj']);
    expect(s.completedTaskIds).toEqual(['c-task']);
    saveState(storage, 'shoreline', reducer(s, { type: 'toggleObjectiveDone', objectiveId: 'o1' }));
    expect(load(storage, 'customs').doneObjectiveIds).toEqual(['c-obj', 'o1']);
  });

  test('옮기기: 진행 기록이 아직 없으면 옛 키와 맵별 키의 진행을 합쳐 한 번 만든다', () => {
    const storage = memStorage();
    storage.data.set(LEGACY_KEY, JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: null, doneObjectiveIds: ['o1'], completedTaskIds: ['t2'] }));
    storage.data.set(CUSTOMS_KEY, JSON.stringify({ selectedTaskIds: [], spawnPoiId: null, doneObjectiveIds: ['o3'], completedTaskIds: [] }));
    migrateLegacyState(storage, ['shoreline', 'customs']);
    expect(load(storage, 'customs')).toEqual(state({ doneObjectiveIds: ['o1', 'o3'], completedTaskIds: ['t2'] }));
    expect(load(storage, 'shoreline')).toEqual(loaded({ selectedTaskIds: ['t1'], doneObjectiveIds: ['o1', 'o3'], completedTaskIds: ['t2'] }));
    // 진행 기록이 생긴 뒤에는 다시 합치지 않는다(완료를 풀어도 되살아나지 않음).
    saveState(storage, 'customs', state({ doneObjectiveIds: [] }));
    migrateLegacyState(storage, ['shoreline', 'customs']);
    expect(load(storage, 'shoreline').doneObjectiveIds).toEqual([]);
  });

  test('옛 키(맵 없음)는 쇼어라인 키로 한 번만 옮기고 지운다', () => {
    const storage = memStorage();
    storage.data.set(LEGACY_KEY, JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: null, doneObjectiveIds: [], completedTaskIds: [] }));
    migrateLegacyState(storage);
    expect([...storage.data.keys()]).toEqual([KEY, PROGRESS_KEY]);
    expect(load(storage, 'shoreline')).toEqual(loaded({ selectedTaskIds: ['t1'] }));
    expect(load(storage, 'customs')).toEqual(empty);
    // 옮긴 뒤에 쇼어라인 상태가 바뀌면 다시 옮겨도 덮어쓰지 않는다.
    saveState(storage, 'shoreline', state({ selectedTaskIds: ['t3'] }));
    migrateLegacyState(storage);
    expect(load(storage, 'shoreline')).toEqual(loaded({ selectedTaskIds: ['t3'] }));
  });

  test('옛 키와 새 쇼어라인 키가 둘 다 있으면 새 키를 두고 옛 키만 지운다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', state({ selectedTaskIds: ['t2'] }));
    storage.data.set(LEGACY_KEY, JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: null, doneObjectiveIds: [], completedTaskIds: [] }));
    migrateLegacyState(storage);
    expect([...storage.data.keys()]).toEqual([KEY, PROGRESS_KEY]);
    expect(load(storage, 'shoreline')).toEqual(loaded({ selectedTaskIds: ['t2'] }));
  });

  test('옮기기: 저장소가 없거나 예외를 던져도 조용히 넘어간다', () => {
    expect(() => migrateLegacyState(null)).not.toThrow();
    const blocked = {
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(() => migrateLegacyState(blocked)).not.toThrow();
  });

  test('레이드 중인지(스폰을 고른 저장 상태가 있는지)는 그 맵 키만 본다', () => {
    const storage = memStorage();
    expect(hasSavedRaid(storage, 'shoreline')).toBe(false);
    saveState(storage, 'shoreline', inRaid);
    expect(hasSavedRaid(storage, 'shoreline')).toBe(true);
    expect(hasSavedRaid(storage, 'customs')).toBe(false);
    saveState(storage, 'shoreline', state({ selectedTaskIds: ['t1'] }));
    expect(hasSavedRaid(storage, 'shoreline')).toBe(false);
    storage.data.set(CUSTOMS_KEY, '{broken');
    expect(hasSavedRaid(storage, 'customs')).toBe(false);
    expect(hasSavedRaid(null, 'customs')).toBe(false);
  });
});

describe('진행 상황: profile·진행 중(acceptedTaskIds)', () => {
  test('옛 형식(profile·acceptedTaskIds 없음)도 그대로 읽고 둘은 빈 값으로 둔다', () => {
    const storage = memStorage();
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: ['o1'], completedTaskIds: ['t2'] }));
    expect(load(storage)).toEqual(state({ doneObjectiveIds: ['o1'], completedTaskIds: ['t2'] }));
  });

  test('옛 형식 진행 키 + 맵별 선택: 고른 퀘스트는 진행 중으로 읽는다(끝낸 퀘스트는 빼고)', () => {
    const storage = memStorage();
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: [], completedTaskIds: ['t2'] }));
    storage.data.set(KEY, JSON.stringify({ selectedTaskIds: ['t1', 't2'], spawnPoiId: null }));
    const s = load(storage);
    expect(s.selectedTaskIds).toEqual(['t1', 't2']);
    expect(s.acceptedTaskIds).toEqual(['t1']);
  });

  test('profile·진행 중 저장과 읽기 왕복. 다른 맵 퀘스트 id도 버리지 않는다', () => {
    const storage = memStorage();
    const profile = { level: 15, faction: 'BEAR' as const, loyalty: { P: 2, S: 1 } };
    saveState(storage, 'shoreline', state({ acceptedTaskIds: ['t1', 'other-map'], profile }));
    const s = load(storage);
    expect(s.acceptedTaskIds).toEqual(['t1', 'other-map']);
    expect(s.profile).toEqual(profile);
  });

  test.each([
    ['음수 레벨', { level: -3 }, {}],
    ['정수 아닌 레벨', { level: 2.5 }, {}],
    ['모르는 진영', { faction: 'SCAV' }, {}],
    ['우호도 범위 밖·문자열', { loyalty: { P: 5, S: 0, T: '2', J: 3 } }, { loyalty: { J: 3 } }],
    ['profile이 배열', [], {}],
    ['맞는 값은 살린다', { level: 1, faction: 'USEC', extra: 1 }, { level: 1, faction: 'USEC' }],
  ])('잘못된 profile 값(%s)은 그 값만 버린다', (_name, profile, expected) => {
    const storage = memStorage();
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: [], completedTaskIds: ['t2'], acceptedTaskIds: ['t1'], profile }));
    const s = load(storage);
    expect(s.profile).toEqual(expected);
    expect(s.completedTaskIds).toEqual(['t2']);
    expect(s.acceptedTaskIds).toEqual(['t1']);
  });

  test('진행 중이 문자열 배열이 아니면 진행 중만 비운다', () => {
    const storage = memStorage();
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: [], completedTaskIds: ['t2'], acceptedTaskIds: [1] }));
    const s = load(storage);
    expect(s.acceptedTaskIds).toEqual([]);
    expect(s.completedTaskIds).toEqual(['t2']);
  });

  test('퀘스트를 완료로 기록하면(레이드 중 완료) 진행 중에서 뺀다', () => {
    const s = reducer(state({ acceptedTaskIds: ['t1', 't2'], selectedTaskIds: ['t1'] }), {
      type: 'markTaskCompleted',
      taskId: 't1',
      objectiveIds: [],
    });
    expect(s.acceptedTaskIds).toEqual(['t2']);
    expect(s.completedTaskIds).toEqual(['t1']);
  });

  test('setProfile은 profile만 바꾼다', () => {
    const before = state({ completedTaskIds: ['t1'] });
    const s = reducer(before, { type: 'setProfile', profile: { level: 10 } });
    expect(s).toEqual({ ...before, profile: { level: 10 } });
  });
});

describe('실패 퀘스트(failedTaskIds)', () => {
  test('옛 형식(실패 없음)은 빈 목록으로 읽고, 저장 왕복', () => {
    const storage = memStorage();
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: [], completedTaskIds: ['t1'] }));
    expect(load(storage).failedTaskIds).toEqual([]);
    saveState(storage, 'shoreline', state({ completedTaskIds: ['t1'], failedTaskIds: ['t2'] }));
    expect(load(storage).failedTaskIds).toEqual(['t2']);
    storage.data.set(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: [], completedTaskIds: [], failedTaskIds: 'x' }));
    expect(load(storage).failedTaskIds).toEqual([]);
  });

  test('applyProgress: 진행 기록만 바꾸고 선택·루트는 그대로', () => {
    const s0 = { ...inRaid, pendingRequestId: null };
    const progress = { doneObjectiveIds: ['o2'], completedTaskIds: ['t3'], acceptedTaskIds: [], failedTaskIds: ['t2'], profile: { level: 20 } };
    const s = reducer(s0, { type: 'applyProgress', progress });
    expect(s).toEqual({ ...s0, ...progress });
    expect(s.route).toBe(s0.route);
  });
});

describe('TarkovTracker 연동 설정', () => {
  test('없거나 깨졌으면 기본값(모두 꺼짐), 틀린 칸만 기본값', () => {
    expect(loadTracker(null)).toEqual(EMPTY_TRACKER);
    const storage = memStorage();
    expect(loadTracker(storage)).toEqual({ token: '', autoImport: false });
    storage.data.set(TRACKER_KEY, '{oops');
    expect(loadTracker(storage)).toEqual(EMPTY_TRACKER);
    storage.data.set(TRACKER_KEY, JSON.stringify({ token: 5, autoImport: 'yes', writeEnabled: true }));
    expect(loadTracker(storage)).toEqual({ token: '', autoImport: false });
  });

  test('저장 왕복, 모두 비우면 키를 지운다', () => {
    const storage = memStorage();
    const t = { token: 'PVE_x', autoImport: true, etag: 'W/"1"', lastImportedAt: '2026-11-16T00:00:00.000Z' };
    saveTracker(storage, t);
    expect(loadTracker(storage)).toEqual(t);
    saveTracker(storage, EMPTY_TRACKER);
    expect(storage.data.has(TRACKER_KEY)).toBe(false);
  });
});

describe('패스(skippedObjectiveIds)', () => {
  const r = route(3, ['o1', 'o2', 'o3']);

  test('다음 정류장은 완료와 패스를 모두 건너뛴다', () => {
    expect(nextStopIndex(state({ route: r, skippedObjectiveIds: ['o1'] }))).toBe(1);
    expect(nextStopIndex(state({ route: r, doneObjectiveIds: ['o1'], skippedObjectiveIds: ['o2'] }))).toBe(2);
    expect(nextStopIndex(state({ route: r, doneObjectiveIds: ['o1', 'o3'], skippedObjectiveIds: ['o2'] }))).toBeNull();
  });

  test('skipObjective는 완료로 기록하지 않고 패스만 더한다(중복 없음)', () => {
    const s = reducer(state({ route: r }), { type: 'skipObjective', objectiveId: 'o1' });
    expect(s.skippedObjectiveIds).toEqual(['o1']);
    expect(s.doneObjectiveIds).toEqual([]);
    expect(reducer(s, { type: 'skipObjective', objectiveId: 'o1' }).skippedObjectiveIds).toEqual(['o1']);
  });

  test('unskipObjective: 패스를 취소하면 다시 다음 미션 후보가 된다', () => {
    const s = state({ route: r, skippedObjectiveIds: ['o1'] });
    expect(nextStopIndex(s)).toBe(1);
    const back = reducer(s, { type: 'unskipObjective', objectiveId: 'o1' });
    expect(back.skippedObjectiveIds).toEqual([]);
    expect(nextStopIndex(back)).toBe(0);
  });

  test('레이드 종료·스폰 다시 선택·스폰 해제에서 패스 목록을 비운다', () => {
    const s = state({ route: r, spawnPoiId: 3, skippedObjectiveIds: ['o1'] });
    expect(reducer(s, { type: 'endRaid' }).skippedObjectiveIds).toEqual([]);
    expect(reducer(s, { type: 'resetSpawn' }).skippedObjectiveIds).toEqual([]);
    const picked = reducer(s, { type: 'pickSpawn', poiId: 4, requestId: 9, plannedTaskIds: ['t1'], plannedDoneIds: [] });
    expect(picked.skippedObjectiveIds).toEqual([]);
  });

  test('새로고침 복원 재계산(restore)은 패스를 지우지 않는다', () => {
    const s = state({ spawnPoiId: 3, skippedObjectiveIds: ['o1'] });
    const restored = reducer(s, { type: 'pickSpawn', poiId: 3, requestId: 2, plannedTaskIds: ['t1'], plannedDoneIds: [], restore: true });
    expect(restored.skippedObjectiveIds).toEqual(['o1']);
    expect(restored.route).toBeNull();
  });

  test('저장·복원: 새로고침에는 유지하고, 옛 형식(필드 없음)은 빈 목록으로 읽는다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', { ...inRaid, skippedObjectiveIds: ['o1'] });
    expect(load(storage).skippedObjectiveIds).toEqual(['o1']);
    const old = memStorage();
    old.setItem(KEY, JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: 3, plannedTaskIds: ['t1'], plannedDoneIds: [] }));
    expect(load(old).skippedObjectiveIds).toEqual([]);
  });

  test('저장된 패스 중 지금 데이터에 없는 목표 id는 버리고, 스폰이 복원되지 않으면 비운다', () => {
    const storage = memStorage();
    saveState(storage, 'shoreline', { ...inRaid, skippedObjectiveIds: ['o1', 'gone'] });
    expect(load(storage).skippedObjectiveIds).toEqual(['o1']);
    const noSpawn = memStorage();
    noSpawn.setItem(KEY, JSON.stringify({ selectedTaskIds: ['t1'], spawnPoiId: null, skippedObjectiveIds: ['o1'] }));
    expect(load(noSpawn).skippedObjectiveIds).toEqual([]);
  });
});

describe('체크포인트 일괄 완료·패스', () => {
  const r = route(3, ['o1', 'o2', 'o3']);

  test('completeObjectives는 여러 미션을 한 번에 완료로 기록한다(중복 없음)', () => {
    const s = reducer(state({ route: r, doneObjectiveIds: ['o1'] }), { type: 'completeObjectives', objectiveIds: ['o1', 'o2'] });
    expect(s.doneObjectiveIds).toEqual(['o1', 'o2']);
    expect(nextStopIndex(s)).toBe(2);
  });

  test('skipObjectives는 여러 미션을 한 번에 패스한다(완료로 기록하지 않는다)', () => {
    const s = reducer(state({ route: r }), { type: 'skipObjectives', objectiveIds: ['o1', 'o2'] });
    expect(s.skippedObjectiveIds).toEqual(['o1', 'o2']);
    expect(s.doneObjectiveIds).toEqual([]);
    expect(nextStopIndex(s)).toBe(2);
  });
});
