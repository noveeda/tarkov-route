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
};

export type Action =
  | { type: 'toggleTask'; taskId: string }
  | { type: 'setSearch'; text: string }
  | { type: 'pickSpawn'; poiId: number; requestId: number }
  | { type: 'routeResult'; requestId: number; route: QuestRoute }
  | { type: 'resetSpawn' }
  | { type: 'toggleObjectiveDone'; objectiveId: string }
  | { type: 'markTaskCompleted'; taskId: string }
  | { type: 'endRaid' };

const STORAGE_KEY = 'tarkov-route.v1.state';

const EMPTY: AppState = {
  selectedTaskIds: [],
  spawnPoiId: null,
  doneObjectiveIds: [],
  completedTaskIds: [],
  route: null,
  pendingRequestId: null,
  search: '',
};

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

// 선택이 바뀌면 이전 루트는 맞지 않으므로 스폰부터 다시 고르게 한다(Review Focus 1).
// 대기 요청도 비워서 늦게 도착한 이전 결과가 들어오지 못하게 한다.
function withSelection(s: AppState, selectedTaskIds: string[]): AppState {
  return { ...s, selectedTaskIds, route: null, spawnPoiId: null, pendingRequestId: null };
}

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'toggleTask':
      return withSelection(s, toggle(s.selectedTaskIds, a.taskId));
    case 'setSearch':
      return { ...s, search: a.text };
    case 'pickSpawn':
      return { ...s, spawnPoiId: a.poiId, pendingRequestId: a.requestId, route: null };
    case 'routeResult':
      if (a.requestId !== s.pendingRequestId) return s;
      return { ...s, route: a.route, pendingRequestId: null };
    case 'resetSpawn':
      return { ...s, spawnPoiId: null, route: null, pendingRequestId: null };
    case 'toggleObjectiveDone':
      return { ...s, doneObjectiveIds: toggle(s.doneObjectiveIds, a.objectiveId) };
    case 'markTaskCompleted': {
      const completed = s.completedTaskIds.includes(a.taskId)
        ? s
        : { ...s, completedTaskIds: [...s.completedTaskIds, a.taskId] };
      // 선택하지 않은 퀘스트라면 선택이 그대로이므로 진행 중인 루트를 지우지 않는다.
      if (!s.selectedTaskIds.includes(a.taskId)) return completed;
      // 레이드 중에 기록하므로 스폰은 남기고 루트만 지운다. 화면이 같은 스폰에서 남은 퀘스트로 다시 계산한다.
      // 대기 요청도 비워서 빠진 퀘스트가 든 이전 결과가 들어오지 못하게 한다. 선택이 비면 스폰도 지운다.
      const selectedTaskIds = s.selectedTaskIds.filter((x) => x !== a.taskId);
      return {
        ...completed,
        selectedTaskIds,
        route: null,
        pendingRequestId: null,
        spawnPoiId: selectedTaskIds.length > 0 ? s.spawnPoiId : null,
      };
    }
    case 'endRaid':
      return { ...s, spawnPoiId: null, route: null, doneObjectiveIds: [], pendingRequestId: null };
  }
}

// 다음에 갈 정류장: 완료하지 않은 첫 정류장. 루트가 없거나 모두 완료했으면 null.
export function nextStopIndex(s: AppState): number | null {
  if (!s.route) return null;
  const done = new Set(s.doneObjectiveIds);
  const i = s.route.stops.findIndex((stop) => !done.has(stop.objectiveId));
  return i < 0 ? null : i;
}

type Saved = Pick<AppState, 'selectedTaskIds' | 'spawnPoiId' | 'doneObjectiveIds' | 'completedTaskIds'>;

// route는 저장하지 않는다. 복원한 뒤 스폰이 있으면 다시 계산한다.
export function saveState(storage: Pick<Storage, 'setItem'> | null, s: AppState): void {
  const saved: Saved = {
    selectedTaskIds: s.selectedTaskIds,
    spawnPoiId: s.spawnPoiId,
    doneObjectiveIds: s.doneObjectiveIds,
    completedTaskIds: s.completedTaskIds,
  };
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // 저장소가 꽉 찼거나 막혀 있어도 화면은 계속 동작해야 한다.
  }
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

function parseSaved(raw: string): Saved | null {
  const v: unknown = JSON.parse(raw);
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const { selectedTaskIds, spawnPoiId, doneObjectiveIds, completedTaskIds } = v as Record<string, unknown>;
  if (!isStringArray(selectedTaskIds) || !isStringArray(doneObjectiveIds) || !isStringArray(completedTaskIds)) return null;
  if (spawnPoiId !== null && !Number.isInteger(spawnPoiId)) return null;
  return { selectedTaskIds, spawnPoiId: spawnPoiId as number | null, doneObjectiveIds, completedTaskIds };
}

// 깨졌거나 형식이 다른 값, 없는 저장소, 읽기 예외는 모두 빈 상태로 시작한다(Review Focus 4).
// 형식이 맞더라도 지금 데이터에 없는 id는 조용히 버린다(Review Focus 5).
export function loadState(
  storage: Pick<Storage, 'getItem'> | null,
  validTaskIds: Set<string>,
  validObjectiveIds: Set<string>,
  validSpawnIds: Set<number>,
): AppState {
  let saved: Saved | null;
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    saved = raw == null ? null : parseSaved(raw);
  } catch {
    saved = null;
  }
  if (!saved) return { ...EMPTY };
  return {
    ...EMPTY,
    selectedTaskIds: saved.selectedTaskIds.filter((id) => validTaskIds.has(id)),
    spawnPoiId: saved.spawnPoiId !== null && validSpawnIds.has(saved.spawnPoiId) ? saved.spawnPoiId : null,
    doneObjectiveIds: saved.doneObjectiveIds.filter((id) => validObjectiveIds.has(id)),
    completedTaskIds: saved.completedTaskIds.filter((id) => validTaskIds.has(id)),
  };
}
