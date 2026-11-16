import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readBundle, translator, type RawBundle } from './build-quest-data.ts';
import { ANY, loadQuestMaps, REGIONS, regionOfMapId, type QuestMaps } from './quest-maps.ts';

// 모든 퀘스트(tasks.json)를 지역별로 나눈다. 원본은 build:quests가 data/raw/json에 받아 둔 것을 읽는다.
// 퀘스트는 task.map의 지역과 목표들(objectives[].maps)의 모든 지역에 들어간다(여러 지역 가능).
// task.map도 목표 맵도 하나도 없으면 아무지역이다.
// questMaps(위키 기준 수행 맵, 설계 5.3-2)를 주면 그 퀘스트는 questMaps의 지역에만 들어간다(위키 "Any"는 아무지역).

// 지역 표(REGIONS)는 맵 id 변환과 함께 scripts/quest-maps.ts에 있다.
export { REGIONS };

export type RegionTask = { id: string; name: string; trader: string; minPlayerLevel: number };
export type QuestRegions = {
  builtAt: string;
  regions: { key: string; label: string; normalizedNames: string[]; tasks: RegionTask[] }[];
};

export function buildQuestRegions(raw: RawBundle, questMaps?: QuestMaps | null): QuestRegions {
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
    const wiki = questMaps?.get(t.id);
    if (wiki) {
      keys.clear();
      for (const id of wiki) keys.add(regionOfMapId(id));
    }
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
  const data = buildQuestRegions(readBundle(RAW_DIR), loadQuestMaps());
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(data)}\n`);
  const total = new Set(data.regions.flatMap((r) => r.tasks.map((t) => t.id))).size;
  console.log(`퀘스트 ${total}개`);
  for (const r of data.regions) console.log(`${r.label}\t${r.tasks.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
