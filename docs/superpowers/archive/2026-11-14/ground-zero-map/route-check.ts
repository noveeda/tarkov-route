// 작업 2 실데이터 루트 검사(커스텀 route-check.ts 복사): 퀘스트 × 스폰 무리 전체. 막힌 칸 경로 점 수와 계산 시간.
// 실행: npx tsx .superpowers/sdd/2026-11-13-ground-zero-map/route-check.ts ground-zero
import { readFileSync } from 'node:fs';
import { costAt, type CostGrid } from '../../../src/engine/grid.ts';
import { handlePlan, loadData, type LoadedData } from '../../../src/engine/questWorkerCore.ts';

const mapId = process.argv[2] ?? 'customs';
const dir = `public/data/${mapId}/`;
const fakeFetch = (async (url: string) => {
  const name = String(url).slice(dir.length);
  try {
    const buf = readFileSync(dir + name);
    return new Response(buf, { status: 200 });
  } catch {
    return new Response('', { status: 404 });
  }
}) as typeof fetch;

const state: LoadedData = await loadData(fakeFetch, dir, () => {}, mapId !== 'customs');
const { data } = state;
const grid = ('layers' in state.grid ? state.grid.layers[0] : state.grid) as CostGrid;
const spawns = data.pois.filter((p) => p.kind === 'spawn');
const routeCount = (taskIds: string[]) =>
  data.quests.filter((q) => taskIds.includes(q.id)).flatMap((q) => q.objectives).filter((o) => o.kind === 'route').length;

let runs = 0;
let blockedPoints = 0;
let points = 0;
let noExit = 0;
const unreachable = new Set<string>();
let worst = { ms: 0, label: '' };
const run = (taskIds: string[], label: string) => {
  for (const s of spawns) {
    const t0 = performance.now();
    const r = handlePlan(state, { type: 'plan', requestId: 0, spawnPoiId: s.id, taskIds, doneObjectiveIds: [] });
    const ms = performance.now() - t0;
    runs++;
    if (ms > worst.ms) worst = { ms, label: `${label} · spawn ${s.id} · route 목표 ${routeCount(taskIds)}` };
    if (r.exitPoiId === null) noExit++;
    for (const u of r.unreachable) unreachable.add(u);
    for (const leg of r.legs) {
      for (const p of leg) {
        points++;
        if (costAt(grid, Math.floor(p.sx / (grid.cellSize ?? 1)), Math.floor(p.sy / (grid.cellSize ?? 1))) === 0) blockedPoints++;
      }
    }
  }
};

// 1) 퀘스트 하나씩
for (const q of data.quests) run([q.id], `quest ${q.name}`);
const single = { runs, worst: { ...worst } };
// 2) route 목표가 25개 안팎이 되도록 퀘스트를 앞에서부터 묶은 세트들
const bundles: string[][] = [];
let cur: string[] = [];
for (const q of data.quests) {
  cur.push(q.id);
  if (routeCount(cur) >= 25) {
    bundles.push(cur);
    cur = [];
  }
}
if (cur.length) bundles.push(cur);
worst = { ms: 0, label: '' };
bundles.forEach((b, i) => run(b, `bundle ${i}`));
const bundleWorst = { ...worst };
console.log(JSON.stringify({
  mapId,
  quests: data.quests.length,
  spawns: spawns.length,
  runs,
  points,
  blockedPoints,
  noExit,
  unreachable: [...unreachable],
  singleWorst: single.worst,
  bundles: bundles.map((b) => routeCount(b)),
  bundleWorst,
}, null, 1));
