import type { ItemRef, MapData, MatrixMeta, Objective, Quest } from '../data/types.ts';
import { astarPath } from './astar.ts';
import { cellToSvg } from './coords.ts';
import type { CostGrid } from './grid.ts';
import { isLayered, singleLayer, toGlobalCell, type FloorKey, type LayerCell, type LayeredGrid } from './layered.ts';
import { solveGroupedOrder } from './order.ts';

// approx: 지점을 10 m 넘게 옮겼다("근사 위치").
export type RouteStop = { objectiveId: string; taskId: string; poiId: number; approx: boolean };

// legs: 스폰 → 정류장들 → 탈출구를 이은 경로선(칸 중심의 SVG 좌표와 층). 연속한 두 leg는 끝점과 첫 점이 같다.
// 계단을 건너는 곳에서는 층만 다른 두 점이 이어진다.
// totalMeters: 경로선 점들을 이은 실제 길이의 합(계단 건너기는 빼고). onTheWay/offRaid/unreachable은 목표 id.
export type RoutePoint = { sx: number; sy: number; floor: FloorKey };
export type QuestRoute = {
  spawnPoiId: number;
  stops: RouteStop[];
  exitPoiId: number | null;
  exitRestricted: boolean;
  exitRestrictionMissing: boolean;
  legs: Array<Array<RoutePoint>>;
  totalMeters: number;
  onTheWay: string[];
  offRaid: string[];
  unreachable: string[];
};

// 준비물 행의 taskIds: 그 행의 개수에 들어간 퀘스트(완료 목표 제외 규칙을 따른다). 고른 순서, 중복 없음.
// 대안 묶음: items 중 아무 하나를 count개. items가 하나면 대안이 없다.
export type KitGroup = { items: Array<Pick<ItemRef, 'id' | 'name'>>; count: number; taskIds: string[] };
// 열쇠 묶음: names 중 아무 하나.
export type KitKey = { names: string[]; taskIds: string[] };
export type KitItem = ItemRef & { taskIds: string[] };

export type Kit = {
  keys: KitKey[];
  markers: KitItem[];
  plants: KitGroup[];
  firItems: KitGroup[];
  shootRules: Array<{ taskId: string; text: string }>;
  carry: KitItem[]; // 지니고 들어갈 아이템(목표 carryItems). 아이템별 한 행
};

const APPROX_SNAP_M = 10;

function selectedQuests(data: MapData, taskIds: string[]): Quest[] {
  const ids = new Set(taskIds);
  return data.quests.filter((q) => ids.has(q.id));
}

// 행렬 인덱스는 Poi id다(빌드 스크립트가 pois 배열 순서대로 id를 매긴다).
export function planQuestRoute(
  data: MapData,
  meta: MatrixMeta,
  dist: Float32Array,
  grid: CostGrid | LayeredGrid,
  spawnPoiId: number,
  taskIds: string[],
  doneObjectiveIds: string[],
): QuestRoute {
  const done = new Set(doneObjectiveIds);
  const objectives = selectedQuests(data, taskIds)
    .flatMap((q) => q.objectives)
    .filter((o) => !done.has(o.id));
  const routeObjectives = objectives.filter((o) => o.kind === 'route');
  const onTheWay = objectives.filter((o) => o.kind === 'onTheWay').map((o) => o.id);
  const offRaid = objectives.filter((o) => o.kind === 'offRaid').map((o) => o.id);

  // 탈출구 후보. 완료하지 않은 탈출 목표가 탈출구를 지정하면 그 탈출구만(조건부여도 퀘스트가 요구하므로 허용).
  const exitPois = data.pois.filter((p) => p.kind === 'exit');
  const exitKeys = new Set(objectives.flatMap((o) => (o.type === 'extract' && o.exitKey ? [o.exitKey] : [])));
  const named = exitPois.filter((p) => p.exitKey !== undefined && exitKeys.has(p.exitKey));
  const exitRestricted = named.length > 0;
  const exitRestrictionMissing = exitKeys.size > 0 && !exitRestricted;
  const exits = (exitRestricted ? named : exitPois.filter((p) => !p.conditional)).map((p) => p.id);

  const base = { spawnPoiId, exitRestricted, exitRestrictionMissing, onTheWay, offRaid };
  if (!meta.snapped[spawnPoiId]) {
    return { ...base, stops: [], exitPoiId: null, legs: [], totalMeters: 0, unreachable: routeObjectives.map((o) => o.id) };
  }

  // 보정한 후보만 남긴다. 하나도 안 남는 목표는 풀이기에 넘기지 않고 바로 도달 불가로 둔다.
  // 걸어서 못 가는 곳(noWalk)의 목표도 후보 없이 도달 불가로 둔다.
  const unreachableIds = new Set<string>();
  const grouped: Objective[] = []; // 풀이기 그룹 인덱스 → 목표
  const groups: number[][] = [];
  for (const o of routeObjectives) {
    const cands = o.noWalk ? [] : o.candidates.filter((id) => meta.snapped[id]);
    if (cands.length === 0) {
      unreachableIds.add(o.id);
      continue;
    }
    grouped.push(o);
    groups.push(cands);
  }

  const n = meta.n;
  const result = solveGroupedOrder({ dist: (i, j) => dist[i * n + j], start: spawnPoiId, groups, exits });
  for (const g of result.unreachableGroups) unreachableIds.add(grouped[g].id);

  const stops: RouteStop[] = result.visits.map(({ group, node }) => ({
    objectiveId: grouped[group].id,
    taskId: grouped[group].taskId,
    poiId: node,
    approx: (meta.snapMeters[node] ?? 0) > APPROX_SNAP_M,
  }));

  const points = [spawnPoiId, ...stops.map((s) => s.poiId)];
  if (result.exit !== null) points.push(result.exit);
  const lg = isLayered(grid) ? grid : singleLayer(grid);
  const { cellSize } = lg.layers[0].grid;
  const cellOf = (i: number): LayerCell => {
    const c = meta.snapped[i]!;
    return { layer: c.layer ?? 0, col: c.col, row: c.row };
  };
  const legs: QuestRoute['legs'] = [];
  let totalMeters = 0;
  for (let k = 1; k < points.length; k++) {
    const path = astarPath(lg, cellOf(points[k - 1]), cellOf(points[k]));
    // 행렬이 도달 가능하다고 한 쌍이므로, 없으면 행렬과 격자가 서로 다른 빌드다.
    if (!path) throw new Error(`경로 없음: 지점 ${points[k - 1]} → ${points[k]} (거리 행렬과 비용 격자가 맞지 않음)`);
    const leg = path.cells.map((c) => {
      const g = toGlobalCell(lg, c);
      return { ...cellToSvg(g.col, g.row, cellSize), floor: lg.layers[c.layer].key };
    });
    for (let i = 1; i < leg.length; i++) {
      if (leg[i].floor === leg[i - 1].floor) totalMeters += Math.hypot(leg[i].sx - leg[i - 1].sx, leg[i].sy - leg[i - 1].sy);
    }
    legs.push(leg);
  }

  return {
    ...base,
    stops,
    exitPoiId: result.exit,
    legs,
    totalMeters,
    unreachable: routeObjectives.filter((o) => unreachableIds.has(o.id)).map((o) => o.id),
  };
}

const addTask = (taskIds: string[], taskId: string) => {
  if (!taskIds.includes(taskId)) taskIds.push(taskId);
};

// 같은 id의 아이템 개수를 더한다. 처음 나온 순서를 지킨다.
function addItem(into: Map<string, KitItem>, item: ItemRef, taskId: string): void {
  const prev = into.get(item.id);
  const taskIds = prev?.taskIds ?? [];
  addTask(taskIds, taskId);
  into.set(item.id, { id: item.id, name: item.name, count: (prev?.count ?? 0) + item.count, taskIds });
}

// 소지품은 쓰고 없어지지 않으므로 더하지 않고 가장 큰 수만 남긴다.
function addCarry(into: Map<string, KitItem>, item: ItemRef, taskId: string): void {
  const prev = into.get(item.id);
  const taskIds = prev?.taskIds ?? [];
  addTask(taskIds, taskId);
  into.set(item.id, { id: item.id, name: item.name, count: Math.max(prev?.count ?? 0, item.count), taskIds });
}

// 같은 아이템 묶음(순서 무관)이면 같은 키.
const groupKey = (items: ItemRef[]) => JSON.stringify(items.map((i) => i.id).sort());

type Group = Omit<KitGroup, 'taskIds'>;

// 같은 묶음의 개수를 더한다. 처음 나온 순서를 지킨다.
function addGroup(into: Map<string, KitGroup>, key: string, group: Group, taskId: string): void {
  const prev = into.get(key);
  const taskIds = prev?.taskIds ?? [];
  addTask(taskIds, taskId);
  into.set(key, { items: prev?.items ?? group.items, count: (prev?.count ?? 0) + group.count, taskIds });
}

// 묶음 안의 대안은 모두 같은 개수를 요구한다(빌드 스크립트가 목표의 count를 그대로 넣는다).
const toGroup = (items: ItemRef[]): Group => ({ items: items.map(({ id, name }) => ({ id, name })), count: items[0].count });

const unique = (xs: string[]) => [...new Set(xs)];

// 예: "스캐브 10명 · 무기: AKM, AK-74 · 착용: 6B43". 착용은 바깥이 "또는", 안쪽이 함께 입는 묶음.
function shootText(shoot: NonNullable<Objective['shoot']>): string {
  const parts = [[unique(shoot.targets).join(', '), `${shoot.count}명`].filter(Boolean).join(' ')];
  if (shoot.weapons.length > 0) parts.push(`무기: ${unique(shoot.weapons).join(', ')}`);
  if (shoot.wearing.length > 0) parts.push(`착용: ${shoot.wearing.map((g) => g.join(' + ')).join(' 또는 ')}`);
  return parts.join(' · ');
}

// 선택한 퀘스트에서 아직 안 한 목표의 준비물. doneObjectiveIds는 루트를 계산한 기준과 같은 완료 목표다.
export function buildKit(data: MapData, taskIds: string[], doneObjectiveIds: string[]): Kit {
  const done = new Set(doneObjectiveIds);
  const keys = new Map<string, KitKey>(); // 내용(정렬) → 처음 나온 묶음
  const markers = new Map<string, KitItem>();
  const plants = new Map<string, KitGroup>(); // 묶음 키 → 묶음
  const firItems = new Map<string, KitGroup>();
  const shootRules: Kit['shootRules'] = [];
  const carry = new Map<string, KitItem>();

  for (const q of selectedQuests(data, taskIds)) {
    // 한 퀘스트의 "찾기"와 "건네기"는 같은 아이템 묶음을 가리키므로, 퀘스트 안에서는 묶음별 가장 큰 수만 센다.
    const questFir = new Map<string, Group>();
    // 찾기를 끝낸 묶음은 이미 얻었으므로 같은 퀘스트의 건네기(레이드 밖)로도 다시 세지 않는다.
    const foundFir = new Set<string>();
    for (const o of q.objectives) {
      if (done.has(o.id)) {
        const fir = (o.findItems ?? []).filter((item) => item.fir);
        if (fir.length > 0) foundFir.add(groupKey(fir));
        continue;
      }
      for (const group of o.keys) {
        const key = JSON.stringify([...group].sort());
        const row = keys.get(key) ?? { names: group, taskIds: [] };
        addTask(row.taskIds, q.id);
        keys.set(key, row);
      }
      if (o.markerItem) addItem(markers, o.markerItem, q.id);
      for (const item of o.carryItems ?? []) addCarry(carry, item, q.id);
      if (o.plantItems?.length) addGroup(plants, groupKey(o.plantItems), toGroup(o.plantItems), q.id);
      const fir = (o.findItems ?? []).filter((item) => item.fir);
      if (fir.length > 0) {
        const key = groupKey(fir);
        const prev = questFir.get(key);
        if (!prev || fir[0].count > prev.count) questFir.set(key, toGroup(fir));
      }
      if (o.shoot) shootRules.push({ taskId: q.id, text: shootText(o.shoot) });
    }
    for (const [key, group] of questFir) if (!foundFir.has(key)) addGroup(firItems, key, group, q.id);
  }

  // 퀘스트는 데이터 순서로 돌았으므로, 행의 퀘스트를 고른 순서로 다시 놓는다.
  const rank = (taskId: string) => taskIds.indexOf(taskId);
  for (const row of [...keys.values(), ...markers.values(), ...plants.values(), ...firItems.values(), ...carry.values()]) {
    row.taskIds.sort((a, b) => rank(a) - rank(b));
  }
  return {
    keys: [...keys.values()],
    markers: [...markers.values()],
    plants: [...plants.values()],
    firItems: [...firItems.values()],
    shootRules,
    carry: [...carry.values()],
  };
}
