import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readBundle, translator, type RawBundle } from './build-quest-data.ts';
import { REGIONS } from './build-quest-regions.ts';
import { cachedApi, type WikiApi } from './build-wiki-guides.ts';

// 모든 퀘스트의 수행 맵을 위키 퀘스트 정보 상자(Infobox quest)의 location 필드에서 뽑고, tarkov.dev 맵과 대조한다.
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

export type Match = 'same' | 'differs' | 'wiki-missing' | 'fetch-failed';

// 위키 맵과 tarkov.dev 맵의 대조. 위키 쪽이 없으면(null) 값에 따라 wiki-missing/fetch-failed. 둘 다 순서 무관 집합 비교.
// 진영별 맵은 맵 id로 접어서 비교하고, 아레나는 맵이 아니라 비교에서 뺀다.
export function compareMaps(wikiMaps: string[], devMaps: string[], wiki: 'ok' | 'missing' | 'failed', hasUnknown = false): Match {
  if (wiki === 'failed') return 'fetch-failed';
  if (wiki === 'missing') return 'wiki-missing';
  const a = new Set(wikiMaps.filter((m) => m !== ARENA).map(baseMapId));
  const b = new Set(devMaps);
  return !hasUnknown && a.size === b.size && [...a].every((m) => b.has(m)) ? 'same' : 'differs';
}

// 위키 없음의 이유: 정보 상자는 있으나 location이 빔 / 상자를 못 찾음 / 페이지가 없음.
export type MissingReason = 'empty-field' | 'no-infobox' | 'no-page';

// 불일치의 이유: 위키에만 있는 맵 / tarkov.dev에만 있는 맵 / 양쪽 다름 / 아레나(맵 아님).
export type DiffKind = 'wiki-only' | 'dev-only' | 'both' | 'arena';

export type QuestLocation = {
  id: string; name: string; nameEn: string; trader: string; wikiTitle: string;
  wikiMaps: string[]; wikiRaw: string; devMaps: string[]; match: Match; missingReason?: MissingReason;
};

export function diffKind(q: Pick<QuestLocation, 'wikiMaps' | 'devMaps'>): DiffKind {
  if (q.wikiMaps.includes(ARENA)) return 'arena';
  const wiki = new Set(q.wikiMaps.map(baseMapId));
  const dev = new Set(q.devMaps);
  const onlyWiki = [...wiki].some((m) => !dev.has(m));
  const onlyDev = [...dev].some((m) => !wiki.has(m));
  return onlyWiki && !onlyDev ? 'wiki-only' : onlyDev && !onlyWiki ? 'dev-only' : 'both';
}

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

// 모든 퀘스트의 위치 기록. pages는 위키 페이지 제목(공백 표기) → 상태.
export function buildQuestLocations(raw: RawBundle, pages: Map<string, WikiPage>): QuestLocation[] {
  const tTask = translator(raw.tasks_ko, raw.tasks_en);
  const tTrader = translator(raw.traders_ko, raw.traders_en);
  const out: QuestLocation[] = [];
  for (const t of Object.values(raw.tasks.data.tasks)) {
    const wikiTitle = pageNameFromLink(t.wikiLink);
    const page = pages.get(wikiTitle) ?? { state: 'missing' as const };
    const location = page.state === 'ok' ? extractLocation(page.wikitext) : null;
    const parsed = location === null ? { maps: [], unknown: [] } : parseLocation(location);
    const devMaps = devMapsOf(raw, t).sort();
    const wikiMaps = [...parsed.maps].sort();
    const status = page.state === 'failed' ? 'failed' : location === null ? 'missing' : 'ok';
    const missingReason: MissingReason | undefined =
      status !== 'missing' ? undefined : page.state === 'ok' ? (hasQuestInfobox(page.wikitext) ? 'empty-field' : 'no-infobox') : 'no-page';
    const trader = raw.traders.data[t.trader];
    out.push({
      id: t.id,
      name: tTask(t.name),
      nameEn: raw.tasks_en.data[t.name] ?? t.name,
      trader: trader ? tTrader(trader.name) : t.trader,
      wikiTitle,
      // 모르는 값은 맵 id 뒤에 원문 그대로 붙인다.
      wikiMaps: [...wikiMaps, ...parsed.unknown],
      wikiRaw: location ?? '',
      devMaps,
      match: compareMaps(wikiMaps, devMaps, status, parsed.unknown.length > 0),
      ...(missingReason ? { missingReason } : {}),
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
// 진영별 맵은 "리저브(BEAR)"처럼 맵 이름에 진영을 붙인다.
const label = (id: string) => {
  if (id === ARENA) return ARENA_LABEL;
  const f = /^(.+)-(bear|usec)$/.exec(id);
  return f && LABELS[f[1]] ? `${LABELS[f[1]]}(${f[2].toUpperCase()})` : (LABELS[id] ?? id);
};
const isKnown = (id: string) => id === ARENA || label(id) !== id;
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const labels = (ids: string[]) => ids.map((m) => (isKnown(m) ? label(m) : `?${m}`)).join(', ') || '-';

const MISSING_TEXT: Record<MissingReason, string> = {
  'empty-field': '페이지에 위치 정보 없음(정보 상자 location이 빔)', 'no-infobox': '파싱 불가(퀘스트 정보 상자를 못 찾음)', 'no-page': '페이지 없음',
};
const DIFF_TEXT: Record<DiffKind, string> = {
  'wiki-only': '위키에만 있는 맵', 'dev-only': 'tarkov.dev에만 있는 맵', both: '양쪽 다름', arena: '아레나(맵 아님)',
};

export function renderDoc(quests: QuestLocation[], builtAt: string): string {
  const n = (m: Match) => quests.filter((q) => q.match === m).length;
  const unknownValues = [...new Set(quests.flatMap((q) => q.wikiMaps.filter((m) => !isKnown(m))))].sort();
  const row = (q: QuestLocation) =>
    `| ${cell(q.name)} | ${cell(q.nameEn)} | ${cell(q.trader)} | ${cell(labels(q.wikiMaps))} | ${cell(labels(q.devMaps))} |`;
  const table = (list: QuestLocation[], raw = false) =>
    list.length === 0
      ? '없음'
      : [
          `| 퀘스트 | 영어 이름 | 상인 | 위키 맵 | tarkov.dev 맵 |${raw ? ' 위키 원문 |' : ''}`,
          `|---|---|---|---|---|${raw ? '---|' : ''}`,
          ...list.map((q) => (raw ? `${row(q)} ${cell(q.wikiRaw)} |` : row(q))),
        ].join('\n');
  const byName = (a: QuestLocation, b: QuestLocation) => a.name.localeCompare(b.name, 'ko') || (a.id < b.id ? -1 : 1);
  const diff = quests.filter((q) => q.match === 'differs').sort(byName);
  const missing = quests.filter((q) => q.match === 'wiki-missing');
  const factionIds = [...new Set(quests.flatMap((q) => q.wikiMaps.filter((m) => /-(bear|usec)$/.test(m) && isKnown(m))))].sort();

  const lines = [
    '# 퀘스트별 수행 맵 (위키 기준)', '',
    `생성: ${builtAt} · \`npm run build:locations\`가 만든 표입니다(손으로 고치지 않습니다). 출처: [Escape from Tarkov Wiki](${WIKI}) (CC BY-SA), tarkov.dev.`, '',
    '## 요약', '',
    `- 퀘스트 ${quests.length}개`,
    `- 일치 ${n('same')} · 불일치 ${n('differs')} · 위키 없음 ${n('wiki-missing')} · 받기 실패 ${n('fetch-failed')}`,
    `- 불일치 이유: ${(Object.keys(DIFF_TEXT) as DiffKind[]).map((k) => `${DIFF_TEXT[k]} ${diff.filter((q) => diffKind(q) === k).length}`).join(' · ')}`,
    `- 위키 없음 이유: ${(Object.keys(MISSING_TEXT) as MissingReason[]).map((k) => `${MISSING_TEXT[k]} ${missing.filter((q) => q.missingReason === k).length}`).join(' · ')} (받기 실패는 위에 따로)`,
    `- 모르는 위치 값: ${unknownValues.length === 0 ? '없음' : unknownValues.map((v) => `\`${v}\``).join(', ')}`,
    '',
  ];
  for (const id of [...Object.keys(LABELS), ...factionIds]) {
    const list = quests.filter((q) => q.wikiMaps.includes(id)).sort(byName);
    lines.push(`## ${label(id)} (${list.length})`, '', table(list), '');
  }
  const arena = quests.filter((q) => q.wikiMaps.includes(ARENA)).sort(byName);
  lines.push(`## ${ARENA_LABEL} (${arena.length})`, '', table(arena), '');
  const noMap = quests.filter((q) => q.wikiMaps.every((m) => !isKnown(m)) && (q.match === 'wiki-missing' || q.match === 'fetch-failed' || q.wikiMaps.length > 0)).sort(byName);
  lines.push(`## 위키 맵을 알 수 없는 퀘스트 (${noMap.length})`, '', table(noMap), '');
  lines.push(`## 불일치 (${diff.length})`, '');
  for (const k of Object.keys(DIFF_TEXT) as DiffKind[]) {
    const list = diff.filter((q) => diffKind(q) === k);
    lines.push(`### ${DIFF_TEXT[k]} (${list.length})`, '');
    lines.push(table(list, true), '');
  }
  return lines.join('\n');
}

// --- 실행 ---

const OUT_JSON = 'public/data/quest-locations.json';
const OUT_DOC = 'docs/superpowers/specs/2026-11-16-quest-locations.md';

async function main(): Promise<void> {
  const raw = readBundle('data/raw/json');
  const api = cachedApi(process.argv.includes('--refresh'));
  const titles = [...new Set(Object.values(raw.tasks.data.tasks).map((t) => pageNameFromLink(t.wikiLink)))];
  const pages = new Map<string, WikiPage>();
  for (let i = 0; i < titles.length; i += BATCH) {
    for (const [k, v] of await fetchBatch(api, titles.slice(i, i + BATCH), (m) => console.warn(m))) pages.set(k, v);
  }
  const quests = buildQuestLocations(raw, pages);
  const builtAt = new Date().toISOString();
  mkdirSync(dirname(OUT_JSON), { recursive: true });
  writeFileSync(OUT_JSON, `${JSON.stringify({ builtAt, quests })}\n`);
  mkdirSync(dirname(OUT_DOC), { recursive: true });
  writeFileSync(OUT_DOC, renderDoc(quests, builtAt));

  const n = (m: Match) => quests.filter((q) => q.match === m).length;
  const unknown = [...new Set(quests.flatMap((q) => q.wikiMaps.filter((m) => !isKnown(m))))];
  const diff = quests.filter((q) => q.match === 'differs');
  const missing = quests.filter((q) => q.match === 'wiki-missing');
  console.log(`불일치 이유: ${(Object.keys(DIFF_TEXT) as DiffKind[]).map((k) => `${DIFF_TEXT[k]} ${diff.filter((q) => diffKind(q) === k).length}`).join(' · ')}`);
  console.log(`위키 없음 이유: ${(Object.keys(MISSING_TEXT) as MissingReason[]).map((k) => `${MISSING_TEXT[k]} ${missing.filter((q) => q.missingReason === k).length}`).join(' · ')}`);
  console.log(`퀘스트 ${quests.length} · 일치 ${n('same')} · 불일치 ${n('differs')} · 위키 없음 ${n('wiki-missing')} · 받기 실패 ${n('fetch-failed')}`);
  console.log(`모르는 위치 값 ${unknown.length}개: ${unknown.join(' | ') || '없음'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
