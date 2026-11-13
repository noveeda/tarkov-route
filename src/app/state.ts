import type { QuestRoute } from '../engine/questRoute.ts';

// 화면 상태. React와 window에 기대지 않는 순수 모듈이고, 저장소는 인자로 받는다.
export type AppState = {
  selectedTaskIds: string[];
  spawnPoiId: number | null;
  doneObjectiveIds: string[];
  completedTaskIds: string[];
  route: QuestRoute | null;
  pendingRequestId: number | null;
  search: string;
  // 스폰을 고른 순간의 선택과 완료 목표. 루트는 이것으로만 계산하므로 새로고침해도 같은 루트가 나온다.
  // 스폰이 있을 때만 값이 있다.
  plannedTaskIds: string[] | null;
  plannedDoneIds: string[] | null;
};

export type Action =
  | { type: 'toggleTask'; taskId: string }
  | { type: 'setSearch'; text: string }
  | { type: 'pickSpawn'; poiId: number; requestId: number; plannedTaskIds: string[]; plannedDoneIds: string[] }
  | { type: 'routeResult'; requestId: number; route: QuestRoute }
  | { type: 'resetSpawn' }
  | { type: 'toggleObjectiveDone'; objectiveId: string }
  | { type: 'markTaskCompleted'; taskId: string; objectiveIds: string[] }
  | { type: 'endRaid' };

// 저장 키는 맵별이다(tarkov-route.v1.<mapId>.state). 맵을 바꿔도 다른 맵의 선택·스폰·진행 기록이 섞이지 않는다.
function stateKey(mapId: string): string {
  return `tarkov-route.v1.${mapId}.state`;
}

// 맵별 키 이전(쇼어라인만 있던 때)의 키. 처음 읽을 때 쇼어라인 키로 옮기고 지운다.
const LEGACY_STATE_KEY = 'tarkov-route.v1.state';

const EMPTY: AppState = {
  selectedTaskIds: [],
  spawnPoiId: null,
  doneObjectiveIds: [],
  completedTaskIds: [],
  route: null,
  pendingRequestId: null,
  search: '',
  plannedTaskIds: null,
  plannedDoneIds: null,
};

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

// 스폰을 풀면 루트와 계산 기준도 함께 버린다. 완료 목표는 퀘스트의 진행이라 남긴다.
// 대기 요청도 비워서 늦게 도착한 이전 결과가 들어오지 못하게 한다.
function withoutSpawn(s: AppState): AppState {
  return { ...s, spawnPoiId: null, route: null, pendingRequestId: null, plannedTaskIds: null, plannedDoneIds: null };
}

// 선택이 바뀌면 이전 루트는 맞지 않으므로 스폰부터 다시 고르게 한다(Review Focus 1).
function withSelection(s: AppState, selectedTaskIds: string[]): AppState {
  return { ...withoutSpawn(s), selectedTaskIds };
}

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'toggleTask':
      return withSelection(s, toggle(s.selectedTaskIds, a.taskId));
    case 'setSearch':
      return { ...s, search: a.text };
    case 'pickSpawn':
      return {
        ...s,
        spawnPoiId: a.poiId,
        pendingRequestId: a.requestId,
        route: null,
        plannedTaskIds: a.plannedTaskIds,
        plannedDoneIds: a.plannedDoneIds,
      };
    case 'routeResult':
      if (a.requestId !== s.pendingRequestId) return s;
      return { ...s, route: a.route, pendingRequestId: null };
    case 'resetSpawn':
      return withoutSpawn(s);
    case 'toggleObjectiveDone':
      return { ...s, doneObjectiveIds: toggle(s.doneObjectiveIds, a.objectiveId) };
    case 'markTaskCompleted': {
      // 레이드 중에 기록하므로 스폰·루트·대기 요청은 그대로 두고 다시 계산하지 않는다.
      // 루트에 남은 정류장과 탈출구는 그대로 보이고, 비우는 일은 레이드 종료가 맡는다.
      // 끝난 퀘스트의 완료 목표는 지운다. 이번 루트에서는 doneInRaid가 계속 완료로 보여 준다.
      const completedTaskIds = s.completedTaskIds.includes(a.taskId)
        ? s.completedTaskIds
        : [...s.completedTaskIds, a.taskId];
      const drop = new Set(a.objectiveIds);
      return {
        ...s,
        completedTaskIds,
        selectedTaskIds: s.selectedTaskIds.filter((x) => x !== a.taskId),
        doneObjectiveIds: s.doneObjectiveIds.filter((x) => !drop.has(x)),
      };
    }
    case 'endRaid':
      // 레이드에서 죽어도 이미 한 목표는 남아 있으므로 완료 목표는 다음 레이드로 넘긴다.
      return withoutSpawn(s);
  }
}

// 루트 화면에서 완료로 보는 목표: 완료 기록한 목표와, 레이드 중에 퀘스트 완료로 기록한 퀘스트의 루트 목표.
// 루트가 있는 동안 선택에서 빠지는 길은 퀘스트 완료 기록뿐이므로(선택을 바꾸면 루트가 지워진다)
// "완료 목록에 있고 선택에는 없는 퀘스트"가 곧 이번 레이드에서 끝낸 퀘스트다.
export function doneInRaid(
  s: Pick<AppState, 'doneObjectiveIds' | 'route' | 'selectedTaskIds' | 'completedTaskIds'>,
  taskOf: (objectiveId: string) => string | undefined,
): Set<string> {
  const done = new Set(s.doneObjectiveIds);
  if (!s.route) return done;
  const selected = new Set(s.selectedTaskIds);
  const finished = new Set(s.completedTaskIds.filter((t) => !selected.has(t)));
  for (const id of [...s.route.stops.map((x) => x.objectiveId), ...s.route.onTheWay]) {
    const taskId = taskOf(id);
    if (taskId !== undefined && finished.has(taskId)) done.add(id);
  }
  return done;
}

// 다음에 갈 정류장: 완료하지 않은 첫 정류장. 루트가 없거나 모두 완료했으면 null.
export function nextStopIndex(s: AppState): number | null {
  if (!s.route) return null;
  const stopTask = new Map(s.route.stops.map((x) => [x.objectiveId, x.taskId]));
  const done = doneInRaid(s, (id) => stopTask.get(id));
  const i = s.route.stops.findIndex((stop) => !done.has(stop.objectiveId));
  return i < 0 ? null : i;
}

type Saved = Pick<
  AppState,
  'selectedTaskIds' | 'spawnPoiId' | 'doneObjectiveIds' | 'completedTaskIds' | 'plannedTaskIds' | 'plannedDoneIds'
>;

// route는 저장하지 않는다. 복원한 뒤 스폰이 있으면 다시 계산한다.
export function saveState(storage: Pick<Storage, 'setItem'> | null, mapId: string, s: AppState): void {
  const saved: Saved = {
    selectedTaskIds: s.selectedTaskIds,
    spawnPoiId: s.spawnPoiId,
    doneObjectiveIds: s.doneObjectiveIds,
    completedTaskIds: s.completedTaskIds,
    plannedTaskIds: s.plannedTaskIds,
    plannedDoneIds: s.plannedDoneIds,
  };
  try {
    storage?.setItem(stateKey(mapId), JSON.stringify(saved));
  } catch {
    // 저장소가 꽉 찼거나 막혀 있어도 화면은 계속 동작해야 한다.
  }
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

// 계산 기준은 나중에 더한 값이라 없거나 null이면 기준 없음으로 본다. 다른 형식이면 깨진 값이다.
function isOptionalStringArray(v: unknown): v is string[] | null | undefined {
  return v === undefined || v === null || isStringArray(v);
}

function parseSaved(raw: string): Saved | null {
  const v: unknown = JSON.parse(raw);
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const { selectedTaskIds, spawnPoiId, doneObjectiveIds, completedTaskIds, plannedTaskIds, plannedDoneIds } = v as Record<
    string,
    unknown
  >;
  if (!isStringArray(selectedTaskIds) || !isStringArray(doneObjectiveIds) || !isStringArray(completedTaskIds)) return null;
  if (!isOptionalStringArray(plannedTaskIds) || !isOptionalStringArray(plannedDoneIds)) return null;
  if (spawnPoiId !== null && !Number.isInteger(spawnPoiId)) return null;
  return {
    selectedTaskIds,
    spawnPoiId: spawnPoiId as number | null,
    doneObjectiveIds,
    completedTaskIds,
    plannedTaskIds: plannedTaskIds ?? null,
    plannedDoneIds: plannedDoneIds ?? null,
  };
}

// 깨졌거나 형식이 다른 값, 없는 저장소, 읽기 예외는 모두 빈 상태로 시작한다(Review Focus 4).
// 형식이 맞더라도 지금 데이터에 없는 id는 조용히 버린다(Review Focus 5).
export function loadState(
  storage: Pick<Storage, 'getItem'> | null,
  mapId: string,
  validTaskIds: Set<string>,
  validObjectiveIds: Set<string>,
  validSpawnIds: Set<number>,
): AppState {
  let saved: Saved | null;
  try {
    const raw = storage?.getItem(stateKey(mapId));
    saved = raw == null ? null : parseSaved(raw);
  } catch {
    saved = null;
  }
  if (!saved) return { ...EMPTY };
  const restored: AppState = {
    ...EMPTY,
    selectedTaskIds: saved.selectedTaskIds.filter((id) => validTaskIds.has(id)),
    doneObjectiveIds: saved.doneObjectiveIds.filter((id) => validObjectiveIds.has(id)),
    completedTaskIds: saved.completedTaskIds.filter((id) => validTaskIds.has(id)),
  };
  // 스폰은 계산 기준과 함께만 복원한다. 기준 없이는 같은 루트를 다시 만들 수 없다.
  const plannedTaskIds = saved.plannedTaskIds?.filter((id) => validTaskIds.has(id)) ?? [];
  if (
    saved.spawnPoiId === null ||
    !validSpawnIds.has(saved.spawnPoiId) ||
    plannedTaskIds.length === 0 ||
    saved.plannedDoneIds === null
  ) {
    return restored;
  }
  return {
    ...restored,
    spawnPoiId: saved.spawnPoiId,
    plannedTaskIds,
    plannedDoneIds: saved.plannedDoneIds.filter((id) => validObjectiveIds.has(id)),
  };
}

// 옛 키(맵 없음)를 쇼어라인 키로 옮긴다. 쇼어라인 키가 이미 있으면 그것을 두고 옛 키만 지운다.
// 옮긴 뒤에는 옛 키가 없으므로 다시 불러도 아무 일도 하지 않는다.
export function migrateLegacyState(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null): void {
  try {
    const legacy = storage?.getItem(LEGACY_STATE_KEY);
    if (storage == null || legacy == null) return;
    const target = stateKey('shoreline');
    if (storage.getItem(target) == null) storage.setItem(target, legacy);
    storage.removeItem(LEGACY_STATE_KEY);
  } catch {
    // 옮기지 못해도 화면은 빈 상태로 시작할 수 있다.
  }
}

// 이 맵에 스폰을 고른(레이드 중인) 저장 상태가 있는지. 맵을 바꾸기 전에 확인을 받는 데 쓴다.
export function hasSavedRaid(storage: Pick<Storage, 'getItem'> | null, mapId: string): boolean {
  try {
    const raw = storage?.getItem(stateKey(mapId));
    return raw != null && (parseSaved(raw)?.spawnPoiId ?? null) !== null;
  } catch {
    return false;
  }
}
