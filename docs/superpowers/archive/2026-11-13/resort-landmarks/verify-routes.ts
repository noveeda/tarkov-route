// 실제 데이터로 리조트 루트를 계산해, 경로가 벽 칸(통과 불가)을 지나지 않는지 확인하고 층별 그림을 남긴다.
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { handlePlan, loadData } from '../../../src/engine/questWorkerCore.ts';
import { isLayered } from '../../../src/engine/layered.ts';
import { parseWalls } from '../../../src/engine/walls.ts';
const state = await loadData(fetch, 'http://localhost:5175/data/shoreline/');
if (!isLayered(state.grid)) throw new Error('층 격자가 없습니다');
const lg = state.grid;
const fl = lg.layers[1];
const inExtent = (p: { sx: number; sy: number }) => p.sx >= fl.originCol && p.sy >= fl.originRow && p.sx < fl.originCol + fl.grid.width && p.sy < fl.originRow + fl.grid.height;
const data = state.data as any;
const resortPois = new Set(data.pois.filter((p: any) => p.kind === 'objective' && inExtent(p)).map((p: any) => p.id));
const taskIds = data.quests.filter((q: any) => q.objectives.some((o: any) => o.candidates.some((c: number) => resortPois.has(c)))).map((q: any) => q.id) as string[];
console.log(`리조트 미션이 있는 퀘스트 ${taskIds.length}개`);
const layerOf = new Map(lg.layers.map((l, i) => [l.key, i]));
let steps = 0, bad = 0, maxMs = 0, stopsMax = 0;
const spawns = data.pois.filter((p: any) => p.kind === 'spawn');
let sample: any = null;
for (const s of spawns) {
  const t0 = performance.now();
  const route = handlePlan(state, { type: 'plan', requestId: 1, spawnPoiId: s.id, taskIds, doneObjectiveIds: [] });
  maxMs = Math.max(maxMs, performance.now() - t0);
  stopsMax = Math.max(stopsMax, route.stops.length);
  if (!sample && route.stops.length > 0) sample = route;
  for (const leg of route.legs) {
    for (let i = 0; i < leg.length; i++) {
      const p = leg[i];
      const l = lg.layers[layerOf.get(p.floor)!];
      const [c, r] = [Math.floor(p.sx) - l.originCol, Math.floor(p.sy) - l.originRow];
      const cost = (cc: number, rr: number) => l.grid.costs[rr * l.grid.width + cc];
      steps++;
      if (cost(c, r) === 0) { bad++; continue; }
      const q = leg[i + 1];
      if (!q || q.floor !== p.floor) continue;
      const [c2, r2] = [Math.floor(q.sx) - l.originCol, Math.floor(q.sy) - l.originRow];
      if (Math.abs(c2 - c) > 1 || Math.abs(r2 - r) > 1) bad++;
      else if (c2 !== c && r2 !== r && (cost(c2, r) === 0 || cost(c, r2) === 0)) bad++;
    }
  }
}
console.log(`스폰 ${spawns.length}곳 × 퀘스트 ${taskIds.length}개: 정류장 최대 ${stopsMax}, 계산 최대 ${Math.round(maxMs)} ms, 경로 점 ${steps}개 중 벽·막힌 칸을 지나거나 건너뛴 점 ${bad}개`);
// 그림: 층별 통과 가능 칸 + 벽 + 문 + 표본 루트
const walls = parseWalls(readFileSync('src/maps/shoreline-resort-walls.json', 'utf8'));
const S = 8;
for (const [k, l] of lg.layers.entries()) {
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${fl.grid.width * S}" height="${fl.grid.height * S}" viewBox="${fl.originCol} ${fl.originRow} ${fl.grid.width} ${fl.grid.height}"><rect x="${fl.originCol}" y="${fl.originRow}" width="${fl.grid.width}" height="${fl.grid.height}" fill="#111"/>`;
  for (let r = 0; r < fl.grid.height; r++) for (let c = 0; c < fl.grid.width; c++) {
    const [gc, gr] = [c + fl.originCol, r + fl.originRow];
    const v = l.grid.costs[(gr - l.originRow) * l.grid.width + gc - l.originCol];
    if (v) out += `<rect x="${gc}" y="${gr}" width="1.02" height="1.02" fill="${v === 20 ? '#777' : '#aaa'}"/>`;
  }
  for (const s of walls.floors[l.key].walls) out += `<line x1="${s.a.sx}" y1="${s.a.sy}" x2="${s.b.sx}" y2="${s.b.sy}" stroke="#c00" stroke-width="0.3"/>`;
  for (const s of walls.floors[l.key].doors) out += `<line x1="${s.a.sx}" y1="${s.a.sy}" x2="${s.b.sx}" y2="${s.b.sy}" stroke="#0c0" stroke-width="0.45"/>`;
  for (const leg of sample.legs) {
    let run: string[] = [];
    const flush = () => { if (run.length > 1) out += `<polyline points="${run.join(' ')}" fill="none" stroke="#fc0" stroke-width="0.5"/>`; run = []; };
    for (const p of leg) { if (p.floor === l.key) run.push(`${p.sx},${p.sy}`); else flush(); }
    flush();
  }
  sample.stops.forEach((st: any, i: number) => {
    const p = data.pois[st.poiId];
    const key = ({ 지상: '1', 지하: 'U', '2층': '2', '3층': '3' } as any)[p.floor];
    if (key === l.key && inExtent(p)) out += `<circle cx="${p.sx}" cy="${p.sy}" r="1" fill="#06f"/><text x="${p.sx + 1.2}" y="${p.sy + 1}" font-size="3" fill="#fff">${i + 1}</text>`;
  });
  out += '</svg>';
  writeFileSync(`data/raw/captures/walls-auto-route-${l.key}.png`, new Resvg(out, { font: { loadSystemFonts: true } }).render().asPng());
  void k;
}
console.log('그림: data/raw/captures/walls-auto-route-{U,1,2,3}.png (회색 = 통과 가능, 빨강 = 벽, 초록 = 문, 노랑 = 루트)');
