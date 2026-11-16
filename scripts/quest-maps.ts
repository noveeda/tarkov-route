import { existsSync, readFileSync } from 'node:fs';

// 퀘스트 수행 맵(설계 5.3-2): 위키 기준 맵(questMaps)을 앱 빌드(맵별 퀘스트 목록, 지역 분류)가 읽는다.
// questMaps는 npm run build:locations가 public/data/quest-locations.json에 넣는다. 파일이 없으면 tarkov.dev로 동작한다.

// 지역 순서와 이름은 사용자가 정했다(2026-11-11). 미궁·쇄빙선은 사용자 목록에 없어 터미널 뒤에 덧붙였다.
// 키는 tarkov.dev map normalizedName. maps.json에 여기 없는 맵이 생기면 빌드가 멈춘다(새 맵을 알아채도록).
export const REGIONS: { key: string; label: string; normalizedNames: string[] }[] = [
  { key: 'ground-zero', label: '그라운드 제로', normalizedNames: ['ground-zero', 'ground-zero-21', 'ground-zero-tutorial'] },
  { key: 'lab', label: '랩', normalizedNames: ['the-lab', 'the-lab-dark', 'infected-lab'] },
  { key: 'customs', label: '커스텀', normalizedNames: ['customs'] },
  { key: 'streets', label: '스오타', normalizedNames: ['streets-of-tarkov'] },
  { key: 'interchange', label: '인터체인지', normalizedNames: ['interchange'] },
  { key: 'reserve', label: '리저브', normalizedNames: ['reserve'] },
  { key: 'factory', label: '팩토리', normalizedNames: ['factory', 'night-factory', 'infected-factory'] },
  { key: 'woods', label: '우드', normalizedNames: ['woods'] },
  { key: 'lighthouse', label: '등대', normalizedNames: ['lighthouse'] },
  { key: 'shoreline', label: '쇼라', normalizedNames: ['shoreline'] },
  { key: 'terminal', label: '터미널', normalizedNames: ['terminal'] },
  { key: 'labyrinth', label: '미궁', normalizedNames: ['the-labyrinth'] },
  { key: 'icebreaker', label: '쇄빙선', normalizedNames: ['icebreaker'] },
  { key: 'any', label: '아무지역', normalizedNames: [] },
];

// 아무 지역(위키 "Any", tarkov.dev 맵 없음).
export const ANY = 'any';

// 지역 키 ↔ 맵 id(quest-locations.json의 맵 id). 둘이 다른 것은 랩·스오타뿐이다.
const REGION_TO_MAP_ID: Record<string, string> = { lab: 'the-lab', streets: 'streets-of-tarkov' };
const MAP_ID_TO_REGION = Object.fromEntries(Object.entries(REGION_TO_MAP_ID).map(([k, v]) => [v, k]));
export const mapIdOfRegion = (key: string): string => REGION_TO_MAP_ID[key] ?? key;
export const regionOfMapId = (id: string): string => MAP_ID_TO_REGION[id] ?? id;

const REGION_BY_NAME = new Map(REGIONS.flatMap((r) => r.normalizedNames.map((n) => [n, r.key] as const)));
// tarkov.dev map normalizedName → 맵 id(변형 맵은 본 맵). 지역 표에 없으면 undefined.
export function mapIdOfNormalizedName(name: string): string | undefined {
  const key = REGION_BY_NAME.get(name);
  return key === undefined ? undefined : mapIdOfRegion(key);
}

// 퀘스트 id → 위키 기준 맵 id 목록(진영은 이미 판정해 뗀 맵 id, 'any' 가능).
export type QuestMaps = Map<string, string[]>;

export const QUEST_LOCATIONS_PATH = 'public/data/quest-locations.json';

type QuestMapsRow = { id: string; questMaps?: string[]; questMapsSource?: 'wiki' | 'dev' };

// 위키에서 정한 퀘스트만 담는다. 위키에 맵이 없는(dev로 대신한) 퀘스트는 빠지므로 앱 빌드가 지금처럼 tarkov.dev 목표 맵으로 정한다.
export function wikiQuestMaps(rows: QuestMapsRow[]): QuestMaps {
  return new Map(rows.filter((q) => q.questMapsSource === 'wiki' && q.questMaps).map((q) => [q.id, q.questMaps!]));
}

// quest-locations.json의 위키 기준 맵을 읽는다. 파일이 없거나 questMaps가 없으면 경고하고 null(tarkov.dev로 동작).
export function loadQuestMaps(path = QUEST_LOCATIONS_PATH, warn: (msg: string) => void = console.warn): QuestMaps | null {
  if (!existsSync(path)) {
    warn(`${path} 없음: 퀘스트 수행 맵을 tarkov.dev로 정합니다(위키 기준을 쓰려면 npm run build:locations).`);
    return null;
  }
  const json = JSON.parse(readFileSync(path, 'utf8')) as { quests?: QuestMapsRow[] };
  const quests = json.quests ?? [];
  if (quests.length === 0 || quests.some((q) => !Array.isArray(q.questMaps) || !q.questMapsSource)) {
    warn(`${path}에 questMaps가 없음: 퀘스트 수행 맵을 tarkov.dev로 정합니다(npm run build:locations로 다시 만드세요).`);
    return null;
  }
  // 지역 표에 없는 맵 id(옛 파일 등)는 경고하고 뺀다. 맵이 하나도 안 남는 퀘스트는 tarkov.dev로 정한다.
  const known = new Set(REGIONS.map((r) => mapIdOfRegion(r.key)));
  const out: QuestMaps = new Map();
  const unknown = new Set<string>();
  for (const [id, maps] of wikiQuestMaps(quests)) {
    for (const m of maps) if (!known.has(m)) unknown.add(m);
    const ok = maps.filter((m) => known.has(m));
    if (ok.length > 0) out.set(id, ok);
  }
  if (unknown.size > 0) warn(`${path}에 지역 표에 없는 맵 id: ${[...unknown].join(', ')} (빼고 씁니다. npm run build:locations로 다시 만드세요).`);
  return out;
}
