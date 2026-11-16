import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// EFT Library(eftlibrary.com)에서 퀘스트별 맵 이름(사실)만 뽑는다. 글·그림은 저장하지 않는다(CC BY-NC-ND).
// 접근 규칙: robots.txt를 지키고, 정직한 User-Agent로 평범한 GET만 하며, 요청 사이에 1초 이상 쉰다.
// 봇 검사·도전 페이지가 나오거나 서버 응답에 퀘스트 정보가 없으면 우회하지 않고 "가져올 수 없음"으로 기록한 뒤 멈춘다.

export const EFTLIB = 'https://eftlibrary.com';
export const EFTLIB_USER_AGENT = 'tarkov-route/0.3 (personal quest-route tool)';
export const EFTLIB_DELAY_MS = 1200;
export const EFTLIB_DIR = 'data/raw/eftlibrary';
const MAX_NO_DATA = 5; // 퀘스트 정보 없는 응답이 이만큼 연속이면 사이트가 가져올 수 없는 것으로 보고 멈춘다

// 한 퀘스트 페이지에서 얻은 사실. slugs는 페이지의 맵 링크 이름(/map-of-tarkov/<slug>).
export type EftlibPage =
  | { state: 'ok'; slugs: string[] }
  | { state: 'unavailable'; reason: string; block?: boolean } // block: 봇 검사·차단이라 더 요청하지 않음
  | { state: 'not-found' };

// robots.txt에서 '*' 그룹 규칙만 본다(가장 긴 일치 규칙이 이기고, Allow가 같은 길이면 Allow).
export function robotsAllows(robots: string, path: string): boolean {
  let inStar = false;
  let prevWasAgent = false; // 연속한 User-agent 줄은 한 그룹
  const rules: Array<{ allow: boolean; prefix: string }> = [];
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      inStar = (prevWasAgent && inStar) || m[2] === '*';
      prevWasAgent = true;
      continue;
    }
    prevWasAgent = false;
    if ((key === 'allow' || key === 'disallow') && inStar && m[2] !== '') rules.push({ allow: key === 'allow', prefix: m[2] });
  }
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    if (path.startsWith(r.prefix) && (!best || r.prefix.length > best.len || (r.prefix.length === best.len && r.allow))) {
      best = { allow: r.allow, len: r.prefix.length };
    }
  }
  return best ? best.allow : true;
}

const CHALLENGE = /just a moment|cf-chl|challenge-platform|cf-browser-verification|attention required|captcha|verify you are human|enable javascript and cookies/i;

// 서버가 준 HTML → 퀘스트 페이지 사실. 도전 페이지이거나 목표 구역이 없으면 unavailable.
export function parseQuestPage(html: string): EftlibPage {
  const start = html.search(/<h2[^>]*>\s*목표\s*<\/h2>/);
  if (start < 0) {
    const block = CHALLENGE.test(html);
    return { state: 'unavailable', reason: block ? '봇 검사·도전 페이지가 나옴' : '서버 응답에 퀘스트 정보가 없음(스크립트로만 그려짐)', block };
  }
  const rest = html.slice(start + 1);
  const next = rest.search(/<h2[\s>]/);
  const section = next < 0 ? rest : rest.slice(0, next);
  const slugs: string[] = [];
  for (const m of section.matchAll(/href="\/map-of-tarkov\/([a-z0-9-]+)"/g)) if (!slugs.includes(m[1])) slugs.push(m[1]);
  return { state: 'ok', slugs };
}

export type EftlibFetch = (url: string, init: { headers: Record<string, string> }) => Promise<{
  status: number; text: () => Promise<string>; headers: { get: (name: string) => string | null };
}>;

export type EftlibAccess = {
  robots: 'allowed' | 'disallowed' | 'unreachable';
  requests: number; // 실제로 보낸 요청 수(캐시는 제외)
  cached: number;
  stopped?: string; // 중간에 멈춘 이유
};

type Env = { fetchImpl?: EftlibFetch; sleep?: (ms: number) => Promise<void>; delayMs?: number; dir?: string; refresh?: boolean };

const quote = (s: string) => s.replace(/[^a-z0-9-]/g, '');

// slug → 사실. 퀘스트 목록은 사이트맵(robots.txt가 알려 준 것)으로 받아 있는 것만 요청한다.
export async function fetchEftlib(
  wanted: string[] | ((listed: Set<string>) => string[]), env: Env = {},
): Promise<{ pages: Map<string, EftlibPage>; access: EftlibAccess; listed: Set<string> }> {
  const fetchImpl = env.fetchImpl ?? ((fetch as unknown) as EftlibFetch);
  const sleep = env.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const delayMs = env.delayMs ?? EFTLIB_DELAY_MS;
  const dir = env.dir ?? EFTLIB_DIR;
  const headers = { 'User-Agent': EFTLIB_USER_AGENT };
  const access: EftlibAccess = { robots: 'unreachable', requests: 0, cached: 0 };
  const pages = new Map<string, EftlibPage>();
  const listed = new Set<string>();
  mkdirSync(`${dir}/quests`, { recursive: true });

  let last = 0;
  const get = async (url: string) => {
    const wait = last + delayMs - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    access.requests++;
    return fetchImpl(url, { headers });
  };
  const stop = (why: string) => { access.stopped = why; };
  let noData = 0; // 퀘스트 정보가 없는 응답이 연속으로 나온 수

  // 1) robots.txt
  let robots = '';
  const robotsPath = `${dir}/robots.txt`;
  if (!env.refresh && existsSync(robotsPath)) robots = readFileSync(robotsPath, 'utf8');
  else {
    try {
      const res = await get(`${EFTLIB}/robots.txt`);
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      robots = await res.text();
      writeFileSync(robotsPath, robots);
    } catch (err) {
      stop(`robots.txt를 받지 못함: ${err instanceof Error ? err.message : String(err)}`);
      return { pages, access, listed };
    }
  }
  access.robots = robotsAllows(robots, '/quest/') && robotsAllows(robots, '/sitemap/quest.xml') ? 'allowed' : 'disallowed';
  if (access.robots === 'disallowed') {
    stop('robots.txt가 퀘스트 페이지 접근을 막음');
    return { pages, access, listed };
  }

  // 2) 사이트맵(퀘스트 slug 목록)
  const sitemapPath = `${dir}/quest-sitemap.xml`;
  let sitemap = '';
  if (!env.refresh && existsSync(sitemapPath)) sitemap = readFileSync(sitemapPath, 'utf8');
  else {
    try {
      const res = await get(`${EFTLIB}/sitemap/quest.xml`);
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      sitemap = await res.text();
      writeFileSync(sitemapPath, sitemap);
    } catch (err) {
      stop(`퀘스트 사이트맵을 받지 못함: ${err instanceof Error ? err.message : String(err)}`);
      return { pages, access, listed };
    }
  }
  for (const m of sitemap.matchAll(/\/quest\/detail\/([a-z0-9-]+)<\/loc>/g)) listed.add(m[1]);

  // 3) 퀘스트 페이지. 사실만 slug별 작은 JSON으로 캐시한다(HTML은 저장하지 않음).
  for (const slug of [...new Set(typeof wanted === 'function' ? wanted(listed) : wanted)].map(quote)) {
    if (!listed.has(slug)) { pages.set(slug, { state: 'not-found' }); continue; }
    const cachePath = `${dir}/quests/${slug}.json`;
    if (!env.refresh && existsSync(cachePath)) {
      pages.set(slug, (JSON.parse(readFileSync(cachePath, 'utf8')) as { page: EftlibPage }).page);
      access.cached++;
      continue;
    }
    if (access.stopped) { pages.set(slug, { state: 'unavailable', reason: access.stopped }); continue; }
    let page: EftlibPage;
    try {
      const res = await get(`${EFTLIB}/quest/detail/${slug}`);
      if (res.status === 404) page = { state: 'not-found' };
      else if (res.status !== 200 || res.headers.get('cf-mitigated')) {
        page = { state: 'unavailable', reason: res.headers.get('cf-mitigated') ? '봇 검사·도전 페이지가 나옴' : `HTTP ${res.status}`, block: true };
        stop(`${page.reason} (${slug})`);
      } else {
        page = parseQuestPage(await res.text());
        noData = page.state === 'unavailable' ? noData + 1 : 0;
        if (page.state === 'unavailable' && page.block) stop(`${page.reason} (${slug})`);
        else if (noData >= MAX_NO_DATA) stop(`연속 ${noData}쪽에 퀘스트 정보가 없음: ${page.state === 'unavailable' ? page.reason : ''}`);
      }
    } catch (err) {
      page = { state: 'unavailable', reason: `요청 실패: ${err instanceof Error ? err.message : String(err)}`, block: true };
      stop(`${page.reason} (${slug})`);
    }
    pages.set(slug, page);
    if (!(page.state === 'unavailable' && page.block)) writeFileSync(cachePath, `${JSON.stringify({ slug, fetchedAt: new Date().toISOString(), page })}\n`);
  }
  return { pages, access, listed };
}
