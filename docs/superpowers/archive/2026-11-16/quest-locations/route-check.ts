// 위키 기준 퀘스트 맵 실데이터 루트 검사: 맵 퀘스트 × 스폰 무리 전체. 막힌 칸(비용 0)을 지나는 경로 점 수와 계산 시간.
// 실행: npx tsx .superpowers/sdd/2026-11-16-quest-locations/route-check.ts [mapId]
import { readFileSync } from 'node:fs';
import { costAt, type CostGrid } from '../../../src/engine/grid.ts';
import { handlePlan, loadData, type LoadedData } from '../../../src/engine/questWorkerCore.ts';

const mapId = process.argv[2] ?? 'factory';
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

const state: LoadedData = await loadData(fakeFetch, dir, () => {}, mapId === 'shoreline');
const { data } = state;
// 층 격자(쇼어라인 리조트)면 점의 층 격자에서 본다(층 격자 원점만큼 칸을 옮김). 아니면 지상 격자 하나.
const layers = 'layers' in state.grid ? state.grid.layers : [{ key: '지상', grid: state.grid as CostGrid, originCol: 0, originRow: 0 }];
const blockedAt = (p: { sx: number; sy: number; floor?: string }) => {
  const l = layers.find((x) => x.key === (p.floor ?? '지상')) ?? layers[0];
  const cs = l.grid.cellSize ?? 1;
  return costAt(l.grid, Math.floor(p.sx / cs) - l.originCol, Math.floor(p.sy / cs) - l.originRow) === 0;
};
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
        if (blockedAt(p)) blockedPoints++;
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
