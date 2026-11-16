import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Compare, Floor, MapData, Objective, Poi, PoiKind, Quest, Transit } from '../src/data/types.ts';
import { gameToSvg } from '../src/engine/coords.ts';
import type { FloorsMeta } from '../src/engine/layered.ts';
import type { RouteMap } from '../src/maps/route-maps.ts';
import { QUEST_OBJECTIVE_OVERRIDES, type ObjectiveOverride } from '../src/maps/quest-overrides.ts';
import { SHORELINE_ROUTE_MAP } from '../src/maps/shoreline.ts';
import { mapFromArgs, outDir } from './map-arg.ts';
import { ANY, loadQuestMaps, mapIdOfNormalizedName, type QuestMaps } from './quest-maps.ts';

// json.tarkov.dev/regular 원본 중 이 스크립트가 읽는 필드만 적는다. 문자열 이름·설명은 번역 키다.
type Vec3 = { x: number; y: number; z: number };
type RawZone = { id: string; map: string; position: Vec3; name?: string; outline?: Vec3[] };
type RawObjective = {
  id: string;
  type: string;
  description: string;
  optional: boolean;
  maps?: string[]; // giveItem, traderLevel, traderStanding에는 없을 수 있다
  count?: number;
  zones?: RawZone[];
  possibleLocations?: { map: string; positions: Vec3[] }[];
  requiredKeys?: string[][] | null;
  markerItem?: string;
  items?: string[];
  foundInRaid?: boolean;
  targetNames?: string[];
  usingWeapon?: string[];
  wearing?: { id: string }[][];
  exitName?: string | null;
};
type RawTask = {
  id: string;
  name: string;
  normalizedName: string;
  trader: string;
  map: string | null;
  minPlayerLevel: number;
  kappaRequired: boolean;
  factionName?: string; // 'Any' | 'BEAR' | 'USEC'
  wikiLink: string;
  traderRequirements: RawTraderRequirement[];
  objectives: RawObjective[];
};
type RawTraderRequirement = { requirementType: string; compareMethod: string; value: number; trader: string };
type RawSpawn = { position: Vec3; sides: string[]; categories: string[] };
type RawExtract = {
  name: string; faction: string; switches: unknown[]; transferItem?: { item: string; count: number } | null; position: Vec3;
};
type RawTransit = { id: string; map: string; position: Vec3 };
type RawLock = { lockType: string; key: string; needsPower?: boolean; position: Vec3 };
type RawMap = {
  id: string; name: string; normalizedName: string; spawns: RawSpawn[]; extracts: RawExtract[]; transits?: RawTransit[];
  locks?: RawLock[];
};
type Dict = { data: Record<string, string> };

export type RawBundle = {
  tasks: { data: { tasks: Record<string, RawTask> } };
  tasks_ko: Dict;
  tasks_en: Dict;
  maps: { data: { maps: Record<string, RawMap> } };
  maps_ko: Dict;
  maps_en: Dict;
  items: { data: { items: Record<string, { name: string; shortName: string }> } };
  items_ko: Dict;
  items_en: Dict;
  traders: { data: Record<string, { name: string }> };
  traders_ko: Dict;
  traders_en: Dict;
};

const RAW_NAMES:(keyof RawBundle)[] = [
  'tasks', 'tasks_ko', 'tasks_en',
  'maps', 'maps_ko', 'maps_en',
  'items', 'items_ko', 'items_en',
  'traders', 'traders_ko', 'traders_en',
];

const SOURCE = 'json.tarkov.dev/regular';
const DUPLICATE_METERS = 1;
const ON_THE_WAY_TYPES = new Set(['shoot', 'extract', 'findItem', 'useItem']);
// 사격 대상 이름. 한국어 사전보다 먼저 본다: 사전 값이 틀렸거나("Any" → "아무 지역"),
// 길거나("아무 PMC 대원"), 영어 그대로인 키가 있어서다. 한국어 이름이 없는 대상은 게임의 영어 이름을 쓴다.
const TARGET_NAMES: Record<string, string> = {
  Any: '아무 적',
  Savage: '스캐브',
  AnyPmc: 'PMC',
  Usec: 'USEC',
  Bear: 'BEAR',
  Marksman: '저격 스캐브',
  assaultGroup: '레이더',
  bossStormtrooper: '스톰트루퍼',
  bossKnight: '나이트',
  followerBigPipe: '빅 파이프',
  followerBirdEye: '버드아이',
  bossBoar: '카반',
  followerBoar: '카반 경호원',
  bossBoarSniper: '카반 경호원 (Sniper)',
  bossKolontay: '콜론타이',
  followerKolontayAssault: '콜론타이 경호원 (Assault)',
  followerKolontaySecurity: '콜론타이 경호원 (Security)',
  followerBully: '르샬라 경호원',
  followerKojaniy: '슈트르만 경호원',
  followerSanitar: '세니타 경호원',
  followerGluharAssault: '글루하 경호원 (Assault)',
  followerGluharScout: '글루하 경호원 (Scout)',
  followerGluharSecurity: '글루하 경호원 (Security)',
  followerWedgeLab: 'The Wedge (Labs) 경호원',
};

// 한국어 → 영어 → 키 문자열 순서로 찾는다.
export function translator(ko: Dict, en: Dict) {
  return (key: string): string => ko.data[key] ?? en.data[key] ?? key;
}

// 통행료로 내는 화폐. 금액으로 적는다("20,000 루블").
const CURRENCY_IDS = new Set(['5449016a4bdc2d6f028b456f', '5696686a4bdc2da3298b456a', '569668774bdc2da2298b4568']);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// 단일 연결 묶기: 수평(x, z) 거리가 meters 이하인 점끼리 이어진 덩어리.
// 무리는 첫 멤버의 순서대로, 무리 안의 멤버도 원래 순서대로 돌려준다.
export function clusterPoints(points: Vec3[], meters: number): number[][] {
  const root = points.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (Math.hypot(points[i].x - points[j].x, points[i].z - points[j].z) <= meters) root[find(j)] = find(i);
    }
  }
  const groups = new Map<number, number[]>();
  points.forEach((_, i) => {
    const r = find(i);
    const list = groups.get(r);
    if (list) list.push(i);
    else groups.set(r, [i]);
  });
  return [...groups.values()];
}

// 가장 많은 층. 같으면 먼저 나온 멤버의 층.
function majorityFloor(positions: Vec3[], floorOf: (p: Vec3) => Floor): Floor {
  const counts = new Map<Floor, number>();
  for (const p of positions) counts.set(floorOf(p), (counts.get(floorOf(p)) ?? 0) + 1);
  let best = floorOf(positions[0]);
  for (const [floor, count] of counts) if (count > counts.get(best)!) best = floor;
  return best;
}

// 영역 미션: zone 경계의 가로·세로 중 긴 쪽이 이 값 이상이면 넓은 영역에서 수행하는 미션으로 본다.
const AREA_MIN_WIDTH_M = 40;
const AREA_MAX_ENTRIES = 16;
const AREA_MIN_SPACING_M = 20;

export function isAreaOutline(outline: Array<{ x: number; z: number }>): boolean {
  const xs = outline.map((p) => p.x);
  const zs = outline.map((p) => p.z);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) >= AREA_MIN_WIDTH_M;
}

// 경계(닫힌 다각형) 둘레를 따라 첫 꼭짓점부터 일정 간격으로 뽑은 진입점. 간격 = 둘레 ÷ 16(최소 20m), 최대 16개.
export function areaEntryPoints(outline: Array<{ x: number; z: number }>): Array<{ x: number; z: number }> {
  const edges = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length];
    return { a, b, len: Math.hypot(b.x - a.x, b.z - a.z) };
  });
  const perimeter = edges.reduce((sum, e) => sum + e.len, 0);
  const spacing = Math.max(perimeter / AREA_MAX_ENTRIES, AREA_MIN_SPACING_M);
  const count = Math.min(AREA_MAX_ENTRIES, Math.floor(perimeter / spacing + 1e-9));
  const out: Array<{ x: number; z: number }> = [];
  let edge = 0;
  let start = 0; // 지금 변이 시작하는 둘레 위치
  for (let k = 0; k < count; k++) {
    const d = k * spacing;
    while (edge < edges.length - 1 && d > start + edges[edge].len - 1e-9) start += edges[edge++].len;
    const { a, b, len } = edges[edge];
    const t = len === 0 ? 0 : (d - start) / len;
    out.push({ x: round2(a.x + (b.x - a.x) * t), z: round2(a.z + (b.z - a.z) * t) });
  }
  return out;
}

// 이 지도에서 영역 미션 경계인 zone. 같은 id는 하나로 본다.
function areaZones(o: RawObjective, mapId: string): RawZone[] {
  const zones = (o.zones ?? []).filter((z) => z.map === mapId && z.outline && z.outline.length >= 3 && isAreaOutline(z.outline));
  return zones.filter((z, i) => zones.findIndex((y) => y.id === z.id) === i);
}

// 영역 zone이 여럿이고 모두 서로 이어져 있으면(경계 사각형이 10m 안으로 붙음) 모두를 감싸는 사각형 하나로 합친다.
// 인터체인지 몰 안 사격 미션은 몰을 덮는 사각형 3개로 되어 있다. 떨어진 zone이 있으면 그대로 돌려준다.
const AREA_MERGE_GAP_M = 10;
export function mergeAreaZones(zones: RawZone[]): RawZone[] {
  if (zones.length <= 1) return zones;
  const boxes = zones.map((z) => {
    const xs = z.outline!.map((p) => p.x);
    const zs = z.outline!.map((p) => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const touches = (a: (typeof boxes)[number], b: (typeof boxes)[number]) =>
    a.x0 <= b.x1 + AREA_MERGE_GAP_M && b.x0 <= a.x1 + AREA_MERGE_GAP_M && a.z0 <= b.z1 + AREA_MERGE_GAP_M && b.z0 <= a.z1 + AREA_MERGE_GAP_M;
  const reached = new Set([0]);
  for (let grew = true; grew; ) {
    grew = false;
    for (let i = 0; i < boxes.length; i++) {
      if (!reached.has(i) && [...reached].some((j) => touches(boxes[i], boxes[j]))) {
        reached.add(i);
        grew = true;
      }
    }
  }
  if (reached.size < zones.length) return zones;
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const z0 = Math.min(...boxes.map((b) => b.z0));
  const z1 = Math.max(...boxes.map((b) => b.z1));
  const y = zones[0].outline![0].y;
  return [{
    id: zones.map((z) => z.id).join('+'),
    map: zones[0].map,
    position: { x: (x0 + x1) / 2, y: zones[0].position.y, z: (z0 + z1) / 2 },
    outline: [{ x: x0, y, z: z0 }, { x: x1, y, z: z0 }, { x: x1, y, z: z1 }, { x: x0, y, z: z1 }],
  }];
}

// 합친 영역의 진입점 중 원래 zone 어느 하나의 경계 사각형에서 1m 안에 있는 것만 남긴다.
// 합친 사각형의 모서리는 원래 zone 밖(인터체인지 몰 밖 주차장)일 수 있어서다. zone이 하나면 모든 점이 남는다.
const ZONE_EDGE_M = 1;
export function entriesOnZones<P extends { x: number; z: number }>(points: P[], zones: RawZone[]): P[] {
  const boxes = zones.map((z) => {
    const xs = z.outline!.map((p) => p.x);
    const zs = z.outline!.map((p) => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  return points.filter((p) =>
    boxes.some((b) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1)) <= ZONE_EDGE_M));
}

// 쇼어라인 좌표만 모으고, 같은 zone id나 1m 안의 중복은 하나로 합친다. 영역 미션 경계인 zone은 뺀다(진입점을 따로 넣는다).
function candidatePositions(o: RawObjective, mapId: string): { zoneId?: string; position: Vec3 }[] {
  const out: { zoneId?: string; position: Vec3 }[] = [];
  const add = (position: Vec3, zoneId?: string) => {
    const duplicate = out.some(
      (c) => (zoneId !== undefined && c.zoneId === zoneId) || distance(c.position, position) <= DUPLICATE_METERS,
    );
    if (!duplicate) out.push({ zoneId, position });
  };
  const areaIds = new Set(areaZones(o, mapId).map((z) => z.id));
  for (const zone of o.zones ?? []) if (zone.map === mapId && !areaIds.has(zone.id)) add(zone.position, zone.id);
  for (const location of o.possibleLocations ?? []) {
    if (location.map === mapId) for (const position of location.positions) add(position);
  }
  return out;
}

// 조건으로 볼 스위치. 맵 설정의 exitIgnoredSwitches(원본이 모든 탈출구에 붙여 둔 스위치)는 뺀다.
// 원본의 switches 항목은 스위치 id 문자열이다.
function realSwitches(e: RawExtract, route: RouteMap): unknown[] {
  return e.switches.filter((s) => !(typeof s === 'string' && route.exitIgnoredSwitches.has(s)));
}

// 기본 후보로 쓸 수 없는 탈출구의 이유들. 빈 배열이면 조건 없는 탈출구다.
// 조건 표(exitRequirements)에 있는 탈출구는 표의 문구만 쓴다.
function exitConditionReasons(e: RawExtract, itemName: (id: string) => string, route: RouteMap): string[] {
  const curated = route.exitRequirements[e.name];
  if (curated) return [curated];
  const reasons: string[] = [];
  if (realSwitches(e, route).length > 0) reasons.push('스위치 필요');
  if (e.transferItem) {
    const { item, count } = e.transferItem;
    const name = itemName(item);
    reasons.push(CURRENCY_IDS.has(item) ? `통행료: ${count.toLocaleString('en-US')} ${name}` : `통행료: ${name} ×${count}`);
  }
  if (/coop/i.test(e.name)) reasons.push('협동 탈출 (스캐브 + PMC)');
  return reasons;
}

// 퀘스트를 주는 트레이더의 LL(이상)과 평판 조건. 다른 트레이더 조건은 뺀다.
// 지금 원본에 없는 모양(모르는 종류나 비교, "이상"이 아닌 LL, 같은 종류 둘)이면 화면에 틀리게 나오므로 빌드를 멈춘다.
const COMPARES: readonly string[] = ['>=', '>', '<=', '<'] satisfies Compare[];
const isCompare = (s: string): s is Compare => COMPARES.includes(s);

function ownTraderRequirements(t: RawTask): { level?: number; rep?: { compare: Compare; value: number } } {
  const own = t.traderRequirements.filter((r) => r.trader === t.trader);
  const out: { level?: number; rep?: { compare: Compare; value: number } } = {};
  for (const type of new Set(own.map((r) => r.requirementType))) {
    if (type !== 'level' && type !== 'reputation') throw new Error(`${t.id}: 모르는 트레이더 조건 ${type}`);
    const same = own.filter((r) => r.requirementType === type);
    if (same.length > 1) throw new Error(`${t.id}: 트레이더 조건 ${type}이 ${same.length}개`);
    const { compareMethod: compare, value } = same[0];
    if (!isCompare(compare) || (type === 'level' && compare !== '>=')) {
      throw new Error(`${t.id}: 트레이더 조건 ${type}의 비교 ${compare} (값 ${value})`);
    }
    if (type === 'level') out.level = value;
    else out.rep = { compare, value };
  }
  return out;
}

function findMap(raw: RawBundle, id: string): RawMap {
  const map = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === id);
  if (!map) throw new Error(`maps.json에 ${id} 맵이 없음`);
  return map;
}

// 손으로 옮긴 조건 표(src/maps/<맵>.ts)와 원본이 어긋나는 곳. 빈 배열이면 맞다.
export function curatedTableMismatches(raw: RawBundle, route: RouteMap = SHORELINE_ROUTE_MAP): string[] {
  const map = findMap(raw, route.id);
  const problems: string[] = [];
  const rawNames = new Set(map.extracts.map((e) => e.name));
  const tables = [route.exitExcluded, new Set(Object.keys(route.exitRequirements)), route.exitUnconditional];
  for (const table of tables) {
    for (const name of table) if (!rawNames.has(name)) problems.push(`표에 있는 탈출구가 원본에 없음: ${name}`);
  }
  for (const e of map.extracts) {
    if (e.faction !== 'pmc' && e.faction !== 'shared') continue;
    if (!tables.some((table) => table.has(e.name))) problems.push(`표에 없는 탈출구: ${e.name}`);
    if (route.exitUnconditional.has(e.name) && (realSwitches(e, route).length > 0 || e.transferItem)) {
      problems.push(`조건 없는 탈출구에 원본 조건(스위치·통행료)이 생김: ${e.name}`);
    }
  }
  for (const t of map.transits ?? []) {
    const target = raw.maps.data.maps[t.map]?.normalizedName ?? t.map;
    if (!route.transitConditions[target]) problems.push(`조건 표에 없는 맵 이동: ${t.id} → ${target}`);
  }
  for (const name of Object.keys(route.exitNotes ?? {})) {
    if (!route.exitUnconditional.has(name)) problems.push(`안내 문구가 조건 없는 탈출구가 아닌 곳에 있음: ${name}`);
  }
  const objectiveIds = new Set(Object.values(raw.tasks.data.tasks).flatMap((t) => t.objectives.map((o) => o.id)));
  for (const [id, items] of Object.entries(route.objectiveCarry ?? {})) {
    if (!objectiveIds.has(id)) problems.push(`소지품 표에 있는 목표가 원본에 없음: ${id}`);
    for (const item of items) if (!raw.items.data.items[item]) problems.push(`소지품 표에 있는 아이템이 원본에 없음: ${item}`);
  }
  const taskNames = new Set(Object.values(raw.tasks.data.tasks).map((t) => t.normalizedName));
  for (const name of route.questExcluded) {
    if (!taskNames.has(name)) problems.push(`제외 표에 있는 퀘스트가 원본에 없음: ${name}`);
  }
  return problems;
}

// resortBounds: 리조트 범위(SVG 사각형). 주면 그 안의 잠긴 문을 locks에 넣는다(floors.json의 층 격자 범위).
// map: 만들 맵의 설정(없으면 쇼어라인).
// questMaps: 위키 기준 수행 맵(설계 5.3-2, quest-locations.json). 없으면(또는 그 퀘스트가 없으면) tarkov.dev 맵으로 정한다.
// overrides: 사람이 준 목표 위치 손 표(src/maps/quest-overrides.ts). 위키 기준 규칙·tarkov.dev 좌표보다 먼저 적용한다. 기본은 그 표.
export type BuildOptions = {
  resortBounds?: { x0: number; y0: number; x1: number; y1: number }; map?: RouteMap; questMaps?: QuestMaps | null;
  overrides?: ObjectiveOverride[];
};

// 위키 맵인데 tarkov.dev 좌표가 없는 목표의 표시 문구(설계 5.3-2). 루트 후보가 아니다.
export const NO_LOCATION_NOTE = '위치 정보 없음(위키 참고)';

export function buildMapData(raw: RawBundle, options: BuildOptions = {}): MapData {
  const route = options.map ?? SHORELINE_ROUTE_MAP;
  const cfg = route.config;
  const map = findMap(raw, route.id);
  const floorOf = route.floorOf;

  const tTask = translator(raw.tasks_ko, raw.tasks_en);
  const tMap = translator(raw.maps_ko, raw.maps_en);
  const tItem = translator(raw.items_ko, raw.items_en);
  const tTrader = translator(raw.traders_ko, raw.traders_en);
  const items = raw.items.data.items;
  const itemName = (id: string) => (items[id] ? tItem(items[id].name) : id);
  const itemShortName = (id: string) => (items[id] ? tItem(items[id].shortName) : id);
  const itemRef = (id: string, count: number) => ({ id, name: itemName(id), count });

  const pois: Poi[] = [];
  const addPoi = (kind: PoiKind, position: Vec3, label: string, extra?: Partial<Poi>): number => {
    const { sx, sy } = gameToSvg(cfg, position.x, position.z);
    const id = pois.length;
    pois.push({ id, kind, sx: round2(sx), sy: round2(sy), floor: floorOf(position), label, ...extra });
    return id;
  };

  // 스폰 무리 하나 = 지점 하나. 위치는 멤버의 중심, 번호는 중심의 sy → sx 순서.
  // memberPoints는 중심을 걸을 수 있는 칸으로 옮기지 못할 때 거리 행렬 빌드가 대신 쓴다.
  const spawnPositions = map.spawns
    .filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'))
    .map((s) => s.position);
  clusterPoints(spawnPositions, route.spawnClusterMeters)
    .map((members) => {
      const positions = members.map((i) => spawnPositions[i]);
      const mean = (f: (p: Vec3) => number) => positions.reduce((sum, p) => sum + f(p), 0) / positions.length;
      const centroid = { x: mean((p) => p.x), y: mean((p) => p.y), z: mean((p) => p.z) };
      return { positions, centroid, svg: gameToSvg(cfg, centroid.x, centroid.z) };
    })
    .sort((a, b) => a.svg.sy - b.svg.sy || a.svg.sx - b.svg.sx)
    .forEach(({ positions, centroid }, i) =>
      addPoi('spawn', centroid, `스폰 ${i + 1}`, {
        floor: majorityFloor(positions, floorOf),
        members: positions.length,
        memberPoints: positions.map((p) => {
          const { sx, sy } = gameToSvg(cfg, p.x, p.z);
          return { sx: round2(sx), sy: round2(sy) };
        }),
      }),
    );

  // 목표를 맵 id(변형 맵은 본 맵)로. 지역 표에 없는 맵은 그대로 둔다.
  const here = mapIdOfNormalizedName(route.id) ?? route.id;
  const mapIdOf = (id: string) => mapIdOfNormalizedName(raw.maps.data.maps[id]?.normalizedName ?? '') ?? id;
  const devHere = (t: RawTask) => t.map === map.id || t.objectives.some((o) => o.maps?.includes(map.id));

  // 이 맵에서 하는 퀘스트: 위키 맵에 이 맵이 있으면. 위키가 "아무 지역"이면 tarkov.dev가 이 맵에 둔 퀘스트만(맵 목록은 dev).
  // 위키 맵이 없는 퀘스트(questMaps에 없음)는 tarkov.dev 그대로.
  const onThisMap = (t: RawTask) => {
    const wiki = options.questMaps?.get(t.id);
    if (!wiki) return devHere(t);
    return wiki.includes(here) || (wiki.includes(ANY) && devHere(t));
  };
  // tarkov.dev가 위키 맵 아닌 곳에만 둔 목표: 위키 기준으로는 이 맵(위키 맵)의 목표다. 좌표는 이 맵 것이 없다.
  // 다른 위키 맵이나 이 맵의 변형(밤 공장 등)에 있는 목표는 지금처럼 다른 맵 목표로 센다.
  const relocated = (t: RawTask, o: RawObjective) => {
    const wiki = options.questMaps?.get(t.id);
    if (!wiki || wiki.includes(ANY) || !o.maps?.length || o.maps.includes(map.id)) return false;
    return !o.maps.some((id) => mapIdOf(id) === here || wiki.includes(mapIdOf(id)));
  };

  // 손 표(사람이 준 사실)가 있는 목표: tarkov.dev 좌표·영역 대신 그 위치 하나만 후보로 둔다.
  const overrides = (options.overrides ?? QUEST_OBJECTIVE_OVERRIDES).filter((v) => v.map === route.id);
  const overrideOf = (t: RawTask, o: RawObjective) => overrides.find((v) => v.questId === t.id && v.objectiveId === o.id);
  const overridePosition = (v: ObjectiveOverride): Vec3 => {
    const p = v.position;
    if (p.kind === 'game') return { x: p.x, y: p.y, z: p.z };
    if (p.kind === 'transit') {
      const transit = (map.transits ?? []).find((t) => t.id === p.id);
      if (!transit) throw new Error(`손 표 ${v.objectiveId}: ${route.id}에 트랜짓 ${p.id}이 없음`);
      return transit.position;
    }
    const label = route.labels.find((l) => l.text === p.text);
    if (!label) throw new Error(`손 표 ${v.objectiveId}: ${route.id}에 라벨 ${p.text}이 없음`);
    return { x: label.x, y: 0, z: label.z };
  };

  const buildObjective = (o: RawObjective, task: RawTask, questName: string): Objective => {
    const description = tTask(o.description);
    const label = `${questName} · ${description}`;
    const override = overrideOf(task, o);
    const candidates = override
      ? [addPoi('objective', overridePosition(override), label, override.floor ? { floor: override.floor } : undefined)]
      : candidatePositions(o, map.id).map((c) => addPoi('objective', c.position, label));
    // 영역 미션: 경계 진입점을 후보로 넣는다. 진입점은 실외이므로 높이와 상관없이 지상이다. 지도 밖 점은 뺀다.
    const rawAreas = override ? [] : areaZones(o, map.id);
    const areas = mergeAreaZones(rawAreas);
    if (areas.length > 1) throw new Error(`목표 ${o.id}에 영역 zone이 ${areas.length}개: 영역 미션은 zone 하나만 처리합니다`);
    let area: Objective['area'];
    if (areas.length === 1) {
      const zone = areas[0];
      const toSvg = (p: { x: number; z: number }) => {
        const { sx, sy } = gameToSvg(cfg, p.x, p.z);
        return { sx: round2(sx), sy: round2(sy) };
      };
      area = { outline: zone.outline!.map(toSvg) };
      for (const p of entriesOnZones(areaEntryPoints(zone.outline!), rawAreas)) {
        const { sx, sy } = toSvg(p);
        if (sx < 0 || sy < 0 || sx > cfg.viewBox.width || sy > cfg.viewBox.height) continue;
        candidates.push(addPoi('objective', { x: p.x, y: zone.position.y, z: p.z }, label, { floor: '지상' }));
      }
    }
    // 위키 맵으로 옮긴 목표 중 다른 맵 좌표가 있는 것(tarkov.dev가 위치를 아는 목표)은 이 맵에서 위치 정보 없음으로 둔다.
    const noLocation = candidates.length === 0 && relocated(task, o) && ((o.zones?.length ?? 0) > 0 || (o.possibleLocations?.length ?? 0) > 0);
    const kind = candidates.length > 0 || noLocation ? 'route' : ON_THE_WAY_TYPES.has(o.type) ? 'onTheWay' : 'offRaid';
    // 걸어서 못 가는 곳: 후보가 모두 그 안이면 사유를 붙인다(루트 후보에서 빠지고, 지도 마커·카드·목록에는 남는다).
    // 일부만 안이면 안쪽 후보를 뺀다(보정이 역 밖 칸으로 옮겨 루트에 들어가지 않게).
    const noWalkOf = (id: number) =>
      (route.noWalkAreas ?? []).find(({ rect }) => {
        const { sx, sy } = pois[id];
        return sx >= rect.x0 && sx < rect.x1 && sy >= rect.y0 && sy < rect.y1;
      });
    const walkable = candidates.filter((id) => !noWalkOf(id));
    const noWalk = candidates.length > 0 && walkable.length === 0 ? noWalkOf(candidates[0]) : undefined;
    const count = o.count ?? 1;
    const objective: Objective = {
      id: o.id,
      taskId: task.id,
      type: o.type,
      kind,
      description,
      optional: o.optional,
      candidates: noWalk ? candidates : walkable,
      keys: (o.requiredKeys ?? []).map((group) => group.map(itemName)),
    };
    if (area) objective.area = area;
    if (override?.approximate) objective.approximate = true;
    if (noWalk) objective.noWalk = `${noWalk.name}: ${noWalk.note}`;
    if (noLocation) objective.noWalk = NO_LOCATION_NOTE;
    if (o.type === 'mark' && o.markerItem) objective.markerItem = itemRef(o.markerItem, count);
    if (o.type === 'plantItem' && o.items) objective.plantItems = o.items.map((id) => itemRef(id, count));
    if ((o.type === 'giveItem' || o.type === 'findItem') && o.items) {
      objective.findItems = o.items.map((id) => ({ ...itemRef(id, count), fir: o.foundInRaid ?? false }));
    }
    if (o.type === 'shoot') {
      const zones = (o.zones ?? []).filter((z) => z.map === map.id);
      objective.shoot = {
        targets: (o.targetNames ?? []).map((name) => TARGET_NAMES[name] ?? tTask(name)),
        count,
        weapons: (o.usingWeapon ?? []).map(itemShortName),
        wearing: (o.wearing ?? []).map((group) => group.map((item) => itemShortName(item.id))),
        zoneNames: [...new Set(zones.map((z) => tTask(z.name ?? z.id)))],
      };
    }
    if (o.type === 'extract' && o.exitName) objective.exitKey = o.exitName;
    const carry = route.objectiveCarry?.[o.id];
    if (carry) objective.carryItems = carry.map((id) => itemRef(id, 1));
    return objective;
  };

  const quests: Quest[] = Object.values(raw.tasks.data.tasks)
    .filter(onThisMap)
    .filter((t) => !route.questExcluded.has(t.normalizedName))
    .map((t) => {
      const name = tTask(t.name);
      const trader = raw.traders.data[t.trader];
      // maps가 없거나 비었으면 어느 맵에서나 하는 목표로 보고 남긴다.
      const kept = t.objectives.filter((o) => !o.maps?.length || o.maps.includes(map.id) || relocated(t, o) || overrideOf(t, o) !== undefined);
      const { level, rep } = ownTraderRequirements(t);
      return {
        id: t.id,
        name,
        trader: trader ? tTrader(trader.name) : t.trader,
        minPlayerLevel: t.minPlayerLevel,
        kappa: t.kappaRequired,
        wikiLink: t.wikiLink,
        objectives: kept.map((o) => buildObjective(o, t, name)),
        otherMapObjectives: t.objectives.length - kept.length,
        ...(level !== undefined && { loyaltyLevel: level }),
        ...(rep && { reputation: { compare: rep.compare, value: rep.value } }),
      };
    });

  for (const e of map.extracts) {
    if (e.faction !== 'pmc' && e.faction !== 'shared') continue;
    if (route.exitExcluded.has(e.name)) continue;
    const reasons = exitConditionReasons(e, itemName, route);
    const note = route.exitNotes?.[e.name];
    addPoi('exit', e.position, tMap(e.name), {
      conditional: reasons.length > 0,
      exitKey: e.name,
      ...(reasons.length > 0 && { conditionReason: reasons.join(' · ') }),
      ...(note && { note }),
    });
  }

  const transits: Transit[] = (map.transits ?? []).map((t) => {
    const target = raw.maps.data.maps[t.map];
    if (!target) throw new Error(`maps.json에 트랜짓 ${t.id}의 이동할 맵 ${t.map}이 없음`);
    const { sx, sy } = gameToSvg(cfg, t.position.x, t.position.z);
    const condition = route.transitConditions[target.normalizedName];
    return {
      id: t.id,
      sx: round2(sx),
      sy: round2(sy),
      floor: floorOf(t.position),
      target: tMap(target.name),
      ...(condition && { condition }),
    };
  });

  const data: MapData = { mapId: route.id, builtAt: new Date().toISOString(), source: SOURCE, quests, pois, transits };
  const rb = options.resortBounds;
  if (rb) {
    // 리조트 범위 안의 잠긴 문. 층은 높이로 정한다(floorOf). 열쇠는 한국어 이름.
    data.locks = (map.locks ?? []).flatMap((lock) => {
      const { sx, sy } = gameToSvg(cfg, lock.position.x, lock.position.z);
      if (sx < rb.x0 || sx > rb.x1 || sy < rb.y0 || sy > rb.y1) return [];
      return [{ sx: round2(sx), sy: round2(sy), floor: floorOf(lock.position), keyName: itemName(lock.key) }];
    });
  }
  return data;
}

export function readBundle(dir: string): RawBundle {
  const bundle: Record<string, unknown> = {};
  for (const name of RAW_NAMES) bundle[name] = JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8'));
  return bundle as RawBundle;
}

const BASE_URL = `https://${SOURCE}`;
const RAW_DIR = 'data/raw/json';

async function download(refresh: boolean): Promise<void> {
  mkdirSync(RAW_DIR, { recursive: true });
  for (const name of RAW_NAMES) {
    const path = `${RAW_DIR}/${name}.json`;
    if (!refresh && existsSync(path)) continue;
    const url = `${BASE_URL}/${name}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`내려받기 실패: ${res.status} ${url}`);
    writeFileSync(path, await res.text());
  }
}

function countBy<T>(values: T[]): string {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([value, count]) => `${value} ${count}`).join(', ');
}

async function main(): Promise<void> {
  const start = performance.now();
  await download(process.argv.includes('--refresh'));
  const route = mapFromArgs(process.argv);
  const OUT_PATH = `${outDir(route)}/quests.json`;

  const raw = readBundle(RAW_DIR);
  const problems = curatedTableMismatches(raw, route);
  if (problems.length > 0) {
    throw new Error(
      `탈출구·맵 이동 조건 표나 퀘스트 제외 표(src/maps/${route.id}.ts)가 원본과 맞지 않음. EFT Library와 원본을 다시 확인하고 표를 고치세요.\n${problems.join('\n')}`,
    );
  }
  // 리조트 범위 = 층 격자(build:floors가 먼저 만든 floors.json)의 범위. 없으면 잠긴 문을 넣지 않는다.
  const floorsPath = `${dirname(OUT_PATH)}/floors.json`;
  let resortBounds: BuildOptions['resortBounds'];
  if (existsSync(floorsPath)) {
    const floors = JSON.parse(readFileSync(floorsPath, 'utf8')) as FloorsMeta;
    const l = floors.layers.find((x) => x.file !== null);
    if (l) {
      const cs = floors.cellSize;
      resortBounds = { x0: l.originCol * cs, y0: l.originRow * cs, x1: (l.originCol + l.width) * cs, y1: (l.originRow + l.height) * cs };
    }
  }
  const data = buildMapData(raw, { resortBounds, map: route, questMaps: loadQuestMaps() });
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(data)}\n`);

  const objectives = data.quests.flatMap((q) => q.objectives);
  console.log(`퀘스트 ${data.quests.length}개`);
  console.log(`목표 ${objectives.length}개: ${countBy(objectives.map((o) => o.kind))}`);
  const noLocation = objectives.filter((o) => o.noWalk === NO_LOCATION_NOTE).length;
  if (noLocation > 0) console.log(`${NO_LOCATION_NOTE} 목표 ${noLocation}개`);
  console.log(`지점 ${data.pois.length}개: ${countBy(data.pois.map((p) => p.kind))}`);
  console.log(`탈출구: ${data.pois.filter((p) => p.kind === 'exit').map((p) => p.exitKey).join(', ')}`);
  if (data.locks) console.log(`리조트 잠긴 문 ${data.locks.length}개: ${countBy(data.locks.map((l) => l.floor))}`);
  console.log(`맵 이동 ${data.transits.length}개: ${data.transits.map((t) => t.target).join(', ')}`);
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
