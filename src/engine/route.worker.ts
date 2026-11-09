import { SHORELINE } from '../maps/shoreline';
import { parseCostGrid, type CostGrid, type CostGridMeta } from './grid';
import { planRoute, type PlannedRoute, type RoutePoint } from './route';

export type PlanRequest = { type: 'plan'; start: RoutePoint; targets: RoutePoint[]; exits: RoutePoint[] };
export type PlanResponse = { type: 'result'; route: PlannedRoute; ms: number } | { type: 'error'; message: string };

async function fetchOk(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} 불러오기 실패: ${res.status}`);
  return res;
}

// Worker가 뜰 때 한 번만 받아 둔다.
const gridReady: Promise<CostGrid> = Promise.all([
  fetchOk('/data/shoreline/cost-grid.json').then((r) => r.json() as Promise<CostGridMeta>),
  fetchOk('/data/shoreline/cost-grid.bin').then((r) => r.arrayBuffer()),
]).then(([meta, buf]) => parseCostGrid(meta, buf));

function reply(msg: PlanResponse): void {
  self.postMessage(msg);
}

self.onmessage = async (e: MessageEvent<PlanRequest>) => {
  try {
    const grid = await gridReady;
    const t0 = performance.now();
    const route = planRoute(SHORELINE, grid, e.data.start, e.data.targets, e.data.exits);
    reply({ type: 'result', route, ms: performance.now() - t0 });
  } catch (err) {
    reply({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
