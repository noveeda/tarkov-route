import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readBundle, translator, type RawBundle } from './build-quest-data.ts';
import { REGIONS } from './build-quest-regions.ts';
import { cachedApi, type WikiApi } from './build-wiki-guides.ts';
import { fetchEftlib, type EftlibAccess, type EftlibPage } from './eftlibrary.ts';

// 모든 퀘스트의 수행 맵을 세 출처로 교차 검증한다: tarkov.dev, 위키(정보 상자 location + 본문 Objectives 절), EFT Library(맵 이름만).
// 위키 원문은 신뢰하지 않는 데이터다. 값은 맵 id 표로만 바꾸고, 모르는 값은 원문 그대로 남겨 목록에 올린다.
// 실행: npm run build:locations [--refresh]. 위키 호출이 많아 build:data에는 넣지 않는다.

const WIKI = 'https://escapefromtarkov.fandom.com';
const BATCH = 20; // titles 묶음 크기
const ANY = 'any';

// 위키 맵 이름(소문자) → 우리 맵 id.
const MAP_IDS: Record<string, string> = {
  customs: 'customs',
  woods: 'woods',
  shoreline: 'shoreline',
  interchange: 'interchange',
  reserve: 'reserve',
  lighthouse: 'lighthouse',
  'streets of tarkov': 'streets-of-tarkov',
  streets: 'streets-of-tarkov',
  factory: 'factory',
  'ground zero': 'ground-zero',
  'the lab': 'the-lab',
  lab: 'the-lab',
  labs: 'the-lab',
  terminal: 'terminal',
  labyrinth: 'labyrinth',
  'the labyrinth': 'labyrinth',
  icebreaker: 'icebreaker',
};
const ANY_NAMES = new Set(['any', 'any location', 'any map', 'any locations', 'all', 'all maps', 'all locations']);

// 맵이 아닌 위키 위치 값. 맵 목록에 넣지 않고 따로 표시한다.
export const ARENA = 'arena';

// 진영별 맵은 '<맵 id>-bear' / '<맵 id>-usec'. 대조할 때는 진영을 뗀 맵 id로 본다.
const FACTION = /^(.+)-(bear|usec)$/;
export const baseMapId = (id: string): string => FACTION.exec(id)?.[1] ?? id;

// 맵 이름 하나 → id. 아무 지역이면 'any', 아레나면 'arena', "BEAR: Reserve" 같은 진영별 맵이면 'reserve-bear', 모르면 null.
export function mapNameToId(name: string): string | null {
  const key = name.trim().replace(/_/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  if (ANY_NAMES.has(key)) return ANY;
  if (key === ARENA) return ARENA;
  const faction = /^(bear|usec)\s*:\s*(.+)$/.exec(key);
  if (faction) {
    const base = MAP_IDS[faction[2].trim()];
    return base ? `${base}-${faction[1]}` : null;
  }
  return MAP_IDS[key] ?? null;
}

// {{Infobox quest …}} 상자의 본문(바깥 {{ }} 안쪽). 틀 이름은 대소문자·공백 무시. 없으면 null.
function infoboxBody(wikitext: string): string | null {
  const start = /\{\{\s*Infobox[ _]quest\b/i.exec(wikitext);
  if (!start) return null;
  let depth = 0;
  for (let i = start.index; i < wikitext.length; i++) {
    if (wikitext.startsWith('{{', i)) { depth++; i++; }
    else if (wikitext.startsWith('}}', i)) {
      depth--; i++;
      if (depth === 0) return wikitext.slice(start.index + 2, i - 1);
    }
  }
  return null;
}

// 상자 본문을 최상위 '|'로 나눠 필드(이름 소문자 → 값)로 만든다. [[ ]]·{{ }} 안의 '|'는 나누지 않는다.
function infoboxFields(body: string): Map<string, string> {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '[[' || two === '{{') { depth++; cur += two; i++; }
    else if (two === ']]' || two === '}}') { depth--; cur += two; i++; }
    else if (body[i] === '|' && depth === 0) { parts.push(cur); cur = ''; }
    else cur += body[i];
  }
  parts.push(cur);
  const fields = new Map<string, string>();
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq < 0) continue;
    fields.set(p.slice(0, eq).trim().toLowerCase(), p.slice(eq + 1).trim());
  }
  return fields;
}

// 위키텍스트에 퀘스트 정보 상자가 있는지.
export const hasQuestInfobox = (wikitext: string): boolean => infoboxBody(wikitext) !== null;

// 위키텍스트 → 정보 상자의 location 값(원문, 앞뒤 공백만 뺌). 상자나 필드가 없거나 비었으면 null.
export function extractLocation(wikitext: string): string | null {
  const body = infoboxBody(wikitext);
  if (body === null) return null;
  const v = infoboxFields(body).get('location');
  return v ? v : null;
}

// location 원문 → 맵 id 목록(중복 없이, 나온 순서)과 모르는 값. 링크는 대상 이름으로, 쉼표·<br>·줄바꿈·'/'·and로 나뉜 값을 각각 본다.
export function parseLocation(raw: string): { maps: string[]; unknown: string[] } {
  const text = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, ',')
    .replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/'{2,}/g, '');
  const maps: string[] = [];
  const unknown: string[] = [];
  for (const piece of text.split(/[,\n/;&]|\band\b/i)) {
    const name = piece.trim();
    if (!name) continue;
    // "Factory (night)" 같은 괄호 설명은 맵 이름만 본다. 그래도 모르면 원문 그대로 남긴다.
    const id = mapNameToId(name) ?? mapNameToId(name.replace(/\([^)]*\)/g, ''));
    const list = id ? maps : unknown;
    const item = id ?? name;
    if (!list.includes(item)) list.push(item);
  }
  return { maps, unknown };
}


// --- 위키 본문 목표(Objectives 절)에서 맵 이름 찾기 ---

// 본문에 나오는 맵 이름(대소문자 구분) → 맵 id. 장소 이름(Sawmill 등)은 맵으로 추정하지 않으므로 넣지 않는다.
const TEXT_ALIASES: Record<string, string> = {
  Customs: 'customs',
  Woods: 'woods',
  Shoreline: 'shoreline',
  Interchange: 'interchange',
  Reserve: 'reserve',
  Lighthouse: 'lighthouse',
  "Lightkeeper's island": 'lighthouse',
  "Lightkeeper's Island": 'lighthouse',
  'Streets of Tarkov': 'streets-of-tarkov',
  Streets: 'streets-of-tarkov',
  Factory: 'factory',
  'Ground Zero': 'ground-zero',
  'Ground zero': 'ground-zero',
  'The Lab': 'the-lab',
  Labs: 'the-lab',
  Terminal: 'terminal',
  Labyrinth: 'labyrinth',
  'The Labyrinth': 'labyrinth',
  Icebreaker: 'icebreaker',
};
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TEXT_ALIAS_RE = new RegExp(
  `(?<![\\w-])(${Object.keys(TEXT_ALIASES).sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![\\w-])`, 'g',
);

// 위키텍스트에서 Objectives 절의 원문. 같거나 높은 단계 제목이 나오면 끝. 절이 없으면 null.
export function objectivesSection(wikitext: string): string | null {
  const lines = wikitext.split('\n');
  let level = 0;
  const out: string[] = [];
  for (const line of lines) {
    const h = /^(={2,6})\s*(.*?)\s*\1\s*$/.exec(line.trim());
    if (h) {
      if (level === 0) {
        if (/^objectives?$/i.test(h[2])) level = h[1].length;
        continue;
      }
      if (h[1].length <= level) break;
    }
    if (level > 0) out.push(line);
  }
  return level === 0 ? null : out.join('\n');
}

export type TextMaps = { state: 'ok'; maps: string[] } | { state: 'not-found' } | { state: 'no-section' };

// Objectives 절 문장에서 맵 이름 찾기. 링크는 대상 전체가 맵 이름일 때만 인정한다
// ([[Customs]]은 맵, [[Military checkpoint key|Customs military checkpoint key]]는 열쇠). 장소 이름만 있으면 못 찾음.
export function parseObjectiveMaps(wikitext: string): TextMaps {
  const section = objectivesSection(wikitext);
  if (section === null) return { state: 'no-section' };
  let t = section.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>/gi, '');
  for (let prev = ''; prev !== t; ) {
    prev = t;
    t = t.replace(/\{\{[^{}]*\}\}/g, '');
  }
  t = t
    .replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, (_m, target: string) => {
      const name = target.trim().replace(/_/g, ' ');
      return TEXT_ALIASES[name] ? ` ${name} ` : ' ';
    })
    .replace(/<[^>]*>/g, ' ');
  const maps: string[] = [];
  for (const m of t.matchAll(TEXT_ALIAS_RE)) {
    const id = TEXT_ALIASES[m[1]];
    if (!maps.includes(id)) maps.push(id);
  }
  return maps.length === 0 ? { state: 'not-found' } : { state: 'ok', maps: maps.sort() };
}

// --- 세 출처 대조 ---

// 등급: 모두 같음 / 다수 일치(2:1) / 모두 다름 / 출처 하나뿐.
export type Grade = 'all-same' | 'majority' | 'all-differ' | 'single';
export type SourceName = 'dev' | 'wiki' | 'eftlib';
export type Verdict = { grade: Grade; recommended: string[]; agree: SourceName[] };

// 대조 키: 진영을 뗀 맵 집합(아레나 제외). 진영별 맵(reserve-bear)은 같은 맵(reserve)으로 보고 같다고 판정한다.
const keyOf = (maps: string[]): string => [...new Set(maps.filter((m) => m !== ARENA).map(baseMapId))].sort().join(',');

// 출처별 맵 집합(가져오지 못했으면 null)로 등급과 추천 맵을 정한다. 다수결이며 우선순위는 두지 않는다:
// 모두 다르면 추천 맵 없음(빈 목록), 출처가 하나뿐이면 그 값을 그대로 쓴다.
// 추천 맵의 진영 표시(리저브 BEAR 등)는 어느 출처에든 있으면 붙인다.
export function gradeSources(src: Record<SourceName, string[] | null>): Verdict {
  const present = (Object.keys(src) as SourceName[]).filter((k) => src[k] !== null);
  const groups = new Map<string, SourceName[]>();
  for (const k of present) {
    const key = keyOf(src[k]!);
    groups.set(key, [...(groups.get(key) ?? []), k]);
  }
  const all = present.flatMap((k) => src[k]!).filter((m) => m !== ARENA);
  const withFaction = (maps: string[]) => maps.map((m) => all.find((x) => baseMapId(x) === m && x !== m) ?? m);
  const best = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const recommend = (key: string) => withFaction(key === '' ? [] : key.split(','));
  if (present.length === 1) return { grade: 'single', recommended: recommend(best[0]), agree: best[1] };
  if (groups.size === 1) return { grade: 'all-same', recommended: recommend(best[0]), agree: best[1] };
  if (best[1].length >= 2) return { grade: 'majority', recommended: recommend(best[0]), agree: best[1] };
  return { grade: 'all-differ', recommended: [], agree: [] };
}

// 위키 상자 location이 비었을 때의 이유: 정보 상자는 있으나 location이 빔 / 상자를 못 찾음 / 페이지가 없음.
export type MissingReason = 'empty-field' | 'no-infobox' | 'no-page';
export type WikiBoxState = 'ok' | 'missing' | 'failed';
export type WikiTextState = 'ok' | 'not-found' | 'no-section' | 'no-page' | 'failed';
// EFT Library: 맵을 읽음 / 가져올 수 없음(이유는 eftlibReason) / 사이트에 이 퀘스트 없음.
export type EftlibState = 'ok' | 'unavailable' | 'not-listed';

export type QuestLocation = {
  id: string; name: string; nameEn: string; trader: string; wikiTitle: string;
  devMaps: string[];
  wikiBoxMaps: string[]; wikiRaw: string; wikiBoxState: WikiBoxState; missingReason?: MissingReason;
  wikiTextMaps: string[]; wikiTextState: WikiTextState;
  eftlibMaps: string[]; eftlibState: EftlibState; eftlibReason?: string;
  arena: boolean;
  grade: Grade; recommendedMaps: string[];
};

// 위키 페이지 상태: 위키텍스트('ok'로 받음) / 페이지 없음 / 받기 실패.
export type WikiPage = { state: 'ok'; wikitext: string } | { state: 'missing' } | { state: 'failed' };

const pageNameFromLink = (wikiLink: string) => {
  const last = wikiLink.split('/').filter(Boolean).pop() ?? '';
  try {
    return decodeURIComponent(last).replace(/_/g, ' ');
  } catch {
    return last.replace(/_/g, ' ');
  }
};

// tarkov.dev 맵 id → 우리 맵 id. build-quest-regions의 지역 표(REGIONS)를 그대로 쓴다(같은 규칙).
const REGION_TO_ID: Record<string, string> = { lab: 'the-lab', streets: 'streets-of-tarkov' };

function devMapsOf(raw: RawBundle, task: RawBundle['tasks']['data']['tasks'][string]): string[] {
  const regionByName = new Map(REGIONS.flatMap((r) => r.normalizedNames.map((n) => [n, r.key] as const)));
  const regionByMapId = new Map<string, string>();
  for (const map of Object.values(raw.maps.data.maps)) {
    const key = regionByName.get(map.normalizedName);
    if (!key) throw new Error(`지역 표(scripts/build-quest-regions.ts REGIONS)에 없는 맵: ${map.normalizedName} (${map.id})`);
    regionByMapId.set(map.id, key);
  }
  const keys = new Set<string>();
  for (const id of [...(task.map ? [task.map] : []), ...task.objectives.flatMap((o) => o.maps ?? [])]) {
    const key = regionByMapId.get(id);
    if (!key) throw new Error(`퀘스트 ${task.id}의 맵 ${id}이 maps.json에 없음`);
    keys.add(REGION_TO_ID[key] ?? key);
  }
  return keys.size === 0 ? [ANY] : [...keys];
}

// EFT Library slug(맵 링크 이름) → 맵 id. 모르는 값은 원문 그대로 남긴다.
// 맵 변형(밤·감염 공장, 그라운드 제로 21레벨 이상·튜토리얼, 어두운·감염 연구소)은 본 맵으로 본다.
const EFTLIB_VARIANTS: Record<string, string> = {
  'night-factory': 'factory', 'infected-factory': 'factory', 'ground-zero-21': 'ground-zero', 'ground-zero-tutorial': 'ground-zero', 'the-lab-dark': 'the-lab', 'infected-lab': 'the-lab',
};
const eftlibMapId = (slug: string): string => mapNameToId((EFTLIB_VARIANTS[slug] ?? slug).replace(/-/g, ' ')) ?? slug;

// 우리 퀘스트 → EFT Library 퀘스트 slug. 같은 normalizedName, 없으면 진영 꼬리표(-bear/-usec)를 뗀 이름. 사이트맵에 없으면 null.
export function eftlibSlugFor(normalizedName: string, listed: Set<string>): string | null {
  for (const c of [normalizedName, normalizedName.replace(/-(bear|usec)$/, '')]) if (listed.has(c)) return c;
  return null;
}

// 모든 퀘스트의 위치 기록. pages는 위키 페이지 제목(공백 표기) → 상태, eftlib는 퀘스트 id → EFT Library 페이지 사실(없으면 가져오지 않음).
export function buildQuestLocations(raw: RawBundle, pages: Map<string, WikiPage>, eftlib?: Map<string, EftlibPage>): QuestLocation[] {
  const tTask = translator(raw.tasks_ko, raw.tasks_en);
  const tTrader = translator(raw.traders_ko, raw.traders_en);
  const out: QuestLocation[] = [];
  for (const t of Object.values(raw.tasks.data.tasks)) {
    const wikiTitle = pageNameFromLink(t.wikiLink);
    const page = pages.get(wikiTitle) ?? { state: 'missing' as const };
    const location = page.state === 'ok' ? extractLocation(page.wikitext) : null;
    const parsed = location === null ? { maps: [], unknown: [] } : parseLocation(location);
    const devMaps = devMapsOf(raw, t).sort();
    const wikiBoxMaps = [...[...parsed.maps].sort(), ...parsed.unknown]; // 모르는 값은 맵 id 뒤에 원문 그대로
    const wikiBoxState: WikiBoxState = page.state === 'failed' ? 'failed' : location === null ? 'missing' : 'ok';
    const missingReason: MissingReason | undefined =
      wikiBoxState !== 'missing' ? undefined : page.state === 'ok' ? (hasQuestInfobox(page.wikitext) ? 'empty-field' : 'no-infobox') : 'no-page';

    const text = page.state === 'ok' ? parseObjectiveMaps(page.wikitext) : null;
    const wikiTextState: WikiTextState = text ? text.state : page.state === 'failed' ? 'failed' : 'no-page';
    const wikiTextMaps = text?.state === 'ok' ? text.maps : [];

    const ef = eftlib?.get(t.id);
    const eftlibState: EftlibState = ef?.state === 'ok' ? 'ok' : ef?.state === 'not-found' ? 'not-listed' : 'unavailable';
    const eftlibMaps = ef?.state === 'ok' ? (ef.slugs.length === 0 ? [ANY] : [...new Set(ef.slugs.map(eftlibMapId))].sort()) : [];
    const eftlibReason = ef?.state === 'unavailable' ? ef.reason : ef ? undefined : '가져오지 않음';

    // 위키 쪽 표: 상자 값이 있으면 상자, 없으면 본문. 아레나만 있는 상자는 맵이 없는 것으로 본다.
    const boxVote = wikiBoxState === 'ok' ? wikiBoxMaps.filter((m) => m !== ARENA) : [];
    const wikiVote = boxVote.length > 0 ? boxVote : wikiTextState === 'ok' ? wikiTextMaps : null;
    const verdict = gradeSources({ dev: devMaps, wiki: wikiVote, eftlib: eftlibState === 'ok' ? eftlibMaps : null });

    const trader = raw.traders.data[t.trader];
    out.push({
      id: t.id,
      name: tTask(t.name),
      nameEn: raw.tasks_en.data[t.name] ?? t.name,
      trader: trader ? tTrader(trader.name) : t.trader,
      wikiTitle,
      devMaps,
      wikiBoxMaps,
      wikiRaw: location ?? '',
      wikiBoxState,
      ...(missingReason ? { missingReason } : {}),
      wikiTextMaps,
      wikiTextState,
      eftlibMaps,
      eftlibState,
      ...(eftlibReason ? { eftlibReason } : {}),
      arena: wikiBoxMaps.includes(ARENA),
      grade: verdict.grade,
      recommendedMaps: verdict.recommended,
    });
  }
  return out;
}


// --- 위키에서 받기 ---

type QueryPage = { title: string; missing?: boolean; revisions?: Array<{ slots?: { main?: { content?: string } } }> };
type QueryResponse = {
  query?: { normalized?: Array<{ from: string; to: string }>; redirects?: Array<{ from: string; to: string }>; pages?: QueryPage[] };
  error?: { code: string };
};

// 제목 묶음 하나를 받아 제목(요청 표기) → 페이지 상태로. 요청이 실패하면 묶음 전체를 failed로 기록하고 넘어간다.
export async function fetchBatch(api: WikiApi, titles: string[], warn: (msg: string) => void): Promise<Map<string, WikiPage>> {
  const out = new Map<string, WikiPage>();
  let json: QueryResponse;
  try {
    json = (await api({
      action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: titles.join('|'),
    })) as QueryResponse;
  } catch (err) {
    warn(`위키 받기 실패(묶음 ${titles.length}쪽): ${err instanceof Error ? err.message : String(err)}`);
    for (const t of titles) out.set(t, { state: 'failed' });
    return out;
  }
  if (json.error || !json.query?.pages) {
    warn(`위키 응답 오류(묶음 ${titles.length}쪽): ${json.error?.code ?? '알 수 없는 응답'}`);
    for (const t of titles) out.set(t, { state: 'failed' });
    return out;
  }
  const byTitle = new Map(json.query.pages.map((p) => [p.title, p]));
  const follow = (title: string) => {
    let t = json.query!.normalized?.find((n) => n.from === title)?.to ?? title;
    for (let i = 0; i < 5; i++) {
      const next = json.query!.redirects?.find((r) => r.from === t)?.to;
      if (!next) break;
      t = next;
    }
    return t;
  };
  for (const t of titles) {
    const p = byTitle.get(follow(t));
    const content = p?.revisions?.[0]?.slots?.main?.content;
    out.set(t, !p || p.missing || content === undefined ? { state: 'missing' } : { state: 'ok', wikitext: content });
  }
  return out;
}

// --- 결과 문서 ---

const LABELS: Record<string, string> = {
  ...Object.fromEntries(REGIONS.map((r) => [REGION_TO_ID[r.key] ?? r.key, r.label])),
};
const ARENA_LABEL = '아레나(맵 아님)';
const ANY_LABEL = '아무 지역';
// 진영별 맵은 "리저브(BEAR)"처럼 맵 이름에 진영을 붙인다.
const label = (id: string) => {
  if (id === ARENA) return ARENA_LABEL;
  if (id === ANY) return ANY_LABEL;
  const f = /^(.+)-(bear|usec)$/.exec(id);
  return f && LABELS[f[1]] ? `${LABELS[f[1]]}(${f[2].toUpperCase()})` : (LABELS[id] ?? id);
};
const isKnown = (id: string) => id === ARENA || id === ANY || label(id) !== id;
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const labels = (ids: string[]) => ids.map((m) => (isKnown(m) ? label(m) : `?${m}`)).join(', ') || '-';

const MISSING_TEXT: Record<MissingReason, string> = {
  'empty-field': '정보 상자 location이 빔', 'no-infobox': '퀘스트 정보 상자를 못 찾음', 'no-page': '페이지 없음',
};
const GRADE_TEXT: Record<Grade, string> = { 'all-same': '모두 같음', majority: '다수 일치(2:1)', 'all-differ': '모두 다름', single: '출처 하나뿐' };
const GRADES = Object.keys(GRADE_TEXT) as Grade[];

export type EftlibRun = EftlibAccess | null;

export function renderDoc(quests: QuestLocation[], builtAt: string, access: EftlibRun): string {
  const count = (f: (q: QuestLocation) => boolean) => quests.filter(f).length;
  const byName = (a: QuestLocation, b: QuestLocation) => a.name.localeCompare(b.name, 'ko') || (a.id < b.id ? -1 : 1);
  const unknownValues = [...new Set(quests.flatMap((q) => [...q.wikiBoxMaps, ...q.eftlibMaps].filter((m) => !isKnown(m))))].sort();
  const boxEmpty = quests.filter((q) => q.wikiBoxState === 'missing');
  const boxEmptyFilled = boxEmpty.filter((q) => q.wikiTextState === 'ok').length;
  const efOk = count((q) => q.eftlibState === 'ok');
  const efReasons = [...new Set(quests.filter((q) => q.eftlibState === 'unavailable').map((q) => q.eftlibReason ?? ''))];

  const row = (q: QuestLocation) =>
    `| ${cell(q.name)}${q.arena ? ' (아레나)' : ''} | ${cell(q.nameEn)} | ${cell(q.trader)} | ${cell(labels(q.devMaps))} | ${cell(labels(q.wikiBoxMaps))} | ${cell(labels(q.wikiTextMaps))} | ${q.eftlibState === 'ok' ? cell(labels(q.eftlibMaps)) : '가져오지 못함'} | ${cell(labels(q.recommendedMaps))} |`;
  const HEAD = ['| 퀘스트 | 영어 이름 | 상인 | tarkov.dev | 위키 상자 | 위키 본문 | EFT Library | 추천 맵 |', '|---|---|---|---|---|---|---|---|'];
  const table = (list: QuestLocation[]) => (list.length === 0 ? '없음' : [...HEAD, ...list.map(row)].join('\n'));

  const lines = [
    '# 퀘스트별 수행 맵 (세 출처 교차 검증)', '',
    `생성: ${builtAt} · \`npm run build:locations\`가 만든 표입니다(손으로 고치지 않습니다).`, '',
    '## 요약', '',
    `- 퀘스트 ${quests.length}개`,
    `- 출처별 가져온 수: tarkov.dev ${quests.length} · 위키 상자 ${count((q) => q.wikiBoxState === 'ok')} · 위키 본문 ${count((q) => q.wikiTextState === 'ok')} · EFT Library ${efOk}`,
    `- 위키 상자가 빈 퀘스트 ${boxEmpty.length}개(${(Object.keys(MISSING_TEXT) as MissingReason[]).map((k) => `${MISSING_TEXT[k]} ${boxEmpty.filter((q) => q.missingReason === k).length}`).join(' · ')}) 중 본문 목표에서 맵을 찾은 것 ${boxEmptyFilled}개`,
    `- 위키 본문 결과: 찾음 ${count((q) => q.wikiTextState === 'ok')} · 맵 이름 없음(장소만 등) ${count((q) => q.wikiTextState === 'not-found')} · Objectives 절 없음 ${count((q) => q.wikiTextState === 'no-section')} · 페이지 없음·받기 실패 ${count((q) => q.wikiTextState === 'no-page' || q.wikiTextState === 'failed')}`,
    `- 등급: ${GRADES.map((g) => `${GRADE_TEXT[g]} ${count((q) => q.grade === g)}`).join(' · ')}`,
    `- 아레나 퀘스트 ${count((q) => q.arena)}개는 맵 표에서 빼고 따로 표시`,
    `- 모르는 값: ${unknownValues.length === 0 ? '없음' : unknownValues.map((v) => `\`${v}\``).join(', ')}`,
    '',
    '### EFT Library 접근 결과', '',
  ];
  if (access === null) lines.push('- 이번 실행에서는 EFT Library를 요청하지 않았습니다.');
  else {
    lines.push(
      `- robots.txt: ${access.robots === 'allowed' ? '퀘스트 페이지 접근 허용(Disallow 없음)' : access.robots === 'disallowed' ? '접근 막힘' : '받지 못함'}`,
      `- 이번 실행 요청 ${access.requests}회 · 캐시(data/raw/eftlibrary, 맵 이름만) 사용 ${access.cached}개. 요청은 모두 요청 사이 1초 이상, 정직한 User-Agent, 평범한 GET만 썼습니다.`,
      `- 맵을 읽은 퀘스트 ${efOk}개 · 사이트에 없는 퀘스트 ${count((q) => q.eftlibState === 'not-listed')}개 · 가져올 수 없음 ${count((q) => q.eftlibState === 'unavailable')}개${efReasons.length > 0 ? `: ${efReasons.join(' / ')}` : ''}`,
    );
    if (access.stopped) lines.push(`- 중간에 멈춘 이유: ${access.stopped}`);
  }
  lines.push(
    '- 주의: EFT Library는 하단에 "The automated data API is sourced from tarkov.dev"라고 밝힙니다. 그래서 EFT Library 맵이 tarkov.dev와 독립된 출처가 아닐 수 있고, 둘이 같다고 해서 교차 검증이 두 배로 강해지지는 않습니다.',
    '- 아레나·진영 처리: 진영별 맵(리저브 BEAR, 등대 USEC)은 진영을 떼고 같은 맵으로 비교하되, 어느 출처든 진영 표시가 있으면 추천 맵에 붙입니다.',
    '',
  );

  for (const g of ['all-differ', 'majority'] as Grade[]) {
    const list = quests.filter((q) => q.grade === g).sort(byName);
    lines.push(`## ${GRADE_TEXT[g]} (${list.length})`, '');
    if (g === 'all-differ') lines.push('모두 다르면 다수결이 없어 추천 맵을 정하지 않습니다.', '');
    lines.push(table(list), '');
  }

  const mapIds = [
    ...Object.keys(LABELS),
    ...[...new Set(quests.flatMap((q) => q.recommendedMaps.filter((m) => /-(bear|usec)$/.test(m) && isKnown(m))))].sort(),
    ANY,
  ];
  lines.push('## 맵별 퀘스트 (추천 맵 기준)', '');
  for (const id of mapIds) {
    const list = quests.filter((q) => !q.arena && q.recommendedMaps.includes(id)).sort(byName);
    lines.push(`### ${label(id)} (${list.length})`, '', table(list), '');
  }
  const none = quests.filter((q) => !q.arena && q.recommendedMaps.length === 0);
  lines.push(`### 추천 맵 없음 (${none.length})`, '', '모두 다름으로 판정된 퀘스트입니다. 위 "모두 다름" 표를 보세요.', '');
  const arena = quests.filter((q) => q.arena).sort(byName);
  lines.push(`## ${ARENA_LABEL} (${arena.length})`, '', table(arena), '');

  lines.push(
    '## 출처 표기', '',
    `- [Escape from Tarkov Wiki](${WIKI}) — 퀘스트 정보 상자 location과 본문 Objectives 절의 맵 이름 (CC BY-SA)`,
    '- [tarkov.dev](https://tarkov.dev) — 퀘스트·목표의 맵 데이터',
    '- [EFT Library](https://eftlibrary.com) — 퀘스트별 맵 이름만 사실 확인에 사용했고, 글·그림 등 내용은 저장하거나 쓰지 않았습니다(CC BY-NC-ND).',
    '',
  );
  return lines.join('\n');
}

// --- 실행 ---

const OUT_JSON = 'public/data/quest-locations.json';
const OUT_DOC = 'docs/superpowers/specs/2026-11-16-quest-locations.md';

async function main(): Promise<void> {
  const raw = readBundle('data/raw/json');
  const refresh = process.argv.includes('--refresh');
  const api = cachedApi(refresh);
  const tasks = Object.values(raw.tasks.data.tasks);
  const titles = [...new Set(tasks.map((t) => pageNameFromLink(t.wikiLink)))];
  const pages = new Map<string, WikiPage>();
  for (let i = 0; i < titles.length; i += BATCH) {
    for (const [k, v] of await fetchBatch(api, titles.slice(i, i + BATCH), (m) => console.warn(m))) pages.set(k, v);
  }

  const ef = await fetchEftlib((listed) => tasks.map((t) => eftlibSlugFor(t.normalizedName, listed)).filter((s): s is string => s !== null), { refresh });
  const eftlib = new Map<string, EftlibPage>();
  for (const t of tasks) {
    const slug = eftlibSlugFor(t.normalizedName, ef.listed);
    eftlib.set(t.id, slug ? (ef.pages.get(slug) ?? { state: 'unavailable', reason: ef.access.stopped ?? '가져오지 못함' }) : { state: 'not-found' });
  }
  if (ef.access.stopped && ef.access.robots !== 'allowed') for (const t of tasks) eftlib.set(t.id, { state: 'unavailable', reason: ef.access.stopped });

  const quests = buildQuestLocations(raw, pages, eftlib);
  const builtAt = new Date().toISOString();
  mkdirSync(dirname(OUT_JSON), { recursive: true });
  writeFileSync(OUT_JSON, `${JSON.stringify({ builtAt, eftlib: ef.access, quests })}\n`);
  mkdirSync(dirname(OUT_DOC), { recursive: true });
  writeFileSync(OUT_DOC, renderDoc(quests, builtAt, ef.access));

  const n = (f: (q: QuestLocation) => boolean) => quests.filter(f).length;
  const unknown = [...new Set(quests.flatMap((q) => [...q.wikiBoxMaps, ...q.eftlibMaps].filter((m) => !isKnown(m))))];
  console.log(`퀘스트 ${quests.length} · 위키 상자 ${n((q) => q.wikiBoxState === 'ok')} · 위키 본문 ${n((q) => q.wikiTextState === 'ok')} · EFT Library ${n((q) => q.eftlibState === 'ok')}`);
  console.log(`등급: ${GRADES.map((g) => `${GRADE_TEXT[g]} ${n((q) => q.grade === g)}`).join(' · ')}`);
  console.log(`EFT Library: robots ${ef.access.robots} · 요청 ${ef.access.requests} · 캐시 ${ef.access.cached} · 가져올 수 없음 ${n((q) => q.eftlibState === 'unavailable')}${ef.access.stopped ? ` · 멈춤: ${ef.access.stopped}` : ''}`);
  console.log(`모르는 값 ${unknown.length}개: ${unknown.join(' | ') || '없음'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
