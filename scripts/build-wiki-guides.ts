import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { GuideData, GuideImage, MapData, Quest, QuestGuide } from '../src/data/types.ts';
import { SHORELINE_GUIDE_OVERRIDES } from '../src/maps/shoreline-guides.ts';
import { mapFromArgs, outDir } from './map-arg.ts';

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

const MAP_NAMES = new Set([
  'customs', 'factory', 'ground zero', 'interchange', 'labyrinth', 'lighthouse', 'reserve', 'shoreline', 'streets of tarkov',
  'terminal', 'the lab', 'woods',
]);

// 여러 맵을 다루는 퀘스트는 Guide 안에 맵별 소제목(===[[Woods]]=== 등)이 있다.
// 그런 소제목이 있으면 첫 소제목 앞 문단과 이 맵(mapName, 소문자 위키 이름) 소제목 부분만 남긴다. 층·위치 같은 소제목은 건드리지 않는다.
function mapPart(section: string, mapName: string): string {
  const heads = [...section.matchAll(/^(={3,})\s*(.*?)\s*\1\s*$/gm)]
    .map((m) => ({ at: m.index, name: wikiTextToPlain(m[2]).toLowerCase() }))
    .filter((h) => MAP_NAMES.has(h.name));
  const shore = heads.findIndex((h) => h.name === mapName);
  if (shore < 0) return section;
  const next = heads[shore + 1]?.at ?? section.length;
  return section.slice(0, heads[0].at) + section.slice(heads[shore].at, next);
}

// Guide 섹션(==Guide==부터 다음 == 제목까지)의 설명 글과 갤러리.
export function parseGuideSection(wikitext: string, mapName = 'shoreline'): { text: string; gallery: Array<{ file: string; caption: string }> } {
  const start = /^==\s*Guide\s*==\s*$/im.exec(wikitext);
  if (!start) return { text: '', gallery: [] };
  const rest = wikitext.slice(start.index + start[0].length);
  const end = /^==[^=]/m.exec(rest);
  let section = mapPart(end ? rest.slice(0, end.index) : rest, mapName);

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
  localDir: string; // 직접 찍은 사진 폴더(public/guides/<맵>)
  warn: (msg: string) => void;
  mapId?: string; // 없으면 쇼어라인
  overrides?: Record<string, string[]>; // 미션 ↔ 위키 사진 수동 표. 없으면 쇼어라인 표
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

type ObjectiveImages = Record<string, { images: number[]; exact: boolean }>;

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];

const ordinalWord = (s: string): number | null => {
  const words: string[] = s.toLowerCase().match(/[a-z]+/g) ?? [];
  const k = ORDINALS.findIndex((w) => words.includes(w));
  return k >= 0 ? k + 1 : null;
};

// 미션 영어 설명의 서수("the fourth ambulance")나 번호("#4", "number 4").
function ordinalOf(description: string): number | null {
  const m = /(?:#|\bnumber\s+|\bno\.\s*)([1-9])\b/i.exec(description);
  return ordinalWord(description) ?? (m ? Number(m[1]) : null);
}

// 캡션의 번호("Ambulance 4 at …", "#4")나 서수("The first UN truck …").
// 숫자는 1~9 한 자리만 본다(206호, 2nd 같은 것은 제외).
function captionNumber(caption: string): number | null {
  const m = /(?:^|[^\w.])#?([1-9])(?![\w.])/.exec(caption);
  return m ? Number(m[1]) : ordinalWord(caption);
}

// 미션별 위키 사진 순번. 규칙을 순서대로 적용해 처음 맞는 것을 쓴다:
// 1) 수동 표, 2) 지도 사진을 뺀 사진 수 = route 미션 수면 순서대로, 3) 서수·번호 일치, 4) 대체(전체 사진, 지도 먼저).
// 수동 표는 파일 이름으로 적는다. 갤러리가 바뀌어 이름이 하나라도 없으면 경고하고 자동 규칙을 쓴다(엉뚱한 사진을 exact로 보이지 않게).
export function matchObjectiveImages(
  routeObjectives: Array<{ id: string; descriptionEn: string }>,
  images: GuideImage[],
  overrides: Record<string, string[]> = SHORELINE_GUIDE_OVERRIDES,
  warn: (msg: string) => void = () => {},
): ObjectiveImages {
  const photos = [...images.keys()].filter((i) => !images[i].isOverview);
  const overviews = [...images.keys()].filter((i) => images[i].isOverview);
  const all = [...overviews, ...photos];
  const sameCount = photos.length === routeObjectives.length;
  const out: ObjectiveImages = {};
  routeObjectives.forEach((o, k) => {
    const names = overrides[o.id];
    if (names && names.length > 0) {
      const manual = names.map((n) => images.findIndex((img) => img.file === n));
      const missing = names.filter((_, j) => manual[j] < 0);
      if (missing.length === 0) {
        out[o.id] = { images: manual, exact: true };
        return;
      }
      warn(`수동 표의 사진이 위키 갤러리에 없음, 자동 규칙 사용: ${o.id}: ${missing.join(', ')}`);
    }
    if (sameCount) {
      out[o.id] = { images: [photos[k]], exact: true };
      return;
    }
    const n = ordinalOf(o.descriptionEn);
    const hits = n === null ? [] : photos.filter((i) => captionNumber(images[i].caption) === n);
    out[o.id] = hits.length === 1 ? { images: hits, exact: true } : { images: all, exact: false };
  });
  return out;
}

// 직접 찍은 사진: <미션 id>-<n>.webp|png|jpg, n 오름차순.
function localImagesFor(files: string[], objectiveId: string, mapId: string): GuideImage[] {
  const re = /^(.+)-(\d+)\.(webp|png|jpg)$/i;
  return files
    .map((f) => ({ f, m: re.exec(f) }))
    .filter((x) => x.m !== null && x.m[1] === objectiveId)
    .sort((a, b) => Number(a.m![2]) - Number(b.m![2]))
    .map(({ f }) => ({ source: 'local', file: f, thumb: `/guides/${mapId}/${f}`, width: 0, height: 0, caption: '', isOverview: false }));
}

type PageResult = { title: string; text: string; images: GuideImage[] } | null;

// 퀘스트 위키 페이지 하나: 받기 → Guide 섹션 → 썸네일. 없거나 실패하면 경고하고 null.
async function fetchQuestPage(api: WikiApi, q: Quest, warn: (msg: string) => void, mapName: string): Promise<PageResult> {
  const page = pageNameFromLink(q.wikiLink);
  let json: { parse?: { title: string; wikitext: string }; error?: { code: string } };
  try {
    json = (await api({ action: 'parse', page, prop: 'wikitext', redirects: '1' })) as typeof json;
  } catch (err) {
    warn(`위키 받기 실패, 건너뜀: ${q.name} (${page}): ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
  if (!json.parse) {
    warn(`위키 페이지 없음, 건너뜀: ${q.name} (${page}): ${json.error?.code ?? '알 수 없는 응답'}`);
    return null;
  }
  const { text, gallery } = parseGuideSection(json.parse.wikitext, mapName);
  let thumbs = new Map<string, { thumb: string; width: number; height: number }>();
  if (gallery.length > 0) {
    try {
      thumbs = await fetchThumbs(api, gallery.map((g) => g.file));
    } catch (err) {
      warn(`썸네일 받기 실패: ${q.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const images: GuideImage[] = [];
  for (const g of gallery) {
    const t = thumbs.get(g.file);
    if (!t) {
      warn(`썸네일 없음, 뺌: ${q.name} · ${g.file}`);
      continue;
    }
    images.push({ source: 'wiki', file: g.file, ...t, caption: g.caption, isOverview: isOverviewCaption(g.caption) });
  }
  return { title: json.parse.title, text, images };
}

export async function buildGuideData({
  quests, en, api, localDir, warn, mapId = 'shoreline', overrides = SHORELINE_GUIDE_OVERRIDES,
}: BuildInput): Promise<GuideData> {
  const mapName = mapId.replace(/-/g, ' ');
  const localFiles = existsSync(localDir) ? readdirSync(localDir) : [];
  const guides: Record<string, QuestGuide> = {};
  const objectiveImages: ObjectiveImages = {};
  for (const q of quests) {
    const routeObjectives = q.objectives.filter((o) => o.kind === 'route');
    if (routeObjectives.length === 0) continue;
    const page = await fetchQuestPage(api, q, warn, mapName);
    // 위키 사진 뒤에 직접 찍은 사진을 붙인다(위키 순번이 수동 표와 맞도록 위키 사진이 앞).
    const images = page ? [...page.images] : [];
    const wiki = page
      ? matchObjectiveImages(
          routeObjectives.map((o) => ({ id: o.id, descriptionEn: en.get(o.id) ?? '' })),
          page.images,
          overrides,
          warn,
        )
      : {};
    for (const o of routeObjectives) {
      const local = localImagesFor(localFiles, o.id, mapId);
      const localIdx = local.map((img) => images.push(img) - 1);
      const w = wiki[o.id];
      // 직접 찍은 사진 뒤에는 정확히 짝지은 위키 사진만 붙인다. 대체(퀘스트 전체 사진)를 붙이면 남의 미션 사진이 exact로 보인다.
      if (localIdx.length > 0) objectiveImages[o.id] = { images: [...localIdx, ...(w?.exact ? w.images : [])], exact: true };
      else if (w) objectiveImages[o.id] = w;
    }
    if (!page && images.length === 0) continue;
    guides[q.id] = {
      taskId: q.id,
      pageTitle: page?.title ?? '',
      pageUrl: page ? pageUrlOf(page.title) : '',
      text: page?.text ?? '',
      images,
    };
  }
  return { builtAt: new Date().toISOString(), quests: guides, objectiveImages };
}

// --- 실행 ---

const RAW_DIR = 'data/raw/wiki';
const TASK_DIR = 'data/raw/json';
// 맵별 미션 ↔ 위키 사진 수동 표.
const GUIDE_OVERRIDES: Record<string, Record<string, string[]>> = { shoreline: SHORELINE_GUIDE_OVERRIDES };
const MIN_INTERVAL_MS = 1100; // 초당 1회 이하

// 캐시해도 되는 응답: 정상 응답과 없는 페이지(missingtitle). ratelimited·maxlag 같은 일시적 오류는 다음 빌드에 다시 받는다.
export function isCacheable(json: unknown): boolean {
  const error = (json as { error?: { code?: string } }).error;
  return !error || error.code === 'missingtitle';
}

// 캐시를 먼저 보고, 없으면(또는 --refresh) 초당 1회 이하로 받는다.
export function cachedApi(refresh: boolean): WikiApi {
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
    if (isCacheable(json)) {
      mkdirSync(RAW_DIR, { recursive: true });
      writeFileSync(path, body);
    }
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
  const map = mapFromArgs(process.argv);
  const OUT_PATH = `${outDir(map)}/guides.json`;
  const data = JSON.parse(readFileSync(`${outDir(map)}/quests.json`, 'utf8')) as MapData;
  const guides = await buildGuideData({
    quests: data.quests, en: englishDescriptions(), api: cachedApi(process.argv.includes('--refresh')),
    localDir: `public/guides/${map.id}`, warn: (m) => console.warn(m), mapId: map.id, overrides: GUIDE_OVERRIDES[map.id] ?? {},
  });
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(guides)}\n`);

  const target = data.quests.filter((q) => q.objectives.some((o) => o.kind === 'route')).length;
  const qg = Object.values(guides.quests);
  const marks = Object.values(guides.objectiveImages);
  console.log(`대상 퀘스트 ${target}개 중 위키 페이지 찾음 ${qg.filter((g) => g.pageUrl).length}개`);
  console.log(`사진 ${qg.reduce((n, g) => n + g.images.length, 0)}장 (직접 촬영 ${qg.reduce((n, g) => n + g.images.filter((i) => i.source === 'local').length, 0)}장)`);
  console.log(`미션 ${marks.length}개: 정확 ${marks.filter((m) => m.exact).length}, 대체 ${marks.filter((m) => !m.exact).length}`);
  // 대체로 끝난 미션: 수동 표(src/maps/shoreline-guides.ts)로 보정할 대상.
  for (const q of data.quests) {
    for (const o of q.objectives) {
      const m = guides.objectiveImages[o.id];
      if (m && !m.exact) console.log(`  대체: ${q.name} · ${o.description} (${o.id}, 사진 ${m.images.length}장)`);
    }
  }
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
