import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { GuideData, GuideImage, MapData, Quest, QuestGuide } from '../src/data/types.ts';

// 위키(escapefromtarkov.fandom.com) 퀘스트 페이지의 Guide 섹션에서 설명 글과 갤러리 사진을 뽑아 guides.json을 만든다.
// 위키 원문은 신뢰하지 않는 데이터다. 글은 일반 텍스트로 바꾸고, 사진은 위키 CDN 주소만 저장한다(내려받지 않음).

const WIKI = 'https://escapefromtarkov.fandom.com';
const API_URL = `${WIKI}/api.php`;
const CDN = 'https://static.wikia.nocookie.net/';
const USER_AGENT = 'tarkov-route/0.3 (personal quest-route tool)';
const MAX_TEXT = 1200;

// 위키 API 호출. 인자는 쿼리 문자열 값(format 등은 호출하는 쪽이 붙인다).
export type WikiApi = (params: Record<string, string>) => Promise<unknown>;

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '', gt: '', '#39': "'" };

// 위키 마크업 → 일반 텍스트. 결과에는 꺾쇠(<, >)가 남지 않는다.
export function wikiTextToPlain(s: string): string {
  let t = s.replace(/<!--[\s\S]*?-->/g, '');
  // 틀은 중첩될 수 있으므로 안쪽부터 지운다.
  for (let prev = ''; prev !== t; ) {
    prev = t;
    t = t.replace(/\{\{[^{}]*\}\}/g, '');
  }
  t = t
    .replace(/\[\[(?:File|Image|Category):[^[\]]*(?:\[\[[^\]]*\]\][^[\]]*)*\]\]/gi, '')
    .replace(/\[\[[a-z]{2,3}(?:-[a-z]+)?:[^\]]*\]\]/g, '') // 다른 언어 위키 링크([[cs:…]])
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\/\/[^\s\]]+\s+([^\]]*)\]/g, '$1')
    .replace(/\[https?:\/\/[^\]]*\]/g, '')
    .replace(/'{2,}/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#39|[a-z]+);/g, (m, name: string) => ENTITIES[name] ?? m)
    .replace(/[<>]/g, '')
    .replace(/^\s*={2,}\s*(.*?)\s*={2,}\s*$/gm, '$1')
    .replace(/^[*#]+\s*/gm, '- ');
  return t
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// 표({| … |})를 줄 단위로 걷어 낸다. 표 안의 표도 함께 버린다.
function stripTables(s: string): string {
  let depth = 0;
  const out: string[] = [];
  for (const line of s.split('\n')) {
    const l = line.trim();
    if (l.startsWith('{|')) depth++;
    else if (depth > 0 && l.startsWith('|}')) depth--;
    else if (depth === 0) out.push(line);
  }
  return out.join('\n');
}

export const isOverviewCaption = (caption: string) => /\b(map|marked|locations?)\b/i.test(caption);

// 갤러리 한 줄: "File:이름|캡션" (앞의 File:은 없을 수도 있고, alt= 같은 옵션이 끼어 있을 수 있다).
function galleryLine(line: string): { file: string; caption: string } | null {
  const parts = line.trim().split('|');
  const file = normalizeFileName(parts[0].replace(/^(?:File|Image):/i, ''));
  if (!file) return null;
  const captionParts = parts.slice(1).filter((p) => !/^\s*(alt|link|class|page|lang)\s*=/i.test(p));
  return { file, caption: wikiTextToPlain(captionParts.join('|')) };
}

// 위키 파일 이름 표기: 밑줄은 공백, 첫 글자는 대문자.
function normalizeFileName(s: string): string {
  const t = s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Guide 섹션(==Guide==부터 다음 == 제목까지)의 설명 글과 갤러리.
export function parseGuideSection(wikitext: string): { text: string; gallery: Array<{ file: string; caption: string }> } {
  const start = /^==\s*Guide\s*==\s*$/im.exec(wikitext);
  if (!start) return { text: '', gallery: [] };
  const rest = wikitext.slice(start.index + start[0].length);
  const end = /^==[^=]/m.exec(rest);
  let section = end ? rest.slice(0, end.index) : rest;

  const gallery: Array<{ file: string; caption: string }> = [];
  section = section.replace(/<gallery[^>]*>([\s\S]*?)<\/gallery>/gi, (_, body: string) => {
    for (const line of body.split('\n')) {
      if (!line.trim()) continue;
      const g = galleryLine(line);
      if (g) gallery.push(g);
    }
    return '';
  });
  let text = wikiTextToPlain(stripTables(section));
  if (text.length > MAX_TEXT) text = `${text.slice(0, MAX_TEXT - 1).trimEnd()}…`;
  return { text, gallery };
}

type ImageInfoPage = {
  title: string; missing?: boolean;
  imageinfo?: Array<{ thumburl?: string; thumbwidth?: number; thumbheight?: number }>;
};

// imageinfo 응답 → 파일 이름(File: 뺀 표기) → 썸네일. 위키 CDN 주소가 아니면 버린다.
export function parseImageInfo(json: unknown): Map<string, { thumb: string; width: number; height: number }> {
  const out = new Map<string, { thumb: string; width: number; height: number }>();
  const pages = (json as { query?: { pages?: ImageInfoPage[] } }).query?.pages ?? [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (p.missing || !info?.thumburl || !info.thumburl.startsWith(CDN)) continue;
    out.set(normalizeFileName(p.title.replace(/^File:/, '')), {
      thumb: info.thumburl, width: info.thumbwidth ?? 0, height: info.thumbheight ?? 0,
    });
  }
  return out;
}

const pageNameFromLink = (wikiLink: string) => {
  const last = wikiLink.split('/').filter(Boolean).pop() ?? '';
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

const pageUrlOf = (title: string) => `${WIKI}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

export type BuildInput = {
  quests: Quest[];
  en: Map<string, string>; // 미션 id → 영어 설명(tasks_en)
  api: WikiApi;
  localDir: string; // 직접 찍은 사진 폴더(public/guides/shoreline)
  warn: (msg: string) => void;
};

async function fetchThumbs(api: WikiApi, files: string[]): Promise<Map<string, { thumb: string; width: number; height: number }>> {
  const out = new Map<string, { thumb: string; width: number; height: number }>();
  for (let i = 0; i < files.length; i += 50) {
    const batch = files.slice(i, i + 50);
    const json = await api({
      action: 'query', prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '480', titles: batch.map((f) => `File:${f}`).join('|'),
    });
    for (const [k, v] of parseImageInfo(json)) out.set(k, v);
  }
  return out;
}

export async function buildGuideData({ quests, api, warn }: BuildInput): Promise<GuideData> {
  const guides: Record<string, QuestGuide> = {};
  const objectiveImages: GuideData['objectiveImages'] = {};
  for (const q of quests) {
    const routeObjectives = q.objectives.filter((o) => o.kind === 'route');
    if (routeObjectives.length === 0) continue;
    const page = pageNameFromLink(q.wikiLink);
    let json: { parse?: { title: string; wikitext: string }; error?: { code: string; info?: string } };
    try {
      json = (await api({ action: 'parse', page, prop: 'wikitext', redirects: '1' })) as typeof json;
    } catch (err) {
      warn(`위키 받기 실패, 건너뜀: ${q.name} (${page}): ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (!json.parse) {
      warn(`위키 페이지 없음, 건너뜀: ${q.name} (${page}): ${json.error?.code ?? '알 수 없는 응답'}`);
      continue;
    }
    const { text, gallery } = parseGuideSection(json.parse.wikitext);
    const thumbs = gallery.length > 0 ? await fetchThumbs(api, gallery.map((g) => g.file)) : new Map();
    const images: GuideImage[] = [];
    for (const g of gallery) {
      const t = thumbs.get(g.file);
      if (!t) {
        warn(`썸네일 없음, 뺌: ${q.name} · ${g.file}`);
        continue;
      }
      images.push({ source: 'wiki', file: g.file, ...t, caption: g.caption, isOverview: isOverviewCaption(g.caption) });
    }
    guides[q.id] = { taskId: q.id, pageTitle: json.parse.title, pageUrl: pageUrlOf(json.parse.title), text, images };
    const all = [...images.keys()].sort((a, b) => Number(images[b].isOverview) - Number(images[a].isOverview));
    for (const o of routeObjectives) objectiveImages[o.id] = { images: all, exact: false };
  }
  return { builtAt: new Date().toISOString(), quests: guides, objectiveImages };
}

// --- 실행 ---

const RAW_DIR = 'data/raw/wiki';
const QUESTS_PATH = 'public/data/shoreline/quests.json';
const TASK_DIR = 'data/raw/json';
const LOCAL_DIR = 'public/guides/shoreline';
const OUT_PATH = 'public/data/shoreline/guides.json';
const MIN_INTERVAL_MS = 1100; // 초당 1회 이하

// 캐시를 먼저 보고, 없으면(또는 --refresh) 초당 1회 이하로 받는다.
function cachedApi(refresh: boolean): WikiApi {
  let last = 0;
  return async (params) => {
    const query = new URLSearchParams({ ...params, format: 'json', formatversion: '2' }).toString();
    const key = `${params.action}-${createHash('sha1').update(query).digest('hex').slice(0, 16)}`;
    const path = `${RAW_DIR}/${key}.json`;
    if (!refresh && existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
    const wait = last + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(`${API_URL}?${query}`, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    const json = JSON.parse(body);
    mkdirSync(RAW_DIR, { recursive: true });
    writeFileSync(path, body);
    return json;
  };
}

// 미션 id → 영어 설명. tasks.json의 설명은 번역 키이고, tasks_en이 영어 문장이다.
function englishDescriptions(): Map<string, string> {
  const tasks = JSON.parse(readFileSync(`${TASK_DIR}/tasks.json`, 'utf8')) as {
    data: { tasks: Record<string, { objectives: Array<{ id: string; description: string }> }> };
  };
  const en = (JSON.parse(readFileSync(`${TASK_DIR}/tasks_en.json`, 'utf8')) as { data: Record<string, string> }).data;
  const out = new Map<string, string>();
  for (const t of Object.values(tasks.data.tasks)) for (const o of t.objectives) out.set(o.id, en[o.description] ?? o.description);
  return out;
}

async function main(): Promise<void> {
  const start = performance.now();
  const data = JSON.parse(readFileSync(QUESTS_PATH, 'utf8')) as MapData;
  const guides = await buildGuideData({
    quests: data.quests, en: englishDescriptions(), api: cachedApi(process.argv.includes('--refresh')), localDir: LOCAL_DIR,
    warn: (m) => console.warn(m),
  });
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(guides)}\n`);

  const target = data.quests.filter((q) => q.objectives.some((o) => o.kind === 'route')).length;
  const qg = Object.values(guides.quests);
  const marks = Object.values(guides.objectiveImages);
  console.log(`대상 퀘스트 ${target}개 중 위키 페이지 찾음 ${qg.filter((g) => g.pageUrl).length}개`);
  console.log(`사진 ${qg.reduce((n, g) => n + g.images.length, 0)}장 (직접 촬영 ${qg.reduce((n, g) => n + g.images.filter((i) => i.source === 'local').length, 0)}장)`);
  console.log(`미션 ${marks.length}개: 정확 ${marks.filter((m) => m.exact).length}, 대체 ${marks.filter((m) => !m.exact).length}`);
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
