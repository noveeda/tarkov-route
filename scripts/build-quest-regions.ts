import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readBundle, translator, type RawBundle } from './build-quest-data.ts';

// 모든 퀘스트(tasks.json)를 지역별로 나눈다. 원본은 build:quests가 data/raw/json에 받아 둔 것을 읽는다.
// 퀘스트는 task.map의 지역과 목표들(objectives[].maps)의 모든 지역에 들어간다(여러 지역 가능).
// task.map도 목표 맵도 하나도 없으면 아무지역이다.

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
const ANY = 'any';

export type RegionTask = { id: string; name: string; trader: string; minPlayerLevel: number };
export type QuestRegions = {
  builtAt: string;
  regions: { key: string; label: string; normalizedNames: string[]; tasks: RegionTask[] }[];
};

export function buildQuestRegions(raw: RawBundle): QuestRegions {
  const regionByName = new Map(REGIONS.flatMap((r) => r.normalizedNames.map((n) => [n, r.key] as const)));
  const regionByMapId = new Map<string, string>();
  for (const map of Object.values(raw.maps.data.maps)) {
    const key = regionByName.get(map.normalizedName);
    if (!key) {
      throw new Error(
        `지역 표(scripts/build-quest-regions.ts REGIONS)에 없는 맵: ${map.normalizedName} (${map.id}). 새 맵이면 지역을 정해 표에 넣으세요.`,
      );
    }
    regionByMapId.set(map.id, key);
  }

  const tTask = translator(raw.tasks_ko, raw.tasks_en);
  const tTrader = translator(raw.traders_ko, raw.traders_en);
  const members = new Map<string, RegionTask[]>(REGIONS.map((r) => [r.key, []]));
  for (const t of Object.values(raw.tasks.data.tasks)) {
    const mapIds = [...(t.map ? [t.map] : []), ...t.objectives.flatMap((o) => o.maps ?? [])];
    const keys = new Set(
      mapIds.map((id) => {
        const key = regionByMapId.get(id);
        if (!key) throw new Error(`퀘스트 ${t.id}의 맵 ${id}이 maps.json에 없음`);
        return key;
      }),
    );
    if (keys.size === 0) keys.add(ANY);
    const trader = raw.traders.data[t.trader];
    const task: RegionTask = {
      id: t.id,
      name: tTask(t.name),
      trader: trader ? tTrader(trader.name) : t.trader,
      minPlayerLevel: t.minPlayerLevel,
    };
    for (const key of keys) members.get(key)!.push(task);
  }

  // 지역 안에서는 최소 레벨, 다음 이름, 다음 id 순서(원본 순서가 바뀌어도 결과가 같게).
  const order = (a: RegionTask, b: RegionTask) =>
    a.minPlayerLevel - b.minPlayerLevel || a.name.localeCompare(b.name, 'ko') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return {
    builtAt: new Date().toISOString(),
    regions: REGIONS.map((r) => ({ ...r, tasks: members.get(r.key)!.sort(order) })),
  };
}

const RAW_DIR = 'data/raw/json';
const OUT_PATH = 'public/data/quest-regions.json';

function main(): void {
  const data = buildQuestRegions(readBundle(RAW_DIR));
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(data)}\n`);
  const total = new Set(data.regions.flatMap((r) => r.tasks.map((t) => t.id))).size;
  console.log(`퀘스트 ${total}개`);
  for (const r of data.regions) console.log(`${r.label}\t${r.tasks.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
