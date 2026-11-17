import type { TaskGraph } from '../data/types.ts';
import { questState, reasonText, type LockReason, type Profile, type QuestState, type QuestStateKind } from './availability.ts';

// 퀘스트 목록의 상태 필터와 정렬. React와 window에 기대지 않는 순수 모듈이다.
export const STATE_ORDER: readonly QuestStateKind[] = ['active', 'available', 'locked', 'completed'];
export const STATE_LABEL: Record<QuestStateKind, string> = {
  active: '진행 중',
  available: '수락 가능',
  locked: '잠김',
  completed: '완료',
};
export const DEFAULT_FILTER: QuestStateKind[] = ['active', 'available'];
export const FILTER_KEY = 'tarkov-route.v1.questFilter';

export type ProgressInput = { completedTaskIds: string[]; acceptedTaskIds: string[]; failedTaskIds?: string[]; profile: Profile };
// lockedReasons: 지금 조건으로 못 받는 이유. 잠김은 status.reasons와 같고, 진행 중이면 받은 표시를 빼고 다시 본 이유다
// (잠긴 퀘스트를 받았다고 표시했거나 루트에 넣은 경우. 데이터가 틀렸을 수 있어 막지 않고 "잠김"만 남긴다).
export type Row<Q> = { quest: Q; status: QuestState; lockedReasons: LockReason[] };
export type Counts = Record<QuestStateKind, number>;
export type Rows<Q> = { rows: Row<Q>[]; counts: Counts };

// 진영을 입력했으면 반대 진영 퀘스트는 아예 숨긴다(Review Focus 4).
function hiddenByFaction(s: QuestState): boolean {
  return s.reasons.some((r) => r.kind === 'faction');
}

function evaluate(
  taskId: string,
  g: TaskGraph,
  p: ProgressInput,
  completed: Set<string>,
  accepted: Set<string>,
  failed: Set<string>,
): Row<string> {
  const status = questState(taskId, g, completed, accepted, p.profile, failed);
  let lockedReasons = status.state === 'locked' ? status.reasons : [];
  if (status.state === 'active') {
    const others = new Set(accepted);
    others.delete(taskId);
    lockedReasons = questState(taskId, g, completed, others, p.profile, failed).reasons;
  }
  return { quest: taskId, status, lockedReasons };
}

const zero = (): Counts => ({ active: 0, available: 0, locked: 0, completed: 0 });

// 맵 퀘스트 목록: 검색 → 상태 판정(진영 숨김) → 개수 → 필터 → 상태 순서(같은 상태 안은 데이터 순서).
// 개수는 필터를 켜기 전, 검색 결과 기준이다.
// pinned(루트에 고른 퀘스트)는 필터와 상관없이 보인다. 체크를 풀거나 미션을 다룰 행이 사라지면 안 되기 때문이다
// (예: 진행 상황 창에서 고른 퀘스트를 완료로 표시함).
export function questRows<Q extends { id: string; name: string }>(
  quests: Q[],
  search: string,
  filter: readonly QuestStateKind[],
  g: TaskGraph,
  p: ProgressInput,
  pinned: ReadonlySet<string> = new Set(),
): Rows<Q> {
  const q = search.trim().toLowerCase();
  const hits = q ? quests.filter((x) => x.name.toLowerCase().includes(q)) : quests;
  const completed = new Set(p.completedTaskIds);
  const accepted = new Set(p.acceptedTaskIds);
  const failed = new Set(p.failedTaskIds);
  const counts = zero();
  const rows: Row<Q>[] = [];
  for (const quest of hits) {
    const { status, lockedReasons } = evaluate(quest.id, g, p, completed, accepted, failed);
    if (hiddenByFaction(status)) continue;
    counts[status.state]++;
    if (filter.includes(status.state) || pinned.has(quest.id)) rows.push({ quest, status, lockedReasons });
  }
  const rank = (r: Row<Q>) => STATE_ORDER.indexOf(r.status.state);
  return { rows: rows.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j).map(([r]) => r), counts };
}

// 이 맵의 진행 중 퀘스트(데이터 순서, 목록의 진행 중과 같다). "이 맵 진행 중 전부 선택" 버튼이 쓴다.
export function activeTaskIds<Q extends { id: string; name: string }>(quests: Q[], g: TaskGraph, p: ProgressInput): string[] {
  return questRows(quests, '', ['active'], g, p).rows.map((r) => r.quest.id);
}

// 버튼에 보일 개수(진행 중 전체)와 실제로 더할 퀘스트(아직 고르지 않은 것). 더할 것이 없으면 버튼을 흐리게 한다.
export function selectActive(activeIds: string[], selected: ReadonlySet<string>): { count: number; toAdd: string[] } {
  return { count: activeIds.length, toAdd: activeIds.filter((id) => !selected.has(id)) };
}

// 퀘스트 id 목록 전체(모든 맵)의 상태별 개수. 진영으로 숨긴 퀘스트는 세지 않는다.
export function stateCounts(taskIds: string[], g: TaskGraph, p: ProgressInput): Counts {
  const completed = new Set(p.completedTaskIds);
  const accepted = new Set(p.acceptedTaskIds);
  const failed = new Set(p.failedTaskIds);
  const counts = zero();
  for (const id of taskIds) {
    const s = questState(id, g, completed, accepted, p.profile, failed);
    if (!hiddenByFaction(s)) counts[s.state]++;
  }
  return counts;
}

export function reasonChips(reasons: LockReason[], max = 3): { chips: string[]; more: number } {
  return { chips: reasons.slice(0, max).map(reasonText), more: Math.max(0, reasons.length - max) };
}

// 입력하지 않은 값은 판정에 쓰지 않으므로, 그 사실만 알려 준다.
export function profileHints(p: Profile): string[] {
  const out: string[] = [];
  if (p.level === undefined) out.push('레벨 미입력');
  if (p.faction === undefined) out.push('진영 미입력');
  if (!p.loyalty || Object.keys(p.loyalty).length === 0) out.push('우호도 미입력');
  return out;
}

// 고른 필터는 맵과 상관없이 한 키에 둔다. 없거나 깨졌거나 모르는 값이면 기본값이다.
export function loadFilter(storage: Pick<Storage, 'getItem'> | null): QuestStateKind[] {
  try {
    const raw = storage?.getItem(FILTER_KEY);
    if (raw == null) return DEFAULT_FILTER;
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v) || !v.every((x) => STATE_ORDER.includes(x as QuestStateKind))) return DEFAULT_FILTER;
    return v as QuestStateKind[];
  } catch {
    return DEFAULT_FILTER;
  }
}

export function saveFilter(storage: Pick<Storage, 'setItem'> | null, filter: readonly QuestStateKind[]): void {
  try {
    storage?.setItem(FILTER_KEY, JSON.stringify(filter));
  } catch {
    // 저장하지 못해도 이번 화면에서는 고른 필터가 그대로 쓰인다.
  }
}
