import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchEftlib, parseQuestPage, robotsAllows, type EftlibFetch } from '../../scripts/eftlibrary';

// 퀘스트 페이지 조각(서버가 준 HTML의 목표 구역만 흉내 낸 고정 조각)
const QUEST = (maps: string[]) =>
  `<h1>Exit Here</h1><section><h2 class="a">목표</h2><div><p>목표 문장</p><div><h3>맵</h3>${maps
    .map((m) => `<a href="/map-of-tarkov/${m}">이름</a>`)
    .join('')}</div></div></section><section><h2>보상</h2><a href="/map-of-tarkov/reserve">보상 쪽 링크</a></section>`;
const CHALLENGE = '<html><head><title>Just a moment...</title></head><body><div id="cf-chl-widget"></div><script src="/cdn-cgi/challenge-platform/h/b"></script></body></html>';
const SHELL = '<html><head><title>EFT Library | EFT Library</title></head><body>Maps © CC BY-NC-ND</body></html>';

test('robots.txt: * 그룹의 Disallow를 지키고, 가장 긴 규칙이 이긴다', () => {
  expect(robotsAllows('User-agent: *\n\nSitemap: https://x/s.xml', '/quest/a')).toBe(true);
  expect(robotsAllows('User-agent: *\nDisallow: /quest/\n', '/quest/a')).toBe(false);
  expect(robotsAllows('User-agent: *\nDisallow: /quest/\nAllow: /quest/detail/\n', '/quest/detail/a')).toBe(true);
  expect(robotsAllows('User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\n', '/quest/a')).toBe(true);
  expect(robotsAllows('User-agent: *\nDisallow:\n', '/quest/a')).toBe(true);
});

test('퀘스트 페이지: 목표 구역의 맵 링크만 읽고, 보상 구역 링크는 보지 않는다', () => {
  expect(parseQuestPage(QUEST(['factory']))).toEqual({ state: 'ok', slugs: ['factory'] });
  expect(parseQuestPage(QUEST(['customs', 'woods', 'customs']))).toEqual({ state: 'ok', slugs: ['customs', 'woods'] });
  expect(parseQuestPage(QUEST([]))).toEqual({ state: 'ok', slugs: [] });
});

test('도전 페이지는 가져올 수 없음(block), 퀘스트 내용이 없는 껍데기 응답은 가져올 수 없음(block 아님)', () => {
  expect(parseQuestPage(CHALLENGE)).toMatchObject({ state: 'unavailable', reason: '봇 검사·도전 페이지가 나옴', block: true });
  expect(parseQuestPage(SHELL)).toMatchObject({ state: 'unavailable', reason: expect.stringContaining('퀘스트 정보가 없음'), block: false });
});

const res = (status: number, body: string, headers: Record<string, string> = {}) => ({
  status, text: async () => body, headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
});
const SITEMAP = (slugs: string[]) => slugs.map((s) => `<url><loc>https://eftlibrary.com/quest/detail/${s}</loc></url>`).join('');
const env = (fetchImpl: EftlibFetch) => ({ fetchImpl, sleep: async () => {}, delayMs: 0, dir: mkdtempSync(join(tmpdir(), 'eftlib-')) });

function fake(routes: Record<string, ReturnType<typeof res>>, seen: string[] = []): EftlibFetch {
  return async (url, init) => {
    expect(init.headers['User-Agent']).toMatch(/^tarkov-route\/.* \(personal quest-route tool\)$/);
    seen.push(url);
    return routes[url.replace('https://eftlibrary.com', '')] ?? res(404, '');
  };
}

test('받기: 도전 페이지가 나오면 우회하지 않고 멈추며 남은 퀘스트는 가져올 수 없음으로 기록한다', async () => {
  const seen: string[] = [];
  const e = env(fake({
    '/robots.txt': res(200, 'User-agent: *\n'),
    '/sitemap/quest.xml': res(200, SITEMAP(['a', 'b', 'c'])),
    '/quest/detail/a': res(200, QUEST(['woods'])),
    '/quest/detail/b': res(200, CHALLENGE),
    '/quest/detail/c': res(200, QUEST(['woods'])),
  }, seen));
  const r = await fetchEftlib(['a', 'b', 'c'], e);
  expect(r.pages.get('a')).toEqual({ state: 'ok', slugs: ['woods'] });
  expect(r.pages.get('b')).toMatchObject({ state: 'unavailable', block: true });
  expect(r.pages.get('c')).toMatchObject({ state: 'unavailable' });
  expect(r.access.stopped).toContain('도전 페이지');
  expect(seen).not.toContain('https://eftlibrary.com/quest/detail/c'); // 멈춘 뒤에는 요청하지 않는다
  // 사실만 캐시한다: 읽은 퀘스트(a)만 JSON으로, 도전 페이지(b)는 저장하지 않는다
  expect(readdirSync(`${e.dir}/quests`)).toEqual(['a.json']);
});

test('받기: HTTP 403이면 멈추고, robots.txt가 막으면 요청하지 않는다', async () => {
  const forbidden = await fetchEftlib(['a'], env(fake({
    '/robots.txt': res(200, ''), '/sitemap/quest.xml': res(200, SITEMAP(['a'])), '/quest/detail/a': res(403, 'x'),
  })));
  expect(forbidden.pages.get('a')).toMatchObject({ state: 'unavailable', reason: 'HTTP 403' });
  expect(forbidden.access.stopped).toContain('HTTP 403');

  const seen: string[] = [];
  const blocked = await fetchEftlib(['a'], env(fake({ '/robots.txt': res(200, 'User-agent: *\nDisallow: /quest/\n') }, seen)));
  expect(blocked.access.robots).toBe('disallowed');
  expect(seen).toEqual(['https://eftlibrary.com/robots.txt']);
});

test('받기: 내용 없는 응답은 그 퀘스트만 가져올 수 없음, 연속 5쪽이면 멈춘다. 사이트맵에 없으면 not-found', async () => {
  const slugs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const routes: Record<string, ReturnType<typeof res>> = {
    '/robots.txt': res(200, ''), '/sitemap/quest.xml': res(200, SITEMAP(slugs)),
    '/quest/detail/a': res(200, QUEST(['woods'])), '/quest/detail/b': res(200, SHELL),
    '/quest/detail/c': res(200, QUEST(['reserve'])),
  };
  for (const s of ['d', 'e', 'f', 'g', 'h']) routes[`/quest/detail/${s}`] = res(200, SHELL);
  const r = await fetchEftlib([...slugs, 'zzz'], env(fake(routes)));
  expect(r.pages.get('c')).toEqual({ state: 'ok', slugs: ['reserve'] }); // b 한 쪽이 비어도 계속
  expect(r.pages.get('zzz')).toEqual({ state: 'not-found' });
  expect(r.access.stopped).toContain('연속 5쪽');
  expect(r.pages.get('g')).toMatchObject({ state: 'unavailable' });
});

test('받기: 캐시가 있으면 다시 요청하지 않는다', async () => {
  const seen: string[] = [];
  const e = env(fake({
    '/robots.txt': res(200, ''), '/sitemap/quest.xml': res(200, SITEMAP(['a'])), '/quest/detail/a': res(200, QUEST(['woods'])),
  }, seen));
  await fetchEftlib(['a'], e);
  seen.length = 0;
  const again = await fetchEftlib(['a'], { ...e, fetchImpl: fake({}, seen) });
  expect(seen).toEqual([]);
  expect(again.pages.get('a')).toEqual({ state: 'ok', slugs: ['woods'] });
  expect(again.access.cached).toBe(1);
});
