import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { TaskGraph, TaskNode, TaskStatus } from '../src/data/types.ts';
import { readBundle, translator, type RawBundle } from './build-quest-data.ts';

// 모든 퀘스트(tasks.json)의 연결 정보: 선행 퀘스트, 레벨, 진영, 상인 우호도. 퀘스트 상태 판정(src/app/availability.ts)이 쓴다.
// 원본의 이 필드들은 build-quest-data.ts의 RawTask에 적혀 있지 않아 여기서 따로 적는다.
type RawLinks = {
  factionName: string;
  taskRequirements: Array<{ task: string; status: string[] }>;
  objectives: Array<{ maps?: string[] }>;
  failConditions?: Array<{ type: string; task?: string; status?: string[] }>;
};

const STATUSES: readonly string[] = ['complete', 'active', 'failed'] satisfies TaskStatus[];
const FACTIONS: readonly string[] = ['Any', 'USEC', 'BEAR'] satisfies TaskNode['faction'][];

// warnings: 원본에 없는 선행 퀘스트 id 수(그 조건은 뺀다).
export function buildTaskGraph(raw: RawBundle): { graph: TaskGraph; warnings: number } {
  const tTask = translator(raw.tasks_ko, raw.tasks_en);
  const tTrader = translator(raw.traders_ko, raw.traders_en);
  const traderName = (id: string) => {
    const trader = raw.traders.data[id];
    return trader ? tTrader(trader.name) : id;
  };
  const mapName = new Map(Object.values(raw.maps.data.maps).map((m) => [m.id, m.normalizedName]));
  const all = raw.tasks.data.tasks;
  let warnings = 0;
  const tasks: Record<string, TaskNode> = {};
  for (const t of Object.values(all)) {
    const links = t as typeof t & RawLinks;
    if (!FACTIONS.includes(links.factionName)) throw new Error(`${t.id}: 모르는 진영 ${links.factionName}`);
    const requires = links.taskRequirements.flatMap((r) => {
      if (!all[r.task]) {
        warnings++;
        return [];
      }
      const bad = r.status.find((s) => !STATUSES.includes(s));
      if (bad) throw new Error(`${t.id}: 선행 퀘스트 ${r.task}의 모르는 상태 ${bad}`);
      return [{ taskId: r.task, status: r.status as TaskStatus[] }];
    });
    const mapIds = [...(t.map ? [t.map] : []), ...links.objectives.flatMap((o) => o.maps ?? [])];
    tasks[t.id] = {
      id: t.id,
      name: tTask(t.name),
      trader: traderName(t.trader),
      traderId: t.trader,
      minPlayerLevel: t.minPlayerLevel,
      faction: links.factionName as TaskNode['faction'],
      kappa: t.kappaRequired,
      maps: [...new Set(mapIds.map((id) => mapName.get(id) ?? id))],
      requires,
      failedBy: (links.failConditions ?? [])
        .filter((f) => f.type === 'taskStatus' && f.task && all[f.task] && f.status?.includes('complete'))
        .map((f) => f.task as string),
      loyalty: t.traderRequirements
        .filter((r) => r.requirementType === 'level')
        .map((r) => ({ traderId: r.trader, trader: traderName(r.trader), level: r.value })),
    };
  }
  return { graph: { builtAt: new Date().toISOString(), tasks }, warnings };
}

const RAW_DIR = 'data/raw/json';
const OUT_PATH = 'public/data/task-graph.json';

function main(): void {
  const { graph, warnings } = buildTaskGraph(readBundle(RAW_DIR));
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, `${JSON.stringify(graph)}\n`);
  const nodes = Object.values(graph.tasks);
  console.log(`퀘스트 ${nodes.length}개, 선행 조건 ${nodes.reduce((n, x) => n + x.requires.length, 0)}개`);
  console.log(`없는 선행 id 경고 ${warnings}개`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
