// tests/app/tarkovTracker.test.ts — TarkovTracker API 호출(가짜 fetch)
import {
  apiBase,
  errorText,
  fetchProgress,
  maskToken,
  modeLabel,
  tokenMode,
  writeTaskState,
  type CallOptions,
} from '../../src/app/tarkovTracker';

const TOKEN = 'PVE_secretTokenValue1234';

type Seen = { url: string; init?: RequestInit };
function fake(res: () => Response | Promise<Response>): { opts: CallOptions; seen: Seen[] } {
  const seen: Seen[] = [];
  return {
    seen,
    opts: {
      base: '/tt-api',
      fetch: async (url, init) => {
        seen.push({ url, init });
        return res();
      },
    },
  };
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const body = {
  success: true,
  data: {
    tasksProgress: [
      { id: 'a', complete: true },
      { id: 'b', complete: true, failed: true },
      { id: 'c', complete: false },
      { id: 'd', complete: true, invalid: true },
      { id: 'e', failed: true },
    ],
    taskObjectivesProgress: [],
    playerLevel: 23,
    pmcFaction: 'BEAR',
    displayName: 'someone',
  },
  meta: {},
};

describe('apiBase', () => {
  test('개발 서버는 /tt-api, 빌드 사이트는 없음(null), 설정값이 있으면 그것', () => {
    expect(apiBase({ DEV: true })).toBe('/tt-api');
    expect(apiBase({ DEV: false })).toBeNull();
    expect(apiBase({ DEV: false, VITE_TT_API_BASE: '' })).toBeNull();
    expect(apiBase({ DEV: false, VITE_TT_API_BASE: 'https://relay.example/tt/' })).toBe('https://relay.example/tt');
    expect(apiBase({ DEV: true, VITE_TT_API_BASE: 'https://relay.example' })).toBe('https://relay.example');
  });
});

describe('fetchProgress', () => {
  test('200 → 완료·실패를 나누고 invalid는 뺀다. 레벨·진영·ETag', async () => {
    const { opts, seen } = fake(() => json(200, body, { ETag: 'W/"1"' }));
    const r = await fetchProgress(TOKEN, undefined, opts);
    expect(r).toEqual({ ok: true, etag: 'W/"1"', progress: { completed: ['a'], failed: ['b', 'e'], level: 23, faction: 'BEAR' } });
    expect(seen[0].url).toBe('/tt-api/progress');
    expect((seen[0].init!.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect((seen[0].init!.headers as Record<string, string>)['If-None-Match']).toBeUndefined();
  });

  test('ETag를 주면 If-None-Match로 보내고 304는 notModified', async () => {
    const { opts, seen } = fake(() => new Response(null, { status: 304 }));
    expect(await fetchProgress(TOKEN, 'W/"1"', opts)).toEqual({ ok: true, notModified: true });
    expect((seen[0].init!.headers as Record<string, string>)['If-None-Match']).toBe('W/"1"');
  });

  test('401 auth, 403 forbidden, 429 rate + Retry-After, 502 network', async () => {
    expect(await fetchProgress(TOKEN, undefined, fake(() => json(401, {})).opts)).toEqual({ ok: false, error: { kind: 'auth', status: 401 } });
    expect(await fetchProgress(TOKEN, undefined, fake(() => json(403, {})).opts)).toEqual({ ok: false, error: { kind: 'forbidden', status: 403 } });
    expect(await fetchProgress(TOKEN, undefined, fake(() => json(429, {}, { 'Retry-After': '600' })).opts)).toEqual({
      ok: false,
      error: { kind: 'rate', status: 429, retryAfterSec: 600 },
    });
    expect(await fetchProgress(TOKEN, undefined, fake(() => json(502, {})).opts)).toEqual({ ok: false, error: { kind: 'network', status: 502 } });
  });

  test('fetch가 던지면(CORS·끊김) network', async () => {
    const r = await fetchProgress(TOKEN, undefined, { base: '/tt-api', fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
    expect(r).toEqual({ ok: false, error: { kind: 'network' } });
  });

  test('응답 모양이 다르면 shape', async () => {
    expect(await fetchProgress(TOKEN, undefined, fake(() => json(200, { data: {} })).opts)).toMatchObject({ ok: false, error: { kind: 'shape' } });
    expect(await fetchProgress(TOKEN, undefined, fake(() => json(200, { data: { tasksProgress: [{ complete: true }] } })).opts)).toMatchObject({
      ok: false,
      error: { kind: 'shape' },
    });
    expect(await fetchProgress(TOKEN, undefined, fake(() => new Response('<html>', { status: 200 })).opts)).toMatchObject({
      ok: false,
      error: { kind: 'shape' },
    });
  });

  test('빌드 사이트(주소 없음)에서는 호출하지 않는다', async () => {
    let called = 0;
    const r = await fetchProgress(TOKEN, undefined, { base: null, fetch: async () => (called++, json(200, body)) });
    expect(r).toEqual({ ok: false, error: { kind: 'unavailable' } });
    expect(called).toBe(0);
    expect(errorText({ kind: 'unavailable' })).toBe('연동은 개발 서버에서만 됩니다');
  });

  test('기본 주소(시험 환경 = 개발)는 /tt-api', async () => {
    const seen: string[] = [];
    await fetchProgress(TOKEN, undefined, { fetch: async (url) => (seen.push(url), json(200, body)) });
    expect(seen).toEqual(['/tt-api/progress']);
  });

  test('토큰은 오류 결과·문구에 들어가지 않는다', async () => {
    const results = await Promise.all(
      [401, 403, 429, 500].map((s) => fetchProgress(TOKEN, undefined, fake(() => json(s, { token: TOKEN })).opts)),
    );
    results.push(await fetchProgress(TOKEN, undefined, { base: '/x', fetch: () => Promise.reject(new Error(TOKEN)) }));
    for (const r of results) {
      expect(JSON.stringify(r)).not.toContain('secret');
      if (!r.ok) expect(errorText(r.error)).not.toContain('secret');
    }
  });
});

describe('writeTaskState', () => {
  test('POST /progress/task/{id} 본문 { state }', async () => {
    const { opts, seen } = fake(() => json(200, { success: true }));
    expect(await writeTaskState(TOKEN, 'abc', 'completed', opts)).toEqual({ ok: true });
    expect(seen[0].url).toBe('/tt-api/progress/task/abc');
    expect(seen[0].init?.method).toBe('POST');
    expect(JSON.parse(seen[0].init?.body as string)).toEqual({ state: 'completed' });
    expect(await writeTaskState(TOKEN, 'abc', 'completed', fake(() => json(403, {})).opts)).toEqual({
      ok: false,
      error: { kind: 'forbidden', status: 403 },
    });
  });
});

describe('도우미', () => {
  test('tokenMode: 접두사로 PvP/PvE', () => {
    expect(tokenMode('PVP_abc')).toBe('pvp');
    expect(tokenMode(' pve_abc')).toBe('pve');
    expect(tokenMode('SZN_abc')).toBe('unknown');
    expect(tokenMode('')).toBe('unknown');
  });
  test('modeLabel: PvE/PvP/모름', () => {
    expect(modeLabel('PVE_x')).toBe('PvE');
    expect(modeLabel('PVP_x')).toBe('PvP');
    expect(modeLabel('abc')).toBe('모드 알 수 없음');
  });
  test('maskToken: 앞 4자만 보인다', () => {
    const m = maskToken(TOKEN);
    expect(m.startsWith('PVE_')).toBe(true);
    expect(m).not.toContain('secret');
    expect(maskToken('')).toBe('');
  });
  test('errorText: 429는 분 단위', () => {
    expect(errorText({ kind: 'rate', retryAfterSec: 600 })).toBe('오늘 사용량 초과, 10분 뒤');
    expect(errorText({ kind: 'auth' })).toBe('토큰이 맞지 않습니다');
  });
});
