import { parseApplicationLog, parseNotificationLog, parseSessionName, type SessionLog } from './gameLog.ts';

// 게임 로그 폴더 읽기(File System Access API). 해석은 gameLog.ts(순수), 여기서는 폴더 훑기·이어 읽기·저장만 한다.
// 규칙의 근거: docs/superpowers/specs/2026-11-17-game-log-structure.md 1장·6장.
// - 세션 폴더(log_*)를 이름이 아니라 시각순으로 읽는다. 세션마다 application → push-notifications만 읽는다(나머지 4.8GB는 안 읽음).
// - 파일별 읽은 바이트 위치를 기억해 늘어난 부분만 읽는다. 더 새 세션이 있는 세션은 끝까지 읽고 닫는다(다시 열지 않음).
// - 읽기에 실패한 파일은 위치를 옮기지 않는다(다음 주기에 다시).
// 로그는 이 브라우저 밖으로 나가지 않는다. 저장하는 것은 이벤트·프로필 선택·모드 단서·위치뿐(글·닉네임 없음).

export type FileLike = { size: number; slice(start: number, end?: number): Blob };
export type FileHandleLike = { kind: 'file'; name: string; getFile(): Promise<FileLike> };
export type DirLike = { kind: 'directory'; name: string; values(): AsyncIterable<DirLike | FileHandleLike> };
type PermissionMode = { mode: 'read' };
export type PermissionLike = {
  queryPermission?(d: PermissionMode): Promise<PermissionState>;
  requestPermission?(d: PermissionMode): Promise<PermissionState>;
};
export type LogHandle = DirLike & PermissionLike;

export type LogData = {
  // "<세션 폴더>/<파일>" → 읽은 바이트 위치
  offsets: Record<string, number>;
  // 끝까지 읽어 다시 열지 않는 세션
  closed: string[];
  // 시각순
  sessions: SessionLog[];
  skipped: number;
  badTemplate: number;
};
export const EMPTY_LOG_DATA: LogData = { offsets: {}, closed: [], sessions: [], skipped: 0, badTemplate: 0 };

export type ReadResult = { data: LogData; newEventIds: string[]; failedFiles: number; unknownFolders: number };

// E1: Chrome·Edge(File System Access API)만 된다.
export function isSupported(w: object): boolean {
  return typeof (w as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

async function children(d: DirLike): Promise<Array<DirLike | FileHandleLike>> {
  const out: Array<DirLike | FileHandleLike> = [];
  for await (const e of d.values()) out.push(e);
  return out;
}

const isDir = (e: DirLike | FileHandleLike): e is DirLike => e.kind === 'directory';

// E2: 고른 폴더에 log_* 세션 폴더가 있으면 그 폴더, build를 골랐으면 안의 Logs. 둘 다 아니면 null.
export async function resolveLogsDir(d: DirLike): Promise<DirLike | null> {
  const dirs = (await children(d)).filter(isDir);
  if (dirs.some((c) => parseSessionName(c.name))) return d;
  const logs = dirs.find((c) => c.name.toLowerCase() === 'logs');
  if (logs && (await children(logs)).some((c) => isDir(c) && parseSessionName(c.name))) return logs;
  return null;
}

function filesOf(entries: Array<DirLike | FileHandleLike>, kind: string): FileHandleLike[] {
  const re = new RegExp(` ${kind}_(\\d+)\\.log$`);
  return entries
    .filter((e): e is FileHandleLike => e.kind === 'file' && re.test(e.name))
    .sort((a, b) => Number(a.name.match(re)![1]) - Number(b.name.match(re)![1]));
}

const encoder = new TextEncoder();

export async function readLogs(root: DirLike, data: LogData, onProgress?: (done: number, total: number) => void): Promise<ReadResult> {
  let unknownFolders = 0;
  const sessionDirs: Array<{ dir: DirLike; start: number }> = [];
  for (const e of await children(root)) {
    if (!isDir(e)) continue;
    const p = parseSessionName(e.name);
    if (p) sessionDirs.push({ dir: e, start: p.start });
    else unknownFolders++;
  }
  sessionDirs.sort((a, b) => a.start - b.start);
  const latest = sessionDirs[sessionDirs.length - 1]?.dir.name;
  const offsets = { ...data.offsets };
  const closed = new Set(data.closed);
  const byName = new Map(data.sessions.map((s) => [s.name, s]));
  const seen = new Set(data.sessions.flatMap((s) => s.events.map((e) => e.id)));
  const newEventIds: string[] = [];
  let failedFiles = 0;
  let skipped = data.skipped;
  let badTemplate = data.badTemplate;

  const toRead = sessionDirs.filter((s) => !closed.has(s.dir.name));
  for (const [i, { dir }] of toRead.entries()) {
    const final = dir.name !== latest;
    const prev = byName.get(dir.name);
    const session: SessionLog = {
      name: dir.name,
      selects: [...(prev?.selects ?? [])],
      events: [...(prev?.events ?? [])],
      modes: [...(prev?.modes ?? [])],
    };
    let ok = true;
    // 기억한 위치부터 읽어 parse에 넘기고, parse가 읽은 것으로 친 만큼만 위치를 옮긴다.
    const readFrom = async <R extends { consumed: number }>(f: FileHandleLike, parse: (text: string) => R): Promise<R | null> => {
      const key = `${dir.name}/${f.name}`;
      try {
        const file = await f.getFile();
        let off = offsets[key] ?? 0;
        if (file.size < off) off = 0; // E10: 교체된 파일
        if (file.size === off) return null;
        const text = await file.slice(off).text();
        // 끝난 파일은 줄바꿈 없는 마지막 줄까지 읽는다.
        const r = parse(final && !text.endsWith('\n') ? text + '\n' : text);
        offsets[key] = off + encoder.encode(text.slice(0, Math.min(r.consumed, text.length))).length;
        return r;
      } catch {
        failedFiles++; // E9: 위치를 옮기지 않는다
        ok = false;
        return null;
      }
    };
    const entries = await children(dir);
    for (const f of filesOf(entries, 'application')) {
      const r = await readFrom(f, parseApplicationLog);
      if (r) session.selects.push(...r.selects);
    }
    for (const f of filesOf(entries, 'push-notifications')) {
      const r = await readFrom(f, (text) => parseNotificationLog(text, { final }));
      if (!r) continue;
      skipped += r.skipped;
      badTemplate += r.badTemplate;
      session.modes.push(...r.modes);
      for (const e of r.events) {
        if (seen.has(e.id)) continue; // E13
        seen.add(e.id);
        session.events.push(e);
        newEventIds.push(e.id);
      }
    }
    byName.set(dir.name, session);
    if (ok && final) closed.add(dir.name);
    onProgress?.(i + 1, toRead.length);
  }

  const order = new Map(sessionDirs.map((s, i) => [s.dir.name, i]));
  const sessions = [...byName.values()].sort((a, b) => (order.get(a.name) ?? -1) - (order.get(b.name) ?? -1));
  return { data: { offsets, closed: [...closed], sessions, skipped, badTemplate }, newEventIds, failedFiles, unknownFolders };
}

export type SyncResult = (ReadResult & { status: 'ok' }) | { status: 'permission' | 'notLogs'; data: LogData };

// E3: 읽기 권한이 없으면 읽지 않는다(데이터 그대로). E2: 로그 폴더가 아니면 읽지 않는다.
export async function syncLogs(handle: LogHandle, data: LogData, onProgress?: (done: number, total: number) => void): Promise<SyncResult> {
  if (!(await hasReadPermission(handle))) return { status: 'permission', data };
  const root = await resolveLogsDir(handle);
  if (!root) return { status: 'notLogs', data };
  return { status: 'ok', ...(await readLogs(root, data, onProgress)) };
}

export async function hasReadPermission(handle: PermissionLike): Promise<boolean> {
  if (!handle.queryPermission) return true;
  return (await handle.queryPermission({ mode: 'read' })) === 'granted';
}

// 사용자 클릭 안에서만 부른다(브라우저가 권한 창을 띄운다).
export async function requestReadPermission(handle: PermissionLike): Promise<boolean> {
  if (await hasReadPermission(handle)) return true;
  if (!handle.requestPermission) return false;
  return (await handle.requestPermission({ mode: 'read' })) === 'granted';
}

export async function pickFolder(): Promise<LogHandle> {
  const w = window as unknown as { showDirectoryPicker: (o: { id: string; mode: 'read' }) => Promise<LogHandle> };
  return w.showDirectoryPicker({ id: 'eft-logs', mode: 'read' });
}

// IndexedDB: 폴더 핸들(구조화 복제 가능)과 읽은 기록. 키 두 개만 쓴다.
const DB_NAME = 'tarkov-route-logs';
const STORE = 'kv';
export const HANDLE_KEY = 'handle';
export const DATA_KEY = 'data';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export function idbGet<T>(key: string): Promise<T | undefined> {
  return withStore('readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
}
export async function idbSet(key: string, value: unknown): Promise<void> {
  await withStore('readwrite', (s) => s.put(value, key));
}
export async function idbDelete(key: string): Promise<void> {
  await withStore('readwrite', (s) => s.delete(key));
}
