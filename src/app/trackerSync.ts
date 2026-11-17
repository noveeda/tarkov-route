import type { TaskGraph } from '../data/types.ts';
import type { Faction, Profile } from './availability.ts';
import type { Progress } from './state.ts';
import type { TrackerProgress } from './tarkovTracker.ts';

// TarkovTracker 진행 상황 → 우리 진행 기록의 차이와 적용. React·저장소·네트워크에 기대지 않는 순수 모듈이다.
// 기본은 합치기(우리 완료 ∪ TarkovTracker 완료)이고, 우리 쪽에서만 끝낸 기록은 지우지 않는다(Review Focus 1).
// 우리 그래프에 없는 id(PvE·PvP 전용 퀘스트 등)는 개수만 세고 무시한다(Review Focus 3).
export type SyncDiff = {
  // TarkovTracker에만 완료로 있는 퀘스트(합치기로 더해짐)
  addCompleted: string[];
  // 우리에만 완료로 있는 퀘스트(합치기는 그대로 둠, 따르기는 풂)
  onlyOurs: string[];
  // 따르기로 완료에서 풀리는 수(우리 완료 중 TarkovTracker 완료에 없거나 우리 그래프에 없는 것 — applyFollow와 같은 기준)
  followUncompletes: number;
  // TarkovTracker의 실패 중 우리에 없는 것(우리가 완료로 둔 것은 빼고 센다)
  addFailed: string[];
  unknownIds: number;
  level?: { from?: number; to: number };
  faction?: { from?: Faction; to: Faction };
};

type Ours = { completed: ReadonlySet<string>; failed: ReadonlySet<string>; profile: Profile };

function known(ids: string[], graph: TaskGraph): string[] {
  return ids.filter((id) => graph.tasks[id] !== undefined);
}

export function diffProgress(ours: Ours, theirs: TrackerProgress, graph: TaskGraph): SyncDiff {
  const theirCompleted = new Set(theirs.completed);
  const unknownIds = new Set([...theirs.completed, ...theirs.failed].filter((id) => graph.tasks[id] === undefined)).size;
  const diff: SyncDiff = {
    addCompleted: known(theirs.completed, graph).filter((id) => !ours.completed.has(id)),
    onlyOurs: [...ours.completed].filter((id) => !theirCompleted.has(id)),
    followUncompletes: [...ours.completed].filter((id) => !theirCompleted.has(id) || graph.tasks[id] === undefined).length,
    addFailed: known(theirs.failed, graph).filter((id) => !ours.failed.has(id) && !ours.completed.has(id)),
    unknownIds,
  };
  if (theirs.level !== undefined && theirs.level !== ours.profile.level) diff.level = { from: ours.profile.level, to: theirs.level };
  if (theirs.faction !== undefined && theirs.faction !== ours.profile.faction) {
    diff.faction = { from: ours.profile.faction, to: theirs.faction };
  }
  return diff;
}

export function addOnce(ids: string[], add: string[]): string[] {
  return [...new Set([...ids, ...add])];
}

function withProfile(profile: Profile, level: number | undefined, faction: Faction | undefined): Profile {
  const out = { ...profile };
  if (level !== undefined) out.level = level;
  if (faction !== undefined) out.faction = faction;
  return out;
}

// 끝났거나 실패한 퀘스트는 진행 중에서 뺀다. 게임 로그 합치기(logSync)도 함께 쓴다.
export function withoutClosed(accepted: string[], completed: string[], failed: string[]): string[] {
  const closed = new Set([...completed, ...failed]);
  return accepted.filter((id) => !closed.has(id));
}

// 합치기: 우리 완료·실패는 그대로, TarkovTracker에만 있는 완료·실패를 더한다. 레벨·진영은 TarkovTracker 값.
export function applyMerge(state: Progress, diff: SyncDiff): Progress {
  const completedTaskIds = addOnce(state.completedTaskIds, diff.addCompleted);
  // 완료가 실패보다 먼저다(완료로 바뀐 실패 기록은 지운다).
  const done = new Set(completedTaskIds);
  const failedTaskIds = addOnce(state.failedTaskIds, diff.addFailed).filter((id) => !done.has(id));
  return {
    ...state,
    completedTaskIds,
    failedTaskIds,
    acceptedTaskIds: withoutClosed(state.acceptedTaskIds, completedTaskIds, failedTaskIds),
    profile: withProfile(state.profile, diff.level?.to, diff.faction?.to),
  };
}

// 따르기: 완료·실패를 TarkovTracker와 같게 한다(우리 그래프에 있는 퀘스트만). 미리보기에서 사용자가 고를 때만 쓴다.
export function applyFollow(state: Progress, theirs: TrackerProgress, graph: TaskGraph): Progress {
  const completedTaskIds = [...new Set(known(theirs.completed, graph))];
  const done = new Set(completedTaskIds);
  const failedTaskIds = [...new Set(known(theirs.failed, graph))].filter((id) => !done.has(id));
  return {
    ...state,
    completedTaskIds,
    failedTaskIds,
    acceptedTaskIds: withoutClosed(state.acceptedTaskIds, completedTaskIds, failedTaskIds),
    profile: withProfile(state.profile, theirs.level, theirs.faction),
  };
}

// 미리보기 문구(줄 목록). 숫자만 쓰고 이름·토큰은 넣지 않는다.
export function previewLines(diff: SyncDiff): string[] {
  const lines = [
    `완료 +${diff.addCompleted.length} (TarkovTracker에만 있음)`,
    `우리에만 완료 ${diff.onlyOurs.length} (합치기는 그대로 둠)`,
    `실패 +${diff.addFailed.length}`,
  ];
  if (diff.level) lines.push(`레벨 ${diff.level.from ?? '미입력'} → ${diff.level.to}`);
  if (diff.faction) lines.push(`진영 ${diff.faction.from ?? '미입력'} → ${diff.faction.to}`);
  if (diff.unknownIds > 0) lines.push(`우리 데이터에 없는 퀘스트 ${diff.unknownIds}개 (무시)`);
  return lines;
}

export function hasChanges(diff: SyncDiff): boolean {
  return diff.addCompleted.length > 0 || diff.addFailed.length > 0 || diff.onlyOurs.length > 0 || !!diff.level || !!diff.faction;
}
