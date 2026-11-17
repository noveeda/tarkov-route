import type { Compare, MapData, Objective, ObjectiveKind, Poi, Quest, Transit } from '../data/types.ts';
import type { Kit, KitGroup, QuestRoute, RouteStop } from '../engine/questRoute.ts';
import type { FloorsMeta } from '../engine/layered.ts';
import type { PlanRequest } from '../engine/questWorkerCore.ts';
import type { Checkpoint } from './checkpoints.ts';
import { stairInfos, type EntranceInfo, type StairInfo } from './floorView.ts';
import type { AppState } from './state.ts';

// 화면에 보여 줄 값을 계산하는 순수 함수들. 컴포넌트는 이 결과를 그리기만 한다.

export type DataIndex = {
  quests: Map<string, Quest>;
  objectives: Map<string, Objective>;
  pois: Map<number, Poi>;
  stairs: StairInfo[]; // 층 격자가 있는 맵(floors.json)의 계단. 없으면 빈 배열
  entrances: EntranceInfo[]; // 리조트 1층 출입구(floors.json). 없으면 빈 배열
  wallStatus: FloorsMeta['walls'] | null; // 층별 벽 확인 상태. 층 격자가 없으면 null
  roughFloors: boolean; // 건물 층을 지상으로 계산하는 맵(층 격자 없음, 커스텀). 정류장에 "건물 층은 대략"을 붙인다
};

export function buildIndex(data: MapData, floors: FloorsMeta | null = null, roughFloors = false): DataIndex {
  return {
    roughFloors,
    stairs: floors ? stairInfos(floors) : [],
    entrances: floors?.entrances ?? [],
    wallStatus: floors?.walls ?? null,
    quests: new Map(data.quests.map((q) => [q.id, q])),
    objectives: new Map(data.quests.flatMap((q) => q.objectives.map((o) => [o.id, o] as const))),
    pois: new Map(data.pois.map((p) => [p.id, p])),
  };
}

// 퀘스트 목록 행의 조건 줄: "<트레이더> LL<n> · Lv<레벨> · 미션 <k>개 · 평판 ≥ <값>". 조건이 없으면 그 부분을 뺀다.
// 미션 수는 이 맵에서 할 목표(레이드 밖 포함) 수로, 펼쳤을 때 보이는 목록과 같다.
const COMPARE_SIGN: Record<Compare, string> = { '>=': '≥', '>': '>', '<=': '≤', '<': '<' };

export function questMetaText(q: Quest): string {
  const trader = q.loyaltyLevel === undefined ? q.trader : `${q.trader} LL${q.loyaltyLevel}`;
  const parts = [trader, `Lv${q.minPlayerLevel}`, `미션 ${q.objectives.length}개`];
  if (q.reputation) parts.push(`평판 ${COMPARE_SIGN[q.reputation.compare]} ${q.reputation.value}`);
  return parts.join(' · ');
}

export const stopNumber = (i: number) => String(i + 1).padStart(2, '0');

// rough: 건물 층을 지상으로 계산하는 맵. 지상이 아닌 층에 "건물 층은 대략"을 붙인다.
export function floorText(floor: string, approx: boolean, rough = false): string {
  const parts = [floor];
  if (rough && floor !== '지상') parts.push('건물 층은 대략');
  if (approx) parts.push('근사 위치');
  return parts.join(' · ');
}

// 미션 카드의 소지품 줄: "Digital secure DSP radio transmitter 소지 필요". 소지품이 없으면 null.
export function carryText(o: Pick<Objective, 'carryItems'> | undefined): string | null {
  const items = o?.carryItems ?? [];
  if (items.length === 0) return null;
  return `${items.map((i) => countText(i.name, i.count)).join(', ')} 소지 필요`;
}

// 탈출구 줄의 덧붙임: 조건부면 "탈출 조건: …", 조건 없는 탈출구에 안내 문구가 있으면 "탈출 안내: …". 없으면 null.
export function exitNoteText(exit: Pick<Poi, 'conditional' | 'conditionReason' | 'note'> | undefined): string | null {
  if (exit?.conditional && exit.conditionReason) return `탈출 조건: ${exit.conditionReason}`;
  if (exit?.note) return `탈출 안내: ${exit.note}`;
  return null;
}

// 정류장 행·다음 미션 띠의 위치 글자. 영역 미션은 경계 진입점이므로 층 대신 "영역 진입".
export function stopPlaceText(o: Pick<Objective, 'area'> | undefined, poi: Pick<Poi, 'floor'>, approx: boolean, rough = false): string {
  return o?.area ? '영역 진입' : floorText(poi.floor, approx, rough);
}

// 지도에 그릴 영역 미션 경계. 루트 전에는 선택한 퀘스트의 아직 안 한 영역 미션, 루트 뒤에는 루트 정류장에 든 영역 미션.
export function areasToShow(
  data: Pick<MapData, 'quests'>,
  route: QuestRoute | null,
  selectedTaskIds: string[],
  doneObjectiveIds: string[],
): Array<{ objectiveId: string; outline: Array<{ sx: number; sy: number }> }> {
  const all = data.quests.flatMap((q) => q.objectives);
  const pick = route
    ? route.stops.flatMap((s) => all.filter((o) => o.id === s.objectiveId))
    : all.filter((o) => selectedTaskIds.includes(o.taskId) && o.kind === 'route' && !doneObjectiveIds.includes(o.id));
  return pick.flatMap((o) => (o.area ? [{ objectiveId: o.id, outline: o.area.outline }] : []));
}

// 복원 직후처럼 스폰은 있는데 루트도 대기 요청도 없으면 스폰 때 기준으로 다시 계산해야 한다(Review Focus 4).
export function needsReplan(s: AppState): boolean {
  return (
    s.spawnPoiId !== null &&
    s.plannedTaskIds !== null &&
    s.plannedDoneIds !== null &&
    s.route === null &&
    s.pendingRequestId === null
  );
}

// 루트는 스폰을 고른 순간의 기준(선택한 퀘스트, 그때까지 완료한 목표)만으로 정한다.
// 그때 이미 끝낸 목표는 루트에서 빠지고, 레이드 중에 완료한 정류장은 줄을 그은 채 제자리에 남는다.
// 기준을 저장해 두므로 새로고침 뒤에도 같은 루트가 그려진다(Review Focus 4).
export function planRequest(
  requestId: number,
  spawnPoiId: number,
  plannedTaskIds: string[],
  plannedDoneIds: string[],
): PlanRequest {
  return { type: 'plan', requestId, spawnPoiId, taskIds: plannedTaskIds, doneObjectiveIds: plannedDoneIds };
}

// legs[k]는 points[k] → points[k + 1]이고 points = [스폰, ...정류장, 탈출구]다.
// 지금 구간 = 다음 정류장으로 가는 구간. 정류장을 모두 마쳤으면 탈출구로 가는 구간.
export function currentLegIndex(route: QuestRoute, nextIdx: number | null): number | null {
  const k = nextIdx ?? route.stops.length;
  return k < route.legs.length ? k : null;
}

export type LegState = 'passed' | 'current' | 'remaining';

export function legStates(route: QuestRoute, nextIdx: number | null): LegState[] {
  const cur = currentLegIndex(route, nextIdx) ?? route.legs.length;
  return route.legs.map((_, k) => (k < cur ? 'passed' : k === cur ? 'current' : 'remaining'));
}

// SVG 1단위 = 1m.
export function polylineMeters(points: Array<{ sx: number; sy: number }>): number {
  let m = 0;
  for (let i = 1; i < points.length; i++) m += Math.hypot(points[i].sx - points[i - 1].sx, points[i].sy - points[i - 1].sy);
  return m;
}

export function nextLegMeters(route: QuestRoute, nextIdx: number | null): number | null {
  const k = currentLegIndex(route, nextIdx);
  return k === null ? null : polylineMeters(route.legs[k]);
}

// 지도 위 체크포인트 마커. 같은 자리(1m 단위로 반올림)의 체크포인트는 마커 하나로 합치고 번호를 이어 쓴다("3·4").
// 서로 다른 Poi가 같은 좌표에 있는 경우가 있어서(같은 보트에 두 아이템 숨기기 등) id가 아니라 좌표로 묶는다.
// checkpoints: 같은 자리 정류장을 묶은 체크포인트(없으면 정류장 하나가 체크포인트 하나). indices와 label은 체크포인트 번호 기준이다.
export type StopMarker = { poiId: number; indices: number[]; label: string; state: 'done' | 'next' | 'todo' | 'skipped' };

export function stopMarkers(
  stops: RouteStop[],
  nextIdx: number | null,
  doneObjectiveIds: string[],
  pois: Map<number, Pick<Poi, 'sx' | 'sy'>>,
  skippedObjectiveIds: string[] = [],
  checkpoints: Checkpoint[] = stops.map((_, i) => ({ stops: [i] })),
): StopMarker[] {
  const done = new Set(doneObjectiveIds);
  const skipped = new Set(skippedObjectiveIds);
  const groups = new Map<string, number[]>();
  checkpoints.forEach((cp, c) => {
    const poiId = stops[cp.stops[0]].poiId;
    const p = pois.get(poiId);
    const key = p ? `${Math.round(p.sx)},${Math.round(p.sy)}` : `#${poiId}`;
    const list = groups.get(key);
    if (list) list.push(c);
    else groups.set(key, [c]);
  });
  const objectives = (c: number) => checkpoints[c].stops.map((i) => stops[i].objectiveId);
  return [...groups.values()].map((indices) => ({
    poiId: stops[checkpoints[indices[0]].stops[0]].poiId,
    indices,
    label: indices.map((c) => String(c + 1)).join('·'),
    state:
      nextIdx !== null && indices.some((c) => checkpoints[c].stops.includes(nextIdx))
        ? 'next'
        : indices.every((c) => objectives(c).every((id) => done.has(id)))
          ? 'done'
          : indices.every((c) => objectives(c).every((id) => done.has(id) || skipped.has(id)))
            ? 'skipped'
            : 'todo',
  }));
}

// 스폰 전 지도에 보여 줄 후보 지점: 선택한 퀘스트의 아직 안 한 route 목표 후보(중복 제거) → 그 지점의 미션 id.
// 이미 완료한 목표는 루트에서 빠지므로 후보도 그리지 않는다. 여러 미션이 같은 지점이면 먼저 나온 미션(미션 카드에 쓴다).
export function candidateObjectives(data: MapData, selectedTaskIds: string[], doneObjectiveIds: string[]): Map<number, string> {
  const ids = new Set(selectedTaskIds);
  const done = new Set(doneObjectiveIds);
  const out = new Map<number, string>();
  for (const q of data.quests) {
    if (!ids.has(q.id)) continue;
    for (const o of q.objectives) {
      if (o.kind !== 'route' || done.has(o.id)) continue;
      for (const c of o.candidates) if (!out.has(c)) out.set(c, o.id);
    }
  }
  return out;
}

// 루트가 고르지 않은 후보 지점(설계 6.3: 흐리게 표시). 다른 정류장이 고른 지점은 빼고, 지점마다 한 번만.
export function otherCandidates(
  route: QuestRoute,
  objectives: Map<string, Objective>,
): Array<{ poiId: number; objectiveId: string }> {
  const seen = new Set(route.stops.map((s) => s.poiId));
  const out: Array<{ poiId: number; objectiveId: string }> = [];
  for (const stop of route.stops) {
    for (const poiId of objectives.get(stop.objectiveId)?.candidates ?? []) {
      if (seen.has(poiId)) continue;
      seen.add(poiId);
      out.push({ poiId, objectiveId: stop.objectiveId });
    }
  }
  return out;
}

// 퀘스트 목표를 루트 / 가는 길에 / 레이드 밖으로 나눈다. 빈 묶음은 뺀다.
const OBJECTIVE_GROUPS: Array<{ kind: ObjectiveKind; title: string }> = [
  { kind: 'route', title: '루트' },
  { kind: 'onTheWay', title: '가는 길에' },
  { kind: 'offRaid', title: '레이드 밖' },
];

export function objectiveGroups(quest: Quest): Array<{ kind: ObjectiveKind; title: string; objectives: Objective[] }> {
  return OBJECTIVE_GROUPS.map((g) => ({ ...g, objectives: quest.objectives.filter((o) => o.kind === g.kind) })).filter(
    (g) => g.objectives.length > 0,
  );
}

// 레이드 안에서 할 목표(루트·가는 길에) 중 완료한 수. 퀘스트 화면의 "레이드 안 완료 N/M".
// 퀘스트 행의 "미션 N개"는 레이드 밖까지 세므로 범위를 글자로 밝힌다.
export function objectiveProgress(quest: Quest, doneObjectiveIds: string[]): { done: number; total: number } {
  const done = new Set(doneObjectiveIds);
  const inRaid = quest.objectives.filter((o) => o.kind !== 'offRaid');
  return { done: inRaid.filter((o) => done.has(o.id)).length, total: inRaid.length };
}

// 지도에 그릴 탈출구. 루트가 있으면 고른 탈출구 하나만, "모든 탈출구"를 켜면 전부(설계 7).
export function exitPoisToShow(pois: Poi[], route: QuestRoute | null, showAll: boolean): Poi[] {
  const exits = pois.filter((p) => p.kind === 'exit');
  return route && !showAll ? exits.filter((p) => p.id === route.exitPoiId) : exits;
}

// 루트 끝에 고른 탈출구가 없고 맵의 탈출구가 모두 조건부일 때(리저브), 특정 탈출구 대신 보여 줄 탈출구별 조건 목록.
// 조건 없는 탈출구가 하나라도 있는 맵, 탈출구를 고른 루트, 탈출구가 없는 맵은 빈 배열(지금 표시 그대로).
export function conditionalOnlyExits(pois: Iterable<Poi>, exitPoiId: number | null): Array<{ label: string; condition: string }> {
  if (exitPoiId !== null) return [];
  const exits = [...pois].filter((p) => p.kind === 'exit');
  if (exits.length === 0 || exits.some((p) => !p.conditional)) return [];
  return exits.map((p) => ({ label: p.label, condition: p.conditionReason ?? '조건 확인 필요' }));
}

// 탈출구 마커(비상구 표지)의 모양. 고른 탈출구는 조건부여도 채워서 크게, 위에 그린다. 조건부는 회색, 나머지는 초록 테두리.
export type MarkerStyle = { cls: string; size: number; z: number };

export function exitMarkerStyle(p: Pick<Poi, 'id' | 'conditional'>, chosenExitId: number | null): MarkerStyle {
  if (p.id === chosenExitId) return { cls: 'pin-exit is-chosen', size: 24, z: markerZ('chosenExit', true) };
  return { cls: p.conditional ? 'pin-exit is-conditional' : 'pin-exit', size: 20, z: 0 };
}

// 스폰 툴팁에서 이름 밑에 작게 붙이는 층 표기. 지하 스폰만 표시한다(사용자 결정 2026-11-14).
// on: 맵 설정 undergroundSpawnNote(스폰 층 판정을 사용자가 확인한 맵만 켠다).
export function spawnFloorNote(p: Pick<Poi, 'floor'>, on: boolean): string | null {
  return on && p.floor === '지하' ? '지하' : null;
}

// 맵 이동 마커의 이름 글자와 툴팁. 툴팁 첫 줄은 "<맵>으로 이동", 둘째 줄은 조건.
export function transitLabel(t: Pick<Transit, 'target'>): string {
  return `${t.target} »`;
}

export function transitTipLines(t: Pick<Transit, 'target' | 'condition'>): string[] {
  const title = `${t.target}${withRo(t.target)} 이동`;
  return t.condition ? [title, t.condition] : [title];
}

// 받침이 없거나 ㄹ 받침이면 "로"(등대로, 터미널로), 다른 받침이면 "으로"(미궁으로). 한글 음절이 아니면 "로".
function withRo(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code < 11172 ? code % 28 : 0;
  return final === 0 || final === 8 ? '로' : '으로';
}

// 한 퀘스트를 "완료로 기록"할 수 있는지. 선택("optional") 목표는 따지지 않는다.
// 이 맵에서 할 일(route·onTheWay)을 다 했어도 다른 맵 목표가 있으면 기록 버튼 대신 남은 수를 보여 준다.
export type QuestCompletion = { kind: 'ready' } | { kind: 'otherMap'; remaining: number } | { kind: 'pending' };

export function questCompletion(quest: Quest, doneObjectiveIds: string[]): QuestCompletion {
  const done = new Set(doneObjectiveIds);
  const inRaid = quest.objectives.filter((o) => o.kind !== 'offRaid' && !o.optional);
  if (!inRaid.every((o) => done.has(o.id))) return { kind: 'pending' };
  return quest.otherMapObjectives > 0 ? { kind: 'otherMap', remaining: quest.otherMapObjectives } : { kind: 'ready' };
}

// 준비물 체크리스트 행. id는 화면 안 체크 상태의 키다. quests는 행 아래에 적는 퀘스트 이름 줄.
// detail은 마우스를 올리면 보이는 설명: 대안 아이템 전체 이름, 퀘스트가 넷 이상이면 퀘스트 전체 목록(줄바꿈으로 구분).
export type KitRow = { id: string; text: string; quests: string; detail?: string };
export type KitSection = { title: string; rows: KitRow[] };
type ItemRow = Omit<KitRow, 'quests'>;

const countText = (name: string, count: number) => (count > 1 ? `${name} ×${count}` : name);

// 대안이 여럿이면 첫 이름만 적고 나머지는 종류 수로 줄인다("BEAR 군번줄 외 22종 중 하나 ×20").
function groupRow(prefix: string, g: KitGroup): ItemRow {
  const [first, ...rest] = g.items;
  const row: ItemRow = { id: `${prefix}:${g.items.map((i) => i.id).join('|')}`, text: countText(first.name, g.count) };
  if (rest.length === 0) return row;
  return {
    ...row,
    text: countText(`${first.name} 외 ${rest.length}종 중 하나`, g.count),
    detail: g.items.map((i) => i.name).join('\n'),
  };
}

const KIT_QUESTS_SHOWN = 3;

// 준비물 행 아래 퀘스트 줄. 넷 이상이면 셋만 적고 나머지는 수로 줄이며, full에 전체 목록을 담는다.
export function kitQuestLine(names: string[]): { text: string; full?: string } {
  if (names.length <= KIT_QUESTS_SHOWN) return { text: names.join(' · ') };
  return {
    text: `${names.slice(0, KIT_QUESTS_SHOWN).join(' · ')} 외 ${names.length - KIT_QUESTS_SHOWN}개`,
    full: [`퀘스트 ${names.length}개`, ...names].join('\n'),
  };
}

export function kitSections(kit: Kit, questName: (taskId: string) => string): KitSection[] {
  const withQuests = (row: ItemRow, taskIds: string[]): KitRow => {
    const line = kitQuestLine(taskIds.map(questName));
    const detail = [row.detail, line.full].filter(Boolean).join('\n\n');
    return { id: row.id, text: row.text, quests: line.text, ...(detail && { detail }) };
  };
  const sections: KitSection[] = [
    // 소지품이 없으면 갈 수 없는 곳이 있으므로 맨 위에 둔다.
    {
      title: '소지품',
      rows: kit.carry.map((c) => withQuests({ id: `carry:${c.id}`, text: countText(c.name, c.count) }, c.taskIds)),
    },
    {
      title: '열쇠',
      rows: kit.keys.map((k) => withQuests({ id: `key:${k.names.join('|')}`, text: k.names.join(' 또는 ') }, k.taskIds)),
    },
    {
      title: '마커',
      rows: kit.markers.map((m) => withQuests({ id: `marker:${m.id}`, text: countText(m.name, m.count) }, m.taskIds)),
    },
    { title: '설치 아이템', rows: kit.plants.map((g) => withQuests(groupRow('plant', g), g.taskIds)) },
    { title: 'FIR 획득', rows: kit.firItems.map((g) => withQuests(groupRow('fir', g), g.taskIds)) },
    {
      title: '사격 조건',
      rows: kit.shootRules.map((r, i) => withQuests({ id: `shoot:${r.taskId}:${i}`, text: r.text }, [r.taskId])),
    },
  ];
  return sections.filter((s) => s.rows.length > 0);
}

// 랜드마크 합치기: 줌이 MERGE_BELOW_ZOOM 미만이면 랜드마크 반경 안의 미션 마커가 MERGE_MIN곳 이상일 때 마커 하나로 합친다.
// stopIndices: 그 지점의 정류장 번호(0부터). 합친 마커 글자는 루트 전 "리조트 ×33", 루트 뒤 "리조트 4–9"(정류장 번호 범위).
export const MERGE_MIN = 3;
export const MERGE_BELOW_ZOOM = 0;
export type MissionMark = { poiId: number; objectiveId: string; sx: number; sy: number; stopIndices?: number[] };
export type LandmarkCircle = { name: string; sx: number; sy: number; radius: number };
export type MergedMark = LandmarkCircle & { label: string; marks: MissionMark[] };

export function mergeLandmarks(
  marks: MissionMark[],
  landmarks: LandmarkCircle[],
  zoom: number,
): { merged: MergedMark[]; singles: MissionMark[] } {
  if (zoom >= MERGE_BELOW_ZOOM) return { merged: [], singles: marks };
  const inside = landmarks.map(() => [] as MissionMark[]);
  const rest: MissionMark[] = [];
  for (const m of marks) {
    const k = landmarks.findIndex((l) => Math.hypot(m.sx - l.sx, m.sy - l.sy) <= l.radius);
    if (k === -1) rest.push(m);
    else inside[k].push(m);
  }
  const merged: MergedMark[] = [];
  const singles = [...rest];
  landmarks.forEach((l, k) => {
    const ms = inside[k];
    if (ms.length < MERGE_MIN) {
      singles.push(...ms);
      return;
    }
    const stops = ms.flatMap((m) => m.stopIndices ?? []).map((i) => i + 1);
    const lo = Math.min(...stops);
    const hi = Math.max(...stops);
    const label = stops.length === 0 ? `${l.name} ×${ms.length}` : lo === hi ? `${l.name} ${lo}` : `${l.name} ${lo}–${hi}`;
    merged.push({ ...l, label, marks: ms });
  });
  singles.sort((a, b) => marks.indexOf(a) - marks.indexOf(b));
  return { merged, singles };
}

// 상황별 마커 순서(zIndexOffset). Leaflet은 픽셀 y에 이 값을 더하므로 단계마다 10000씩 띄운다.
// 루트 전: 스폰 > 미션 > 랜드마크 합친 마커 > 탈출구·맵 이동. 루트 후: 다음 정류장 > 고른 탈출구 > 나머지 정류장 > 다른 후보 > 기타.
export type MarkerKind =
  | 'spawn'
  | 'mission'
  | 'landmark'
  | 'exit'
  | 'transit'
  | 'nextStop'
  | 'chosenExit'
  | 'stop'
  | 'otherCandidate';

const Z_BEFORE: Partial<Record<MarkerKind, number>> = { spawn: 40000, mission: 30000, landmark: 20000 };
const Z_AFTER: Partial<Record<MarkerKind, number>> = { nextStop: 50000, chosenExit: 40000, stop: 30000, landmark: 30000, otherCandidate: 20000 };

export function markerZ(kind: MarkerKind, hasRoute: boolean): number {
  return (hasRoute ? Z_AFTER : Z_BEFORE)[kind] ?? 0;
}

// 지도(합친 마커 포함)에 그려지는 미션. 루트 전에는 선택한 퀘스트의 아직 안 한 루트 미션, 루트 뒤에는 정류장 미션.
export function visibleMissionIds(
  data: Pick<MapData, 'quests'>,
  route: QuestRoute | null,
  selectedTaskIds: string[],
  doneObjectiveIds: string[],
): Set<string> {
  if (route) return new Set(route.stops.map((s) => s.objectiveId));
  const done = new Set(doneObjectiveIds);
  return new Set(
    data.quests
      .filter((q) => selectedTaskIds.includes(q.id))
      .flatMap((q) => q.objectives)
      .filter((o) => o.kind === 'route' && !done.has(o.id) && o.candidates.length > 0)
      .map((o) => o.id),
  );
}

// 미션 카드는 그 미션이 지도에서 완전히 빠졌을 때만 닫는다. 마커 모양이 바뀌는 것(후보 → 정류장)으로는 닫지 않는다.
export function keepCard(card: { objectiveId: string }, visible: Set<string>): boolean {
  return visible.has(card.objectiveId);
}
