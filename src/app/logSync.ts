import type { TaskGraph } from '../data/types.ts';
import type { LogQuestState, QuestKind } from './gameLog.ts';
import type { Progress } from './state.ts';
import { addOnce, withoutClosed } from './trackerSync.ts';

// 게임 로그 퀘스트 상태 → 우리 진행 기록의 차이와 합치기. React·저장소·브라우저 API에 기대지 않는 순수 모듈이다.
// 합치기: 로그에 나온 퀘스트(고른 프로필·기준 시각 이후, 우리 그래프 안)만 그 마지막 상태로 맞추고,
// 우리 쪽에만 있는 기록은 그대로 둔다. 받음 → 진행 중, 완료 → 완료, 실패 → 실패(서로 빼냄).
// 근거: docs/superpowers/specs/2026-11-17-game-log-structure.md 8장.
export type LogDiff = {
  toAccepted: string[];
  toCompleted: string[];
  toFailed: string[];
  // 우리 완료였는데 진행 중·실패로 바뀌는 수(재시작·와이프 뒤, E18)
  reopened: number;
  // 우리 그래프에 없는 퀘스트 수(일일·주간·이벤트 등, E12)
  unknownIds: number;
};

type Ours = Pick<Progress, 'completedTaskIds' | 'acceptedTaskIds' | 'failedTaskIds'>;

export function diffLogState(ours: Ours, state: LogQuestState, graph: TaskGraph): LogDiff {
  const completed = new Set(ours.completedTaskIds);
  const accepted = new Set(ours.acceptedTaskIds);
  const failed = new Set(ours.failedTaskIds);
  const diff: LogDiff = { toAccepted: [], toCompleted: [], toFailed: [], reopened: 0, unknownIds: 0 };
  for (const [id, kind] of state) {
    if (graph.tasks[id] === undefined) {
      diff.unknownIds++;
      continue;
    }
    const now: QuestKind | null = completed.has(id) ? 'completed' : failed.has(id) ? 'failed' : accepted.has(id) ? 'accepted' : null;
    if (now === kind) continue;
    if (kind === 'accepted') diff.toAccepted.push(id);
    else if (kind === 'completed') diff.toCompleted.push(id);
    else diff.toFailed.push(id);
    if (now === 'completed') diff.reopened++;
  }
  return diff;
}

export function applyLogDiff(state: Progress, diff: LogDiff): Progress {
  const notIn = (ids: string[]) => {
    const drop = new Set(ids);
    return (id: string) => !drop.has(id);
  };
  const completedTaskIds = addOnce(state.completedTaskIds, diff.toCompleted).filter(notIn([...diff.toAccepted, ...diff.toFailed]));
  const failedTaskIds = addOnce(state.failedTaskIds, diff.toFailed).filter(notIn([...diff.toAccepted, ...diff.toCompleted]));
  return {
    ...state,
    completedTaskIds,
    failedTaskIds,
    acceptedTaskIds: withoutClosed(addOnce(state.acceptedTaskIds, diff.toAccepted), completedTaskIds, failedTaskIds),
  };
}

export function hasLogChanges(diff: LogDiff): boolean {
  return diff.toAccepted.length + diff.toCompleted.length + diff.toFailed.length > 0;
}

// 미리보기 문구(숫자만).
export function logPreviewLines(diff: LogDiff): string[] {
  const lines = [`진행 중 +${diff.toAccepted.length}`, `완료 +${diff.toCompleted.length}`, `실패 +${diff.toFailed.length}`];
  if (diff.reopened > 0) lines.push(`완료에서 풀림 ${diff.reopened} (재시작·와이프 뒤)`);
  if (diff.unknownIds > 0) lines.push(`우리 데이터에 없는 퀘스트 ${diff.unknownIds}개 (일일·주간 등, 무시)`);
  return lines;
}

// 자동 읽기 뒤 작은 알림. 바뀐 것이 없으면 null.
export function logToastText(diff: LogDiff): string | null {
  if (!hasLogChanges(diff)) return null;
  const parts = [
    diff.toAccepted.length > 0 && `받음 +${diff.toAccepted.length}`,
    diff.toCompleted.length > 0 && `완료 +${diff.toCompleted.length}`,
    diff.toFailed.length > 0 && `실패 +${diff.toFailed.length}`,
  ].filter(Boolean);
  return `로그: ${parts.join(', ')}`;
}

// 자동 읽기: 새 이벤트가 건드린 퀘스트만 남긴다(사용자가 손으로 바꾼 다른 퀘스트를 매번 되돌리지 않는다).
export function onlyTouched(full: LogQuestState, touchedTaskIds: Iterable<string>): LogQuestState {
  const out: LogQuestState = new Map();
  for (const id of touchedTaskIds) {
    const k = full.get(id);
    if (k) out.set(id, k);
  }
  return out;
}

// 게임 로그 연결 설정(이 브라우저의 로컬 저장소). 폴더 핸들과 읽은 기록은 IndexedDB(logFolder.ts)에 둔다.
// since: 이 dt(UTC 초) 이후 기록만. 없으면 와이프 추정을 쓴다. 0이면 전체.
export const LOG_KEY = 'tarkov-route.v1.gameLog';
export type LogSettings = { autoRead: boolean; profileKey?: string; since?: number; folderName?: string; lastReadAt?: string };
export const EMPTY_LOG_SETTINGS: LogSettings = { autoRead: true };

export function loadLogSettings(storage: Pick<Storage, 'getItem'> | null): LogSettings {
  try {
    const raw = storage?.getItem(LOG_KEY);
    const v: unknown = raw == null ? null : JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return EMPTY_LOG_SETTINGS;
    const o = v as Record<string, unknown>;
    const out: LogSettings = { autoRead: o.autoRead !== false };
    if (typeof o.profileKey === 'string') out.profileKey = o.profileKey;
    if (typeof o.since === 'number' && Number.isFinite(o.since)) out.since = o.since;
    if (typeof o.folderName === 'string') out.folderName = o.folderName;
    if (typeof o.lastReadAt === 'string') out.lastReadAt = o.lastReadAt;
    return out;
  } catch {
    return EMPTY_LOG_SETTINGS;
  }
}

export function saveLogSettings(storage: Pick<Storage, 'setItem'> | null, s: LogSettings): void {
  try {
    storage?.setItem(LOG_KEY, JSON.stringify(s));
  } catch {
    // 저장하지 못해도 이번 화면에서는 그대로 쓰인다.
  }
}
