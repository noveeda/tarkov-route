import type { TaskGraph, TaskStatus } from '../data/types.ts';

// 퀘스트 상태 판정. React와 저장소에 기대지 않는 순수 모듈이다.
// 진행 상황(레벨, 진영, 우호도)은 사용자가 입력한 값만 쓴다. 입력하지 않은 값으로는 막지 않는다.
export type Faction = 'USEC' | 'BEAR';
export type Profile = { level?: number; faction?: Faction; loyalty?: Record<string /* traderId */, number> };
export type LockReason =
  | { kind: 'quest'; taskId: string; name: string; need: TaskStatus }
  | { kind: 'level'; need: number }
  | { kind: 'loyalty'; trader: string; need: number }
  | { kind: 'faction'; need: Faction }
  // 이 퀘스트 자체가 실패함(TarkovTracker에서 가져온 실패 기록). 다시 받을 수 없다.
  | { kind: 'failed' };
export type QuestStateKind = 'completed' | 'active' | 'available' | 'locked';
export type QuestState = { state: QuestStateKind; reasons: LockReason[] };

// 실패: TarkovTracker에서 가져온 실패 기록(failed), 또는 분기의 다른 쪽(failedBy)을 끝낸 경우.
// 완료 기록이 있으면 실패로 보지 않는다.
function isFailed(taskId: string, g: TaskGraph, completed: ReadonlySet<string>, failed: ReadonlySet<string>): boolean {
  if (completed.has(taskId)) return false;
  return failed.has(taskId) || (g.tasks[taskId]?.failedBy ?? []).some((x) => completed.has(x));
}

const NONE: ReadonlySet<string> = new Set();

// 선행 조건 하나가 충족됐는지. 상태 목록 중 하나면 된다.
// active: 선행 퀘스트를 받았거나 끝냈으면 충족. failed: 분기의 다른 쪽을 끝내 선행 퀘스트가 실패했으면 충족.
// 다른 이유(아이템 설치 등)로 실패하는 경우는 알 수 없어 잠긴 채로 둔다.
function requirementMet(
  taskId: string,
  status: TaskStatus[],
  g: TaskGraph,
  completed: ReadonlySet<string>,
  accepted: ReadonlySet<string>,
  failed: ReadonlySet<string>,
): boolean {
  if (status.includes('complete') && completed.has(taskId)) return true;
  if (status.includes('active') && (accepted.has(taskId) || completed.has(taskId))) return true;
  if (status.includes('failed') && isFailed(taskId, g, completed, failed)) return true;
  return false;
}

// 못 채운 조건을 사용자가 할 수 있는 가장 쉬운 일로 적는다: 받기 > 끝내기 > 실패.
function weakestNeed(status: TaskStatus[]): TaskStatus {
  if (status.includes('active')) return 'active';
  if (status.includes('complete')) return 'complete';
  return 'failed';
}

// 우선순위: 완료 > 실패 기록(잠김, 이유: 실패) > 진행 중(받은 퀘스트는 조건과 상관없이 진행 중) > 수락 가능 > 잠김.
// 그래프에 없는 퀘스트는 판정할 근거가 없으므로 수락 가능으로 둔다.
// failed: 실패 기록(TarkovTracker에서 가져옴). 실패한 퀘스트는 완료가 아니고 받을 수 없으며, 그 실패를 요구하는 분기는 열린다.
export function questState(
  taskId: string,
  g: TaskGraph,
  completed: ReadonlySet<string>,
  accepted: ReadonlySet<string>,
  p: Profile,
  failed: ReadonlySet<string> = NONE,
): QuestState {
  if (completed.has(taskId)) return { state: 'completed', reasons: [] };
  if (failed.has(taskId)) return { state: 'locked', reasons: [{ kind: 'failed' }] };
  if (accepted.has(taskId)) return { state: 'active', reasons: [] };
  const node = g.tasks[taskId];
  if (!node) return { state: 'available', reasons: [] };
  const reasons: LockReason[] = [];
  for (const r of node.requires) {
    if (requirementMet(r.taskId, r.status, g, completed, accepted, failed)) continue;
    reasons.push({ kind: 'quest', taskId: r.taskId, name: g.tasks[r.taskId]?.name ?? r.taskId, need: weakestNeed(r.status) });
  }
  if (p.level !== undefined && p.level < node.minPlayerLevel) reasons.push({ kind: 'level', need: node.minPlayerLevel });
  for (const l of node.loyalty) {
    const have = p.loyalty?.[l.traderId];
    if (have !== undefined && have < l.level) reasons.push({ kind: 'loyalty', trader: l.trader, need: l.level });
  }
  if (p.faction && node.faction !== 'Any' && node.faction !== p.faction) reasons.push({ kind: 'faction', need: node.faction });
  return { state: reasons.length > 0 ? 'locked' : 'available', reasons };
}

// "이전 퀘스트도 모두 완료"의 범위: complete만 요구하는 선행 조건으로 이어진 선행 퀘스트 전부(자기 자신 제외).
// failed·분기(complete|failed)·active 조건은 따라가지 않는다. 그 선행 퀘스트를 끝냈다고 단정할 수 없어서다.
// 순환이 있어도 방문 표시로 멈춘다.
export function prerequisitesToComplete(taskId: string, g: TaskGraph): string[] {
  const seen = new Set<string>([taskId]);
  const out: string[] = [];
  const stack = [taskId];
  while (stack.length > 0) {
    const node = g.tasks[stack.pop()!];
    if (!node) continue;
    for (const r of node.requires) {
      if (!r.status.every((s) => s === 'complete') || seen.has(r.taskId)) continue;
      seen.add(r.taskId);
      out.push(r.taskId);
      stack.push(r.taskId);
    }
  }
  return out;
}

export function reasonText(r: LockReason): string {
  switch (r.kind) {
    case 'quest':
      if (r.need === 'active') return `선행 퀘스트를 받으면 열림: ${r.name}`;
      if (r.need === 'failed') return `선행 퀘스트 실패 시 열림: ${r.name}`;
      return `선행: ${r.name}`;
    case 'level':
      return `레벨 ${r.need}`;
    case 'loyalty':
      return `${r.trader} LL${r.need}`;
    case 'faction':
      return `${r.need} 전용`;
    case 'failed':
      return '실패한 퀘스트';
  }
}
