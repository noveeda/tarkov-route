import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { MapData } from '../src/data/types.ts';
import { QUEST_OBJECTIVE_OVERRIDES } from '../src/maps/quest-overrides.ts';
import { ROUTE_MAPS, type RouteMap } from '../src/maps/route-maps.ts';
import { buildMapData, NO_LOCATION_NOTE, readBundle, translator, type RawBundle } from './build-quest-data.ts';
import { buildQuestRegions } from './build-quest-regions.ts';
import { ANY, QUEST_LOCATIONS_PATH, REGIONS, mapIdOfNormalizedName, mapIdOfRegion, wikiQuestMaps, type QuestMaps } from './quest-maps.ts';
import { cachedApi, type WikiApi } from './build-wiki-guides.ts';
import { fetchEftlib, type EftlibAccess, type EftlibPage } from './eftlibrary.ts';

// 모든 퀘스트의 수행 맵을 세 출처로 대조하고, 위키 기준 수행 맵(questMaps, 설계 5.3-2)을 정한다.
// 출처: tarkov.dev, 위키(정보 상자 location + 본문 Objectives 절), EFT Library(맵 이름만, 대조 표시용으로만 쓰고 기준에 안 씀).
// 위키 원문은 신뢰하지 않는 데이터다. 값은 맵 id 표로만 바꾸고, 모르는 값은 원문 그대로 남겨 목록에 올린다.
// 실행: npm run build:locations [--refresh]. 위키 호출이 많아 build:data에는 넣지 않는다.

const WIKI = 'https://escapefromtarkov.fandom.com';
const BATCH = 20; // titles 묶음 크기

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

const NEGATION_RE = /\b(excluding|except|other than|not (?:on|in|at)|besides|apart from|outside of)\b/i;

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
    // 부정 문맥("excluding Factory", "except Customs", "not on Woods")의 맵은 빼는 맵이므로 넣지 않는다.
    // 같은 문장 조각(마침표·세미콜론·줄바꿈·괄호 뒤부터) 안에서 맵 앞에 부정어가 있으면 부정 문맥으로 본다.
    const before = t.slice(Math.max(0, m.index - 60), m.index).split(/[.;\n(]/).pop() ?? '';
    if (NEGATION_RE.test(before)) continue;
    const id = TEXT_ALIASES[m[1]];
    if (!maps.includes(id)) maps.push(id);
  }
  return maps.length === 0 ? { state: 'not-found' } : { state: 'ok', maps: maps.sort() };
}

// --- 위키 기준 수행 맵(설계 5.3-2) ---

// 위키 맵과 tarkov.dev 맵의 관계: 같음 / 포함(위키가 더 좁음) / 포함(위키가 더 넓음) / 겹침 / 완전히 다름 / 아무 지역 / 위키 없음(dev로 대신).
export type Relation = 'same' | 'wiki-narrower' | 'wiki-wider' | 'overlap' | 'disjoint' | 'any' | 'no-wiki';

const KNOWN_MAP_IDS = new Set(REGIONS.map((r) => mapIdOfRegion(r.key))); // 'any' 포함

// 위키 기준 맵: 정보 상자 location ∪ 본문 목표의 맵. 아레나·모르는 값은 뺀다.
// 진영별 맵(reserve-bear)은 퀘스트 진영을 보고 판정한다: 진영이 맞거나 진영 없는 퀘스트(Any)면 본 맵, 다르면 뺀다.
// 다른 진영 몫인 맵은 본문에 나와도 넣지 않는다(BEAR·USEC 퀘스트가 한 위키 쪽을 같이 써서 본문에 두 맵이 다 나온다).
export function wikiMapsOf(boxMaps: string[], textMaps: string[], faction: string): string[] {
  const otherFaction = new Set<string>();
  const out = new Set<string>();
  for (const m of boxMaps) {
    const f = FACTION.exec(m);
    if (f && faction !== 'Any' && f[2] !== faction.toLowerCase()) otherFaction.add(f[1]);
  }
  for (const m of [...boxMaps, ...textMaps]) {
    const id = FACTION.exec(m)?.[1] ?? m;
    if (KNOWN_MAP_IDS.has(id) && !otherFaction.has(id)) out.add(id);
  }
  return [...out].sort();
}

// 위키 맵(wiki)과 tarkov.dev 맵(dev)의 관계. 어느 쪽이든 아무 지역이면 'any'.
export function relate(wiki: string[], dev: string[]): Relation {
  if (wiki.length === 0) return 'no-wiki';
  if (wiki.includes(ANY) || dev.includes(ANY)) return 'any';
  const d = new Set(dev);
  const common = new Set(wiki.filter((m) => d.has(m))).size;
  const w = new Set(wiki).size;
  if (common === w && common === d.size) return 'same';
  if (common === w) return 'wiki-narrower';
  if (common === d.size) return 'wiki-wider';
  return common > 0 ? 'overlap' : 'disjoint';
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
  faction: string; // 'Any' | 'BEAR' | 'USEC'
  wikiMaps: string[]; // 위키 기준 맵(상자 ∪ 본문, 진영 판정 뒤). 없으면 빈 배열
  relation: Relation;
  questMaps: string[]; // 앱이 쓰는 수행 맵: 위키 맵, 위키에 없으면 tarkov.dev 맵
  questMapsSource: 'wiki' | 'dev';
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

// tarkov.dev 맵(task.map과 목표 맵) → 맵 id(변형 맵은 본 맵). 하나도 없으면 아무 지역.
function devMapsOf(raw: RawBundle, task: RawBundle['tasks']['data']['tasks'][string]): string[] {
  const keys = new Set<string>();
  for (const id of [...(task.map ? [task.map] : []), ...task.objectives.flatMap((o) => o.maps ?? [])]) {
    const map = raw.maps.data.maps[id];
    if (!map) throw new Error(`퀘스트 ${task.id}의 맵 ${id}이 maps.json에 없음`);
    const mapId = mapIdOfNormalizedName(map.normalizedName);
    if (!mapId) throw new Error(`지역 표(scripts/quest-maps.ts REGIONS)에 없는 맵: ${map.normalizedName} (${map.id})`);
    keys.add(mapId);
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

    // 위키 기준 맵 = 상자 ∪ 본문(진영 판정). 위키에 맵이 없으면 tarkov.dev 맵을 쓴다.
    const faction = t.factionName ?? 'Any';
    const wikiMaps = wikiMapsOf(wikiBoxMaps, wikiTextMaps, faction);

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
      faction,
      wikiMaps,
      relation: relate(wikiMaps, devMaps),
      questMaps: wikiMaps.length > 0 ? wikiMaps : devMaps,
      questMapsSource: wikiMaps.length > 0 ? 'wiki' : 'dev',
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
  ...Object.fromEntries(REGIONS.map((r) => [mapIdOfRegion(r.key), r.label])),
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
export const RELATION_TEXT: Record<Relation, string> = {
  same: '같음',
  'wiki-narrower': '포함(위키가 더 좁음)',
  'wiki-wider': '포함(위키가 더 넓음)',
  overlap: '겹침',
  disjoint: '완전히 다름',
  any: '아무 지역',
  'no-wiki': '위키 없음(dev로 대신)',
};
const RELATIONS = Object.keys(RELATION_TEXT) as Relation[];

export type EftlibRun = EftlibAccess | null;

// impact: "앱 반영 영향" 절의 줄들(renderImpact). 비면 절을 넣지 않는다.
export function renderDoc(quests: QuestLocation[], builtAt: string, access: EftlibRun, impact: string[] = []): string {
  const count = (f: (q: QuestLocation) => boolean) => quests.filter(f).length;
  const byName = (a: QuestLocation, b: QuestLocation) => a.name.localeCompare(b.name, 'ko') || (a.id < b.id ? -1 : 1);
  const unknownValues = [...new Set(quests.flatMap((q) => [...q.wikiBoxMaps, ...q.eftlibMaps].filter((m) => !isKnown(m))))].sort();
  const boxEmpty = quests.filter((q) => q.wikiBoxState === 'missing');
  const boxEmptyFilled = boxEmpty.filter((q) => q.wikiTextState === 'ok').length;
  const efOk = count((q) => q.eftlibState === 'ok');
  const efReasons = [...new Set(quests.filter((q) => q.eftlibState === 'unavailable').map((q) => q.eftlibReason ?? ''))];

  const factionText = (q: QuestLocation) => (q.faction === 'Any' ? '' : ` [${q.faction}]`);

  const row = (q: QuestLocation) =>
    `| ${cell(q.name)}${factionText(q)}${q.arena ? ' (아레나)' : ''} | ${cell(q.nameEn)} | ${cell(q.trader)} | ${cell(labels(q.devMaps))} | ${cell(labels(q.wikiBoxMaps))} | ${cell(labels(q.wikiTextMaps))} | ${q.eftlibState === 'ok' ? cell(labels(q.eftlibMaps)) : '가져오지 못함'} | ${RELATION_TEXT[q.relation]} | ${cell(labels(q.questMaps))}${q.questMapsSource === 'dev' ? ' (dev)' : ''} |`;
  const HEAD = [
    '| 퀘스트 | 영어 이름 | 상인 | tarkov.dev | 위키 상자 | 위키 본문 | EFT Library(대조만) | 관계 | 위키 기준 맵 |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  const table = (list: QuestLocation[]) => (list.length === 0 ? '없음' : [...HEAD, ...list.map(row)].join('\n'));

  const lines = [
    '# 퀘스트별 수행 맵 (위키 기준, 세 출처 대조)', '',
    `생성: ${builtAt} · \`npm run build:locations\`가 만든 표입니다(손으로 고치지 않습니다).`, '',
    '퀘스트 수행 맵은 위키를 기준으로 합니다(설계 5.3-2, 사용자 결정 2026-11-16): 위키 정보 상자 location ∪ 본문 목표의 맵이고, 위키에 맵이 없으면 tarkov.dev 맵입니다. "관계"는 위키 맵과 tarkov.dev 맵을 비교한 것입니다. EFT Library는 대조 표시로만 남기고 기준에 쓰지 않습니다.', '',
    '## 요약', '',
    `- 퀘스트 ${quests.length}개`,
    `- 관계: ${RELATIONS.map((r) => `${RELATION_TEXT[r]} ${count((q) => q.relation === r)}`).join(' · ')}`,
    `- 위키 기준 맵의 출처: 위키 ${count((q) => q.questMapsSource === 'wiki')} · tarkov.dev로 대신 ${count((q) => q.questMapsSource === 'dev')}`,
    `- 진영별 퀘스트(BEAR·USEC) ${count((q) => q.faction !== 'Any')}개: 위키의 진영별 맵(예: BEAR: 리저브)은 퀘스트 진영과 맞을 때만 그 퀘스트의 맵으로 씁니다`,
    `- 출처별 가져온 수: tarkov.dev ${quests.length} · 위키 상자 ${count((q) => q.wikiBoxState === 'ok')} · 위키 본문 ${count((q) => q.wikiTextState === 'ok')} · EFT Library ${efOk}`,
    `- 위키 상자가 빈 퀘스트 ${boxEmpty.length}개(${(Object.keys(MISSING_TEXT) as MissingReason[]).map((k) => `${MISSING_TEXT[k]} ${boxEmpty.filter((q) => q.missingReason === k).length}`).join(' · ')}) 중 본문 목표에서 맵을 찾은 것 ${boxEmptyFilled}개`,
    `- 위키 본문 결과: 찾음 ${count((q) => q.wikiTextState === 'ok')} · 맵 이름 없음(장소만 등) ${count((q) => q.wikiTextState === 'not-found')} · Objectives 절 없음 ${count((q) => q.wikiTextState === 'no-section')} · 페이지 없음·받기 실패 ${count((q) => q.wikiTextState === 'no-page' || q.wikiTextState === 'failed')}`,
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
    '- 주의: EFT Library는 하단에 "The automated data API is sourced from tarkov.dev"라고 밝힙니다. 그래서 EFT Library 맵이 tarkov.dev와 독립된 출처가 아닐 수 있습니다.',
    '',
  );

  if (impact.length > 0) lines.push(...impact, '');

  // 관계별 표(같음은 맵별 표에서 본다). 관계 판정은 위키 맵과 tarkov.dev 맵만 본다.
  for (const r of RELATIONS.filter((x) => x !== 'same')) {
    const list = quests.filter((q) => q.relation === r).sort(byName);
    lines.push(`## ${RELATION_TEXT[r]} (${list.length})`, '', table(list), '');
  }

  lines.push('## 맵별 퀘스트 (위키 기준 맵)', '', '"(dev)"는 위키에 맵이 없어 tarkov.dev 맵을 쓴 퀘스트입니다.', '');
  for (const id of Object.keys(LABELS)) {
    const list = quests.filter((q) => !q.arena && q.questMaps.includes(id)).sort(byName);
    lines.push(`### ${label(id)} (${list.length})`, '', table(list), '');
  }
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

// --- 앱 반영 영향: tarkov.dev 기준(이전)과 위키 기준(이후)의 맵별 퀘스트 데이터를 비교한다 ---

export type MapImpact = {
  mapId: string; label: string; before: number; after: number;
  added: Array<{ id: string; name: string }>; removed: Array<{ id: string; name: string }>;
  noLocationQuests: number; noLocationObjectives: number; droppedRouteObjectives: number;
  // 손 표(src/maps/quest-overrides.ts)로 위치를 정한 목표
  overridden: Array<{ questName: string; description: string; source: string; approximate: boolean }>;
  // 위키는 이 맵이라는데 tarkov.dev 목표가 모두 다른 맵에 있어 이 맵 목표가 0개인 퀘스트
  emptyQuests: Array<{ id: string; name: string; otherMapObjectives: number }>;
};
export type Impact = { maps: MapImpact[]; regions: Array<{ label: string; before: number; after: number }> };

// 루트 후보가 있는 목표(위치가 있고 걸어서 갈 수 있는 곳).
const routeIds = (data: MapData) =>
  new Set(data.quests.flatMap((q) => q.objectives.filter((o) => o.kind === 'route' && o.candidates.length > 0 && !o.noWalk).map((o) => o.id)));

export function appImpact(raw: RawBundle, questMaps: QuestMaps, maps: RouteMap[] = Object.values(ROUTE_MAPS)): Impact {
  const out: MapImpact[] = maps.map((route) => {
    const before = buildMapData(raw, { map: route, overrides: [] }); // 이전 = 손 표 없는 tarkov.dev 기준
    const after = buildMapData(raw, { map: route, questMaps });
    const beforeIds = new Set(before.quests.map((q) => q.id));
    const afterIds = new Set(after.quests.map((q) => q.id));
    const afterRoute = routeIds(after);
    const noLoc = after.quests.map((q) => q.objectives.filter((o) => o.noWalk === NO_LOCATION_NOTE).length);
    return {
      mapId: route.id,
      label: label(mapIdOfNormalizedName(route.id) ?? route.id),
      before: before.quests.length,
      after: after.quests.length,
      added: after.quests.filter((q) => !beforeIds.has(q.id)).map((q) => ({ id: q.id, name: q.name })),
      removed: before.quests.filter((q) => !afterIds.has(q.id)).map((q) => ({ id: q.id, name: q.name })),
      noLocationQuests: noLoc.filter((n) => n > 0).length,
      noLocationObjectives: noLoc.reduce((a, b) => a + b, 0),
      overridden: after.quests.flatMap((q) => q.objectives.flatMap((o) => {
        const v = QUEST_OBJECTIVE_OVERRIDES.find((x) => x.map === route.id && x.questId === q.id && x.objectiveId === o.id);
        return v ? [{ questName: q.name, description: o.description, source: v.source, approximate: v.approximate === true }] : [];
      })),
      droppedRouteObjectives: [...routeIds(before)].filter((id) => !afterRoute.has(id)).length,
      emptyQuests: after.quests.filter((q) => q.objectives.length === 0).map((q) => ({ id: q.id, name: q.name, otherMapObjectives: q.otherMapObjectives })),
    };
  });
  const before = buildQuestRegions(raw);
  const after = buildQuestRegions(raw, questMaps);
  const regions = before.regions.map((r, i) => ({ label: r.label, before: r.tasks.length, after: after.regions[i].tasks.length }));
  return { maps: out, regions };
}

export function renderImpact(impact: Impact, quests: QuestLocation[]): string[] {
  const byId = new Map(quests.map((q) => [q.id, q]));
  const why = (id: string) => {
    const q = byId.get(id);
    return q ? `${RELATION_TEXT[q.relation]}: 위키 ${labels(q.wikiMaps)} / tarkov.dev ${labels(q.devMaps)}` : '기록 없음';
  };
  const lines = [
    '## 앱 반영 영향', '',
    '루트를 짤 수 있는 맵마다 tarkov.dev 기준(이전)과 위키 기준(이후)으로 퀘스트 데이터(quests.json)를 만들어 비교한 결과입니다.',
    `"${NO_LOCATION_NOTE}"는 위키 맵인데 tarkov.dev 좌표가 그 맵에 없는 목표로, 루트 후보가 아닙니다. "루트 후보에서 빠진 목표"는 이전에 그 맵 루트 후보였는데 이후에는 아닌 목표입니다(퀘스트가 빠졌거나 목표가 다른 맵 목표가 됨).`, '',
    '"이 맵 목표 없음"은 위키는 이 맵이라고 하는데 tarkov.dev 목표가 모두 다른 맵에 있는 퀘스트입니다. 목록에는 나오지만 이 맵에서 할 목표가 0개(다른 맵 목표만)입니다.', '',
    '| 맵 | 퀘스트 수(이전 → 이후) | 새로 들어온 | 빠진 | 위치 정보 없음 목표가 생긴 퀘스트(목표 수) | 루트 후보에서 빠진 목표 | 이 맵 목표 없음 |',
    '|---|---|---|---|---|---|---|',
    ...impact.maps.map((m) =>
      `| ${m.label} | ${m.before} → ${m.after} | ${m.added.length} | ${m.removed.length} | ${m.noLocationQuests} (${m.noLocationObjectives}) | ${m.droppedRouteObjectives} | ${m.emptyQuests.length} |`),
    '',
  ];
  for (const m of impact.maps.filter((x) => x.added.length + x.removed.length + x.emptyQuests.length + x.overridden.length > 0)) {
    lines.push(`### ${m.label}`, '');
    for (const q of m.added) lines.push(`- 새로 들어옴: ${cell(q.name)} — ${why(q.id)}`);
    for (const q of m.removed) lines.push(`- 빠짐: ${cell(q.name)} — ${why(q.id)}`);
    for (const v of m.overridden) lines.push(`- 손 표로 위치 지정: ${cell(v.questName)} · ${cell(v.description)} — ${v.source}${v.approximate ? ', 근사 위치' : ''}`);
    for (const q of m.emptyQuests) lines.push(`- 이 맵 목표 없음: ${cell(q.name)} (다른 맵 목표 ${q.otherMapObjectives}개)`);
    lines.push('');
  }
  const changed = impact.regions.filter((r) => r.before !== r.after);
  lines.push(
    '### 지역 분류(퀘스트 목록의 지역별 퀘스트 수)', '',
    changed.length === 0 ? '- 바뀐 지역 없음' : changed.map((r) => `- ${r.label}: ${r.before} → ${r.after}`).join('\n'),
  );
  return lines;
}

// --- 실행 ---

const OUT_JSON = QUEST_LOCATIONS_PATH;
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
  const impact = appImpact(raw, wikiQuestMaps(quests));
  writeFileSync(OUT_DOC, renderDoc(quests, builtAt, ef.access, renderImpact(impact, quests)));

  const n = (f: (q: QuestLocation) => boolean) => quests.filter(f).length;
  const unknown = [...new Set(quests.flatMap((q) => [...q.wikiBoxMaps, ...q.eftlibMaps].filter((m) => !isKnown(m))))];
  console.log(`퀘스트 ${quests.length} · 위키 상자 ${n((q) => q.wikiBoxState === 'ok')} · 위키 본문 ${n((q) => q.wikiTextState === 'ok')} · EFT Library ${n((q) => q.eftlibState === 'ok')}`);
  console.log(`관계: ${RELATIONS.map((r) => `${RELATION_TEXT[r]} ${n((q) => q.relation === r)}`).join(' · ')}`);
  console.log(`EFT Library: robots ${ef.access.robots} · 요청 ${ef.access.requests} · 캐시 ${ef.access.cached} · 가져올 수 없음 ${n((q) => q.eftlibState === 'unavailable')}${ef.access.stopped ? ` · 멈춤: ${ef.access.stopped}` : ''}`);
  console.log(`모르는 값 ${unknown.length}개: ${unknown.join(' | ') || '없음'}`);
  for (const m of impact.maps) {
    console.log(`${m.label}: 퀘스트 ${m.before} → ${m.after} · 새로 ${m.added.length} · 빠짐 ${m.removed.length} · 위치 정보 없음 퀘스트 ${m.noLocationQuests}(목표 ${m.noLocationObjectives}) · 루트 후보에서 빠진 목표 ${m.droppedRouteObjectives} · 이 맵 목표 없음 ${m.emptyQuests.length}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
