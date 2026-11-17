import type { QuestRoute } from '../engine/questRoute.ts';
import type { Profile } from './availability.ts';

// 화면 상태. React와 window에 기대지 않는 순수 모듈이고, 저장소는 인자로 받는다.
export type AppState = {
  selectedTaskIds: string[];
  spawnPoiId: number | null;
  doneObjectiveIds: string[];
  // 이번 레이드에서 패스한 정류장(완료가 아니다). 레이드 종료·루트 재계산 때 비운다.
  skippedObjectiveIds: string[];
  completedTaskIds: string[];
  // 진행 중: 인게임에서 받아 둔(수락한) 퀘스트. 사용자가 표시한다. 모든 맵 퀘스트 id가 들어 있을 수 있다.
  acceptedTaskIds: string[];
  // 실패한 퀘스트(TarkovTracker에서 가져옴). 완료와 따로 둔다. 분기 판정(failedBy)과 함께 쓴다.
  failedTaskIds: string[];
  // 사용자가 직접 입력한 레벨·진영·상인 우호도. 입력하지 않은 값은 없다.
  profile: Profile;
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
  // 여러 퀘스트를 한 번에 루트에 더한다("이 맵 진행 중 전부 선택"). 이미 고른 것은 그대로.
  | { type: 'selectTasks'; taskIds: string[] }
  | { type: 'setSearch'; text: string }
  | { type: 'pickSpawn'; poiId: number; requestId: number; plannedTaskIds: string[]; plannedDoneIds: string[]; restore?: boolean }
  | { type: 'routeResult'; requestId: number; route: QuestRoute }
  | { type: 'resetSpawn' }
  | { type: 'toggleObjectiveDone'; objectiveId: string }
  | { type: 'skipObjective'; objectiveId: string }
  | { type: 'unskipObjective'; objectiveId: string }
  // 체크포인트 하나(같은 자리 미션 여럿)를 한 번에 완료·패스한다.
  | { type: 'completeObjectives'; objectiveIds: string[] }
  | { type: 'skipObjectives'; objectiveIds: string[] }
  | { type: 'markTaskCompleted'; taskId: string; objectiveIds: string[] }
  | { type: 'setProfile'; profile: Profile }
  | { type: 'acceptTask'; taskId: string }
  | { type: 'unacceptTask'; taskId: string }
  | { type: 'setCompleted'; taskIds: string[]; completed: boolean }
  // TarkovTracker 가져오기 결과(trackerSync의 applyMerge·applyFollow). 선택·루트는 건드리지 않는다.
  | { type: 'applyProgress'; progress: Progress }
  | { type: 'endRaid' };

// 선택·스폰·계산 기준은 맵별 키(tarkov-route.v1.<mapId>.state)에 둔다. 맵을 바꿔도 다른 맵의 루트가 섞이지 않는다.
function stateKey(mapId: string): string {
  return `tarkov-route.v1.${mapId}.state`;
}

// 진행 기록(완료 목표·완료 퀘스트)은 맵이 아니라 계정 단위라 모든 맵이 키 하나를 같이 쓴다.
// 두 맵에 걸친 퀘스트는 한 맵에서 끝내면 다른 맵에서도 끝난 것이다.
const PROGRESS_KEY = 'tarkov-route.v1.progress';

// 맵별 키 이전(쇼어라인만 있던 때)의 키. 처음 읽을 때 쇼어라인 키로 옮기고 지운다.
const LEGACY_STATE_KEY = 'tarkov-route.v1.state';

const EMPTY: AppState = {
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
};

function addOnce(ids: string[], add: string[]): string[] {
  const out = [...ids];
  const have = new Set(ids);
  for (const id of add) {
    if (have.has(id)) continue;
    have.add(id);
    out.push(id);
  }
  return out;
}

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

// 스폰을 풀면 루트와 계산 기준도 함께 버린다. 완료 목표는 퀘스트의 진행이라 남긴다.
// 대기 요청도 비워서 늦게 도착한 이전 결과가 들어오지 못하게 한다.
function withoutSpawn(s: AppState): AppState {
  return { ...s, spawnPoiId: null, route: null, pendingRequestId: null, plannedTaskIds: null, plannedDoneIds: null, skippedObjectiveIds: [] };
}

// 선택이 바뀌면 이전 루트는 맞지 않으므로 스폰부터 다시 고르게 한다(Review Focus 1).
function withSelection(s: AppState, selectedTaskIds: string[]): AppState {
  return { ...withoutSpawn(s), selectedTaskIds };
}

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'toggleTask': {
      // 루트에 넣는 퀘스트는 인게임에서 받아 둔 퀘스트이므로 진행 중으로 표시한다. 빼도 진행 중은 남긴다.
      const adding = !s.selectedTaskIds.includes(a.taskId);
      const next = withSelection(s, toggle(s.selectedTaskIds, a.taskId));
      return adding ? { ...next, acceptedTaskIds: addOnce(s.acceptedTaskIds, [a.taskId]) } : next;
    }
    case 'selectTasks': {
      const adding = a.taskIds.filter((id) => !s.selectedTaskIds.includes(id));
      if (adding.length === 0) return s;
      const next = withSelection(s, addOnce(s.selectedTaskIds, adding));
      return { ...next, acceptedTaskIds: addOnce(s.acceptedTaskIds, adding) };
    }
    case 'acceptTask':
      return { ...s, acceptedTaskIds: addOnce(s.acceptedTaskIds, [a.taskId]) };
    case 'unacceptTask': {
      // 받지 않은 퀘스트는 루트에 둘 수 없으므로 선택에서도 뺀다. 선택하지 않았으면 루트는 그대로다.
      const next = { ...s, acceptedTaskIds: s.acceptedTaskIds.filter((x) => x !== a.taskId) };
      return s.selectedTaskIds.includes(a.taskId) ? withSelection(next, s.selectedTaskIds.filter((x) => x !== a.taskId)) : next;
    }
    case 'setCompleted': {
      // 진행 상황 창의 완료 표시(일괄 완료 포함). 레이드 흐름이 아니므로 선택·루트는 건드리지 않는다.
      if (!a.completed) {
        const drop = new Set(a.taskIds);
        return { ...s, completedTaskIds: s.completedTaskIds.filter((x) => !drop.has(x)) };
      }
      const done = new Set(a.taskIds);
      return {
        ...s,
        completedTaskIds: addOnce(s.completedTaskIds, a.taskIds),
        acceptedTaskIds: s.acceptedTaskIds.filter((x) => !done.has(x)),
      };
    }
    case 'applyProgress': {
      const { doneObjectiveIds, completedTaskIds, acceptedTaskIds, failedTaskIds, profile } = a.progress;
      return { ...s, doneObjectiveIds, completedTaskIds, acceptedTaskIds, failedTaskIds, profile };
    }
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
        // 새로고침 복원 재계산은 같은 레이드라 패스를 남긴다. 스폰을 새로 고른 것이면 비운다.
        skippedObjectiveIds: a.restore ? s.skippedObjectiveIds : [],
      };
    case 'routeResult':
      if (a.requestId !== s.pendingRequestId) return s;
      return { ...s, route: a.route, pendingRequestId: null };
    case 'resetSpawn':
      return withoutSpawn(s);
    case 'toggleObjectiveDone':
      return { ...s, doneObjectiveIds: toggle(s.doneObjectiveIds, a.objectiveId) };
    case 'skipObjective':
      return { ...s, skippedObjectiveIds: addOnce(s.skippedObjectiveIds, [a.objectiveId]) };
    case 'completeObjectives':
      return { ...s, doneObjectiveIds: addOnce(s.doneObjectiveIds, a.objectiveIds) };
    case 'skipObjectives':
      return { ...s, skippedObjectiveIds: addOnce(s.skippedObjectiveIds, a.objectiveIds) };
    case 'unskipObjective':
      return { ...s, skippedObjectiveIds: s.skippedObjectiveIds.filter((x) => x !== a.objectiveId) };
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
        acceptedTaskIds: s.acceptedTaskIds.filter((x) => x !== a.taskId),
        selectedTaskIds: s.selectedTaskIds.filter((x) => x !== a.taskId),
        doneObjectiveIds: s.doneObjectiveIds.filter((x) => !drop.has(x)),
      };
    }
    case 'setProfile':
      return { ...s, profile: a.profile };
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

// 다음에 갈 정류장: 완료도 패스도 하지 않은 첫 정류장. 루트가 없거나 모두 완료했으면 null.
export function nextStopIndex(s: AppState): number | null {
  if (!s.route) return null;
  const stopTask = new Map(s.route.stops.map((x) => [x.objectiveId, x.taskId]));
  const done = doneInRaid(s, (id) => stopTask.get(id));
  const skipped = new Set(s.skippedObjectiveIds);
  const i = s.route.stops.findIndex((stop) => !done.has(stop.objectiveId) && !skipped.has(stop.objectiveId));
  return i < 0 ? null : i;
}

type Saved = Pick<AppState, 'selectedTaskIds' | 'spawnPoiId' | 'plannedTaskIds' | 'plannedDoneIds' | 'skippedObjectiveIds'>;
export type Progress = Pick<AppState, 'doneObjectiveIds' | 'completedTaskIds' | 'acceptedTaskIds' | 'failedTaskIds' | 'profile'>;

// route는 저장하지 않는다. 복원한 뒤 스폰이 있으면 다시 계산한다.
export function saveState(storage: Pick<Storage, 'setItem'> | null, mapId: string, s: AppState): void {
  const saved: Saved = {
    selectedTaskIds: s.selectedTaskIds,
    spawnPoiId: s.spawnPoiId,
    plannedTaskIds: s.plannedTaskIds,
    plannedDoneIds: s.plannedDoneIds,
    skippedObjectiveIds: s.skippedObjectiveIds,
  };
  const progress: Progress = {
    doneObjectiveIds: s.doneObjectiveIds,
    completedTaskIds: s.completedTaskIds,
    acceptedTaskIds: s.acceptedTaskIds,
    failedTaskIds: s.failedTaskIds,
    profile: s.profile,
  };
  try {
    storage?.setItem(stateKey(mapId), JSON.stringify(saved));
    storage?.setItem(PROGRESS_KEY, JSON.stringify(progress));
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

function parseObject(raw: string): Record<string, unknown> | null {
  const v: unknown = JSON.parse(raw);
  return typeof v !== 'object' || v === null || Array.isArray(v) ? null : (v as Record<string, unknown>);
}

function parseSaved(raw: string): Saved | null {
  const v = parseObject(raw);
  if (!v) return null;
  const { selectedTaskIds, spawnPoiId, plannedTaskIds, plannedDoneIds, skippedObjectiveIds } = v;
  if (!isStringArray(selectedTaskIds)) return null;
  if (!isOptionalStringArray(plannedTaskIds) || !isOptionalStringArray(plannedDoneIds)) return null;
  if (spawnPoiId !== null && !Number.isInteger(spawnPoiId)) return null;
  return {
    selectedTaskIds,
    spawnPoiId: spawnPoiId as number | null,
    plannedTaskIds: plannedTaskIds ?? null,
    plannedDoneIds: plannedDoneIds ?? null,
    // 나중에 더한 값: 없거나 틀리면 빈 목록.
    skippedObjectiveIds: isStringArray(skippedObjectiveIds) ? skippedObjectiveIds : [],
  };
}

// 입력한 진행 상황. 나중에 더한 값이라 없으면 빈 값이고, 틀린 값(음수 레벨, 모르는 진영, 1~4 밖의 우호도)은 그 값만 버린다.
function parseProfile(v: unknown): Profile {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
  const { level, faction, loyalty } = v as Record<string, unknown>;
  const out: Profile = {};
  if (Number.isInteger(level) && (level as number) >= 1) out.level = level as number;
  if (faction === 'USEC' || faction === 'BEAR') out.faction = faction;
  if (typeof loyalty === 'object' && loyalty !== null && !Array.isArray(loyalty)) {
    const kept = Object.entries(loyalty).filter(([, ll]) => Number.isInteger(ll) && (ll as number) >= 1 && (ll as number) <= 4);
    if (kept.length > 0) out.loyalty = Object.fromEntries(kept) as Record<string, number>;
  }
  return out;
}

// 진행 기록. 진행 키 이전의 맵별 값(옛 형식)도 같은 모양이라 옮기기에서 같이 읽는다.
// 진행 중·실패·profile은 나중에 더한 값이라 없거나 틀리면 빈 값으로 읽는다(Review Focus 5).
function parseProgress(raw: string): Progress | null {
  const v = parseObject(raw);
  if (!v || !isStringArray(v.doneObjectiveIds) || !isStringArray(v.completedTaskIds)) return null;
  return {
    doneObjectiveIds: v.doneObjectiveIds,
    completedTaskIds: v.completedTaskIds,
    acceptedTaskIds: isStringArray(v.acceptedTaskIds) ? v.acceptedTaskIds : [],
    failedTaskIds: isStringArray(v.failedTaskIds) ? v.failedTaskIds : [],
    profile: parseProfile(v.profile),
  };
}

function readProgress(storage: Pick<Storage, 'getItem'> | null): Progress | null {
  try {
    const raw = storage?.getItem(PROGRESS_KEY);
    return raw == null ? null : parseProgress(raw);
  } catch {
    return null;
  }
}

// 깨졌거나 형식이 다른 값, 없는 저장소, 읽기 예외는 모두 빈 상태로 시작한다(Review Focus 4).
// 형식이 맞더라도 지금 데이터에 없는 선택·스폰·계산 기준 id는 조용히 버린다(Review Focus 5).
// 진행 기록은 다른 맵의 목표·퀘스트 id도 담고 있으므로 버리지 않는다(쓰는 곳은 모두 집합 포함 검사라 남아도 무해하다).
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
  const progress = readProgress(storage) ?? { doneObjectiveIds: [], completedTaskIds: [], acceptedTaskIds: [], failedTaskIds: [], profile: {} };
  if (!saved) return { ...EMPTY, ...progress };
  const selectedTaskIds = saved.selectedTaskIds.filter((id) => validTaskIds.has(id));
  // 루트에 고른 퀘스트는 진행 중이다. 진행 중이 없던 옛 형식 사용자도 고른 퀘스트가 진행 중으로 보이게 합친다.
  const completed = new Set(progress.completedTaskIds);
  const restored: AppState = {
    ...EMPTY,
    ...progress,
    acceptedTaskIds: addOnce(progress.acceptedTaskIds, selectedTaskIds.filter((id) => !completed.has(id))),
    selectedTaskIds,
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
    skippedObjectiveIds: saved.skippedObjectiveIds.filter((id) => validObjectiveIds.has(id)),
  };
}

// 옛 키(맵 없음)를 쇼어라인 키로 옮긴다. 쇼어라인 키가 이미 있으면 그것을 두고 옛 키만 지운다.
// 진행 키가 아직 없으면 옛 키와 맵별 키(mapIds)에 들어 있던 진행 기록을 합쳐 한 번 만든다.
// 옮긴 뒤에는 옛 키가 없고 진행 키가 있으므로 다시 불러도 아무 일도 하지 않는다.
export function migrateLegacyState(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
  mapIds: readonly string[] = ['shoreline'],
): void {
  try {
    if (storage == null) return;
    const legacy = storage.getItem(LEGACY_STATE_KEY);
    if (legacy != null) {
      const target = stateKey('shoreline');
      if (storage.getItem(target) == null) storage.setItem(target, legacy);
      storage.removeItem(LEGACY_STATE_KEY);
    }
    if (storage.getItem(PROGRESS_KEY) != null) return;
    const done = new Set<string>();
    const completed = new Set<string>();
    let found = false;
    for (const id of mapIds) {
      const raw = storage.getItem(stateKey(id));
      const p = raw == null ? null : parseProgress(raw);
      if (!p) continue;
      found = true;
      p.doneObjectiveIds.forEach((x) => done.add(x));
      p.completedTaskIds.forEach((x) => completed.add(x));
    }
    if (found) storage.setItem(PROGRESS_KEY, JSON.stringify({ doneObjectiveIds: [...done], completedTaskIds: [...completed] }));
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

// TarkovTracker 연동 설정. 토큰은 이 브라우저의 로컬 저장소에만 둔다(계정 단위, 맵과 상관없음).
export const TRACKER_KEY = 'tarkov-route.v1.tarkovTracker';
export type TrackerSettings = {
  token: string;
  // 사이트를 열 때 한 번 가져오기(기본 꺼짐).
  autoImport: boolean;
  // 마지막으로 적용한 응답의 ETag와 시각(ISO). 자동 가져오기는 ETag로 바뀐 것이 없으면 건너뛴다.
  etag?: string;
  lastImportedAt?: string;
};
export const EMPTY_TRACKER: TrackerSettings = { token: '', autoImport: false };

// 없거나 깨졌으면 기본값. 틀린 칸은 그 칸만 기본값으로 읽는다.
export function loadTracker(storage: Pick<Storage, 'getItem'> | null): TrackerSettings {
  try {
    const raw = storage?.getItem(TRACKER_KEY);
    const v = raw == null ? null : parseObject(raw);
    if (!v) return EMPTY_TRACKER;
    const out: TrackerSettings = {
      token: typeof v.token === 'string' ? v.token : '',
      autoImport: v.autoImport === true,
    };
    if (typeof v.etag === 'string') out.etag = v.etag;
    if (typeof v.lastImportedAt === 'string') out.lastImportedAt = v.lastImportedAt;
    return out;
  } catch {
    return EMPTY_TRACKER;
  }
}

export function saveTracker(storage: Pick<Storage, 'setItem' | 'removeItem'> | null, t: TrackerSettings): void {
  try {
    // 토큰을 지우고 다른 값도 기본이면 키를 남기지 않는다.
    if (t.token === '' && !t.autoImport && !t.etag && !t.lastImportedAt) storage?.removeItem(TRACKER_KEY);
    else storage?.setItem(TRACKER_KEY, JSON.stringify(t));
  } catch {
    // 저장하지 못해도 이번 화면에서는 그대로 쓰인다.
  }
}
