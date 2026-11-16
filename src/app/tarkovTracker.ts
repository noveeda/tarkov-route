// TarkovTracker API 호출. React에 기대지 않고, fetch와 주소는 인자로 바꿀 수 있다(시험).
// 토큰은 요청 헤더에만 쓰고 오류 객체·메시지·로그에 넣지 않는다(Review Focus 5).
export type TrackerMode = 'pvp' | 'pve';
export type TrackerProgress = {
  completed: string[];
  failed: string[];
  level?: number;
  faction?: 'USEC' | 'BEAR';
};
export type TrackerError = {
  kind: 'cors' | 'auth' | 'forbidden' | 'rate' | 'network' | 'shape' | 'unavailable';
  retryAfterSec?: number;
  status?: number;
};
export type FetchResult =
  | { ok: true; progress: TrackerProgress; etag?: string }
  | { ok: true; notModified: true }
  | { ok: false; error: TrackerError };

type Env = { DEV: boolean; VITE_TT_API_BASE?: string };
type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
export type CallOptions = { base?: string | null; fetch?: FetchFn };

// API 주소: 설정값(VITE_TT_API_BASE, 공개용 중계) > 개발 서버 중계(/tt-api) > 없음(빌드 사이트, 호출하지 않음).
// API가 tarkovtracker.org 외의 출처를 CORS로 막아서 브라우저가 직접 부를 수 없다.
export function apiBase(env: Env): string | null {
  const configured = env.VITE_TT_API_BASE?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return env.DEV ? '/tt-api' : null;
}

// 지금 이 사이트의 API 주소(빌드 사이트에서 설정값이 없으면 null).
export const currentApiBase = (): string | null => apiBase(import.meta.env as unknown as Env);

export function tokenMode(token: string): TrackerMode | 'unknown' {
  const t = token.trim().toUpperCase();
  if (t.startsWith('PVP_')) return 'pvp';
  if (t.startsWith('PVE_')) return 'pve';
  return 'unknown';
}

function errorOf(res: Response): TrackerError {
  if (res.status === 401) return { kind: 'auth', status: 401 };
  if (res.status === 403) return { kind: 'forbidden', status: 403 };
  if (res.status === 429) {
    const n = Number(res.headers.get('Retry-After'));
    return Number.isFinite(n) && n >= 0 ? { kind: 'rate', status: 429, retryAfterSec: n } : { kind: 'rate', status: 429 };
  }
  return { kind: 'network', status: res.status };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// 응답 본문 → TrackerProgress. invalid인 퀘스트(그 계정에서 받을 수 없는 퀘스트)는 뺀다. 모양이 다르면 null.
export function parseProgress(body: unknown): TrackerProgress | null {
  if (!isObj(body) || !isObj(body.data) || !Array.isArray(body.data.tasksProgress)) return null;
  const { tasksProgress, playerLevel, pmcFaction } = body.data;
  const completed: string[] = [];
  const failed: string[] = [];
  for (const t of tasksProgress as unknown[]) {
    if (!isObj(t) || typeof t.id !== 'string') return null;
    if (t.invalid === true) continue;
    if (t.failed === true) failed.push(t.id);
    else if (t.complete === true) completed.push(t.id);
  }
  const out: TrackerProgress = { completed, failed };
  if (Number.isInteger(playerLevel) && (playerLevel as number) >= 1) out.level = playerLevel as number;
  if (pmcFaction === 'USEC' || pmcFaction === 'BEAR') out.faction = pmcFaction;
  return out;
}

async function call(path: string, token: string, init: RequestInit, opts: CallOptions): Promise<Response | TrackerError> {
  const base = opts.base === undefined ? currentApiBase() : opts.base;
  if (base === null) return { kind: 'unavailable' };
  const f = opts.fetch ?? ((input: string, i?: RequestInit) => fetch(input, i));
  try {
    return await f(`${base}${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token.trim()}` },
    });
  } catch {
    // 브라우저는 CORS 막힘과 네트워크 끊김을 구분해 주지 않는다(둘 다 TypeError).
    return { kind: 'network' };
  }
}

export async function fetchProgress(token: string, etag?: string, opts: CallOptions = {}): Promise<FetchResult> {
  const res = await call('/progress', token, { method: 'GET', headers: etag ? { 'If-None-Match': etag } : {} }, opts);
  if (!(res instanceof Response)) return { ok: false, error: res };
  if (res.status === 304) return { ok: true, notModified: true };
  if (!res.ok) return { ok: false, error: errorOf(res) };
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { ok: false, error: { kind: 'shape', status: res.status } };
  }
  const progress = parseProgress(body);
  if (!progress) return { ok: false, error: { kind: 'shape', status: res.status } };
  const tag = res.headers.get('ETag');
  return tag ? { ok: true, progress, etag: tag } : { ok: true, progress };
}

export async function writeTaskState(
  token: string,
  taskId: string,
  state: 'completed' | 'uncompleted' | 'failed',
  opts: CallOptions = {},
): Promise<{ ok: true } | { ok: false; error: TrackerError }> {
  const res = await call(
    `/progress/task/${encodeURIComponent(taskId)}`,
    token,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state }) },
    opts,
  );
  if (!(res instanceof Response)) return { ok: false, error: res };
  return res.ok ? { ok: true } : { ok: false, error: errorOf(res) };
}

// 화면 문구. 토큰은 들어가지 않는다.
export function errorText(e: TrackerError): string {
  switch (e.kind) {
    case 'auth':
      return '토큰이 맞지 않습니다';
    case 'forbidden':
      return '이 토큰에 권한이 없습니다(읽기 GP·쓰기 WP)';
    case 'rate': {
      if (e.retryAfterSec === undefined) return '오늘 사용량 초과, 나중에 다시 시도하세요';
      return `오늘 사용량 초과, ${Math.max(1, Math.ceil(e.retryAfterSec / 60))}분 뒤`;
    }
    case 'shape':
      return 'TarkovTracker 응답 모양이 예상과 다릅니다';
    case 'unavailable':
      return '연동은 개발 서버에서만 됩니다';
    case 'cors':
    case 'network':
      return 'TarkovTracker에 연결할 수 없습니다';
  }
}

// 토큰 가림: 앞 4자만 보인다.
export function maskToken(token: string): string {
  const t = token.trim();
  if (t === '') return '';
  return `${t.slice(0, 4)}${'•'.repeat(Math.min(12, Math.max(4, t.length - 4)))}`;
}

// 모드 표시(토큰 접두사). 우리 퀘스트 데이터는 PvP(regular) 기준이다.
export function modeLabel(token: string): string {
  const m = tokenMode(token);
  if (m === 'pve') return 'PvE';
  if (m === 'pvp') return 'PvP';
  return '모드 알 수 없음';
}
