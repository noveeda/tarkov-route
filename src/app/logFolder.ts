import { parseApplicationLog, parseNotificationLog, parseSessionName, type SessionLog } from './gameLog.ts';

// 게임 로그 읽기(로그 원천 A 개발 서버 통로 / B 브라우저 폴더). 해석은 gameLog.ts(순수), 여기서는 훑기·이어 읽기·저장만 한다.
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

// 로그 원천: 세션 폴더 목록과 세션 안 파일(이름, 크기, offset부터 읽기). 이어 읽기·재시도·위치 기억은 readSource가 두 원천 공통으로 한다.
//   원천 A = 개발 서버 통로(serverSource, 기본 — 사람이 고르는 것 없음)
//   원천 B = 브라우저 폴더 선택(dirSource, 대체 수단 — Chrome이 Program Files 아래는 막음)
export type OpenedLogFile = { size: number; text(offset: number): Promise<string> };
export type LogFile = { name: string; open(): Promise<OpenedLogFile> };
export type LogSource = {
  list(): Promise<{ sessions: string[]; unknownFolders: number }>;
  files(session: string): Promise<LogFile[]>;
};

export function dirSource(root: DirLike): LogSource {
  const dirs = new Map<string, DirLike>();
  return {
    async list() {
      let unknownFolders = 0;
      for (const e of await children(root)) {
        if (!isDir(e)) continue;
        if (parseSessionName(e.name)) dirs.set(e.name, e);
        else unknownFolders++;
      }
      return { sessions: [...dirs.keys()], unknownFolders };
    },
    async files(session) {
      const d = dirs.get(session);
      if (!d) return [];
      return (await children(d))
        .filter((e): e is FileHandleLike => e.kind === 'file')
        .map((f) => ({
          name: f.name,
          async open() {
            const file = await f.getFile();
            return { size: file.size, text: (off: number) => file.slice(off).text() };
          },
        }));
    },
  };
}

function filesOf(entries: LogFile[], kind: string): LogFile[] {
  const re = new RegExp(` ${kind}_(\\d+)\\.log$`);
  return entries
    .filter((e) => re.test(e.name))
    .sort((a, b) => Number(a.name.match(re)![1]) - Number(b.name.match(re)![1]));
}

const encoder = new TextEncoder();

export function readLogs(root: DirLike, data: LogData, onProgress?: (done: number, total: number) => void): Promise<ReadResult> {
  return readSource(dirSource(root), data, onProgress);
}

export async function readSource(source: LogSource, data: LogData, onProgress?: (done: number, total: number) => void): Promise<ReadResult> {
  const { sessions: names, unknownFolders } = await source.list();
  const sessionDirs: Array<{ name: string; start: number }> = [];
  for (const name of names) {
    const p = parseSessionName(name);
    if (p) sessionDirs.push({ name, start: p.start });
  }
  sessionDirs.sort((a, b) => a.start - b.start);
  const latest = sessionDirs[sessionDirs.length - 1]?.name;
  const offsets = { ...data.offsets };
  const closed = new Set(data.closed);
  const byName = new Map(data.sessions.map((s) => [s.name, s]));
  const seen = new Set(data.sessions.flatMap((s) => s.events.map((e) => e.id)));
  const newEventIds: string[] = [];
  let failedFiles = 0;
  let skipped = data.skipped;
  let badTemplate = data.badTemplate;

  const toRead = sessionDirs.filter((s) => !closed.has(s.name));
  for (const [i, { name }] of toRead.entries()) {
    const final = name !== latest;
    const prev = byName.get(name);
    const session: SessionLog = {
      name,
      selects: [...(prev?.selects ?? [])],
      events: [...(prev?.events ?? [])],
      modes: [...(prev?.modes ?? [])],
    };
    let ok = true;
    // 기억한 위치부터 읽어 parse에 넘기고, parse가 읽은 것으로 친 만큼만 위치를 옮긴다.
    const readFrom = async <R extends { consumed: number }>(f: LogFile, parse: (text: string) => R): Promise<R | null> => {
      const key = `${name}/${f.name}`;
      try {
        const file = await f.open();
        let off = offsets[key] ?? 0;
        if (file.size < off) off = 0; // E10: 교체된 파일
        if (file.size === off) return null;
        const text = await file.text(off);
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
    let entries: LogFile[] = [];
    try {
      entries = await source.files(name);
    } catch {
      failedFiles++; // 세션 폴더를 못 읽음: 닫지 않고 다음에 다시
      ok = false;
    }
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
    byName.set(name, session);
    if (ok && final) closed.add(name);
    onProgress?.(i + 1, toRead.length);
  }

  const order = new Map(sessionDirs.map((s, i) => [s.name, i]));
  const sessions = [...byName.values()].sort((a, b) => (order.get(a.name) ?? -1) - (order.get(b.name) ?? -1));
  return { data: { offsets, closed: [...closed], sessions, skipped, badTemplate }, newEventIds, failedFiles, unknownFolders };
}

// 원천 A: 개발 서버 통로(scripts/vite-game-log-plugin.ts). dir = 이 브라우저에 저장한 직접 입력 경로(없으면 서버가 찾은 위치).
export const GAME_LOG_API = '/game-log';
export type FetchLike = (url: string) => Promise<Response>;

function apiUrl(route: string, dir: string | undefined, params: Record<string, string | number> = {}): string {
  const q = new URLSearchParams();
  if (dir) q.set('dir', dir);
  for (const [k, v] of Object.entries(params)) q.set(k, String(v));
  const qs = q.toString();
  return `${GAME_LOG_API}/${route}${qs ? `?${qs}` : ''}`;
}

// found: 서버가 위치를 찾음 / notFound: 서버는 있는데 못 찾음 / unavailable: 통로가 없음(프로덕션 빌드, 서버 꺼짐)
export type ServerStatus = { kind: 'found'; dir: string; sessions: number } | { kind: 'notFound' } | { kind: 'unavailable' };

export async function fetchServerStatus(fetchFn: FetchLike, dir?: string): Promise<ServerStatus> {
  try {
    const res = await fetchFn(apiUrl('status', dir));
    if (!res.ok) return { kind: 'unavailable' };
    const v = (await res.json()) as { found?: unknown; dir?: unknown; sessions?: unknown };
    if (v.found === false) return { kind: 'notFound' };
    if (v.found === true && typeof v.dir === 'string' && typeof v.sessions === 'number') return { kind: 'found', dir: v.dir, sessions: v.sessions };
    return { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

class NotFoundError extends Error {}

export function serverSource(fetchFn: FetchLike, dir?: string): LogSource {
  let listing = new Map<string, Array<{ name: string; size: number }>>();
  return {
    async list() {
      const res = await fetchFn(apiUrl('sessions', dir));
      if (res.status === 404) throw new NotFoundError();
      if (!res.ok) throw new Error(`sessions ${res.status}`);
      const v = (await res.json()) as { sessions: Array<{ name: string; files: Array<{ name: string; size: number }> }>; unknownFolders: number };
      listing = new Map(v.sessions.map((s) => [s.name, s.files]));
      return { sessions: [...listing.keys()], unknownFolders: v.unknownFolders };
    },
    async files(session) {
      return (listing.get(session) ?? []).map((f) => ({
        name: f.name,
        async open() {
          return {
            size: f.size,
            async text(offset: number) {
              const res = await fetchFn(apiUrl('file', dir, { session, name: f.name, offset }));
              if (!res.ok) throw new Error(`file ${res.status}`);
              return res.text();
            },
          };
        },
      }));
    },
  };
}

export type SyncResult = (ReadResult & { status: 'ok' }) | { status: 'permission' | 'notLogs' | 'notFound'; data: LogData };

// 원천 A로 한 번 읽기. 서버가 위치를 못 찾으면(사라짐) 데이터 그대로 notFound.
export async function syncServer(fetchFn: FetchLike, dir: string | undefined, data: LogData, onProgress?: (done: number, total: number) => void): Promise<SyncResult> {
  try {
    return { status: 'ok', ...(await readSource(serverSource(fetchFn, dir), data, onProgress)) };
  } catch (e) {
    if (e instanceof NotFoundError) return { status: 'notFound', data };
    throw e;
  }
}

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
