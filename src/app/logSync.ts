import type { TaskGraph } from '../data/types.ts';
import type { LogQuestState, ProfileSummary, QuestKind } from './gameLog.ts';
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

// 이 PC의 날짜(YYYY-MM-DD). dt는 UTC 초.
function localDate(dt: number): string {
  const d = new Date(dt * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const MODE_LABEL: Record<string, string> = { pve: 'PvE', pvp: 'PvP' };

// 프로필 선택 칸: 프로필 id는 앞 4자만 보인다(E16·E17).
export function profileLabel(p: ProfileSummary): string {
  const mode = MODE_LABEL[p.mode] ?? '모드 ?';
  const last = p.events > 0 ? `마지막 ${localDate(p.lastDt)} · 이벤트 ${p.events}` : '기록 없음';
  return `${p.key.slice(0, 4)} · ${mode} · ${last}`;
}

// 기준 시각 문구(E15). since: 사용자가 고른 값(0=전체), wipe: 와이프 추정.
export function sinceText(since: number | undefined, wipe: number | undefined): string {
  if (since === 0) return '전체 기록';
  if (since !== undefined) return `${localDate(since)} 이후`;
  if (wipe === undefined) return '전체 기록 (와이프 흔적 없음)';
  return `${localDate(wipe)} 이후 (와이프 추정)`;
}

// 오류 분류 표(설계 문서 7장)의 사용자 문구. 0인 항목은 보이지 않는다.
export type LogIssues = { unattributed: number; skipped: number; badTemplate: number; unknownFolders: number; failedFiles: number };
export function logIssueLines(i: LogIssues): string[] {
  const lines: string[] = [];
  if (i.unattributed > 0) lines.push(`프로필 판정 불가 이벤트 ${i.unattributed}개 (반영 안 함)`);
  if (i.skipped > 0) lines.push(`읽지 못한 알림 ${i.skipped}개`);
  if (i.badTemplate > 0) lines.push(`형식이 다른 퀘스트 알림 ${i.badTemplate}개`);
  if (i.unknownFolders > 0) lines.push(`모르는 폴더 ${i.unknownFolders}개 (건너뜀)`);
  if (i.failedFiles > 0) lines.push(`읽기 재시도 중 (파일 ${i.failedFiles}개)`);
  return lines;
}

// 게임 로그 연결 설정(이 브라우저의 로컬 저장소). 폴더 핸들과 읽은 기록은 IndexedDB(logFolder.ts)에 둔다.
// since: 이 dt(UTC 초) 이후 기록만. 없으면 와이프 추정을 쓴다. 0이면 전체.
export const LOG_KEY = 'tarkov-route.v1.gameLog';
// logsDir: 자동 탐지에 실패했을 때 직접 입력한 경로(개발 서버 통로에 dir로 넘김). off: 사용자가 연결을 끊음(자동으로 다시 붙지 않음).
// connectedTo: 읽은 기록이 어느 원천·위치의 것인지(connectionId). 바뀌면 기록을 새로 시작한다.
export type LogSettings = {
  autoRead: boolean;
  profileKey?: string;
  since?: number;
  folderName?: string;
  lastReadAt?: string;
  logsDir?: string;
  off?: boolean;
  connectedTo?: string;
};
export const EMPTY_LOG_SETTINGS: LogSettings = { autoRead: true };

// 로그 연결 상태. 원천 A(개발 서버 통로)가 위치를 찾으면 사람이 고르는 것 없이 그것을 쓴다.
// 못 찾을 때만 저장한 폴더(원천 B) 또는 대체 화면(경로 한 줄 입력, 폴더 직접 고르기).
export type ServerStatusLike = { kind: 'found'; dir: string; sessions: number } | { kind: 'notFound' } | { kind: 'unavailable' };
export type LogConnection =
  | { kind: 'checking' }
  | { kind: 'server'; dir: string; sessions: number }
  | { kind: 'folder'; name: string }
  | { kind: 'off' }
  | { kind: 'missing'; canInput: boolean; canPick: boolean };

export function chooseConnection(i: { server: ServerStatusLike | null; folderName: string | undefined; off: boolean; pickSupported: boolean }): LogConnection {
  if (i.off) return { kind: 'off' };
  if (!i.server) return { kind: 'checking' };
  if (i.server.kind === 'found') return { kind: 'server', dir: i.server.dir, sessions: i.server.sessions };
  if (i.folderName !== undefined) return { kind: 'folder', name: i.folderName };
  return { kind: 'missing', canInput: i.server.kind === 'notFound', canPick: i.pickSupported };
}

export function connectionId(c: LogConnection, logsDir: string | undefined): string | undefined {
  if (c.kind === 'server') return `server:${logsDir ?? 'auto'}`;
  if (c.kind === 'folder') return `folder:${c.name}`;
  return undefined;
}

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
    if (typeof o.logsDir === 'string' && o.logsDir) out.logsDir = o.logsDir;
    if (o.off === true) out.off = true;
    if (typeof o.connectedTo === 'string') out.connectedTo = o.connectedTo;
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
