// 실제 데이터로 리조트 루트를 계산해, 경로가 벽 칸(통과 불가)을 지나지 않는지 확인하고 층별 그림을 남긴다.
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { handlePlan, loadData } from '../../../src/engine/questWorkerCore.ts';
import { isLayered } from '../../../src/engine/layered.ts';
import { parseWalls, supercoverCells } from '../../../src/engine/walls.ts';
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
const W1 = parseWalls(readFileSync('src/maps/shoreline-resort-walls.json', 'utf8')).floors['1'];
const cellsOf = (segs: any[]) => new Set(segs.flatMap((s) => supercoverCells(s, 1).map(([c, r]) => `${c},${r}`)));
const extCells = cellsOf(W1.exterior ?? []);
const entCellIdx = new Map<string, number>();
(W1.entrances ?? []).forEach((e, i) => { for (const [c, r] of supercoverCells(e, 1)) entCellIdx.set(`${c},${r}`, i + 1); });
const entUse = new Map<number, number>();
let extHit = 0, extNonEntrance = 0;
// 봉인 확인: 출입구 칸을 닫은 지상 격자에서 서관 계단 칸(708,329)부터 4방향으로 퍼져 바깥 칸(700,350)에 닿는지.
{
  const g = lg.layers[0];
  const closed = g.grid.costs.slice();
  for (const k of entCellIdx.keys()) { const [c, r] = k.split(',').map(Number); closed[(r - g.originRow) * g.grid.width + c - g.originCol] = 0; }
  const reach = (costs: Uint8Array) => {
    const seen = new Uint8Array(costs.length); const st = [(329 - g.originRow) * g.grid.width + 708 - g.originCol]; seen[st[0]] = 1; let n = 0;
    while (st.length) { const i = st.pop()!; n++; const c = i % g.grid.width, r = (i / g.grid.width) | 0;
      for (const [cc, rr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) { if (cc < 0 || rr < 0 || cc >= g.grid.width || rr >= g.grid.height) continue; const j = rr * g.grid.width + cc; if (!seen[j] && costs[j]) { seen[j] = 1; st.push(j); } } }
    return { seen, n };
  };
  const out = (700 - g.originRow) >= 0 ? (350 - g.originRow) * g.grid.width + 700 - g.originCol : -1;
  const a = reach(closed), b = reach(g.grid.costs);
  console.log(`봉인: 출입구를 닫으면 서관 계단에서 닿는 1층 칸 ${a.n}, 바깥(700,350) ${a.seen[out] ? '닿음(새는 곳 있음)' : '안 닿음'} / 출입구를 열면 ${b.n}, 바깥 ${b.seen[out] ? '닿음' : '안 닿음'}`);
}
let steps = 0, bad = 0, maxMs = 0, stopsMax = 0;
const spawns = data.pois.filter((p: any) => p.kind === 'spawn');
let sample: any = null;
for (const s of spawns) {
  const t0 = performance.now();
  const route = handlePlan(state, { type: 'plan', requestId: 1, spawnPoiId: s.id, taskIds, doneObjectiveIds: [] });
  maxMs = Math.max(maxMs, performance.now() - t0);
  stopsMax = Math.max(stopsMax, route.stops.length);
  const ent1 = route.legs.flat().filter((p: any) => p.floor === '1' && entCellIdx.has(`${Math.floor(p.sx)},${Math.floor(p.sy)}`)).length;
  if (route.stops.length > 0 && (!sample || ent1 > sample.ent1)) sample = { ...route, ent1, spawn: s.label ?? s.id };
  for (const leg of route.legs) {
    for (let i = 0; i < leg.length; i++) {
      const p = leg[i];
      const l = lg.layers[layerOf.get(p.floor)!];
      const [c, r] = [Math.floor(p.sx) - l.originCol, Math.floor(p.sy) - l.originRow];
      const cost = (cc: number, rr: number) => l.grid.costs[rr * l.grid.width + cc];
      steps++;
      if (cost(c, r) === 0) { bad++; continue; }
      if (p.floor === '1') {
        const key = `${c + l.originCol},${r + l.originRow}`;
        if (extCells.has(key)) {
          extHit++;
          const e = entCellIdx.get(key);
          if (e) { const prev = leg[i - 1]; const pk = prev && `${Math.floor(prev.sx)},${Math.floor(prev.sy)}`; if (pk !== key) entUse.set(e, (entUse.get(e) ?? 0) + 1); }
          else extNonEntrance++;
        }
      }
      const q = leg[i + 1];
      if (!q || q.floor !== p.floor) continue;
      const [c2, r2] = [Math.floor(q.sx) - l.originCol, Math.floor(q.sy) - l.originRow];
      if (Math.abs(c2 - c) > 1 || Math.abs(r2 - r) > 1) bad++;
      else if (c2 !== c && r2 !== r && (cost(c2, r) === 0 || cost(c, r2) === 0)) bad++;
    }
  }
}
console.log(`1층 경로 점 중 외벽 칸 ${extHit}개, 그중 출입구가 아닌 칸 ${extNonEntrance}개. 출입구별 통과 횟수: ${[...Array((W1.entrances ?? []).length)].map((_, i) => `${i + 1}:${entUse.get(i + 1) ?? 0}`).join(' ')}`);
console.log(`캡처 루트: 스폰 ${sample.spawn}, 1층 출입구 칸 지나는 점 ${sample.ent1}`);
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
  if (l.key === '1') {
    for (const e of walls.floors['1'].exterior ?? []) out += `<line x1="${e.a.sx}" y1="${e.a.sy}" x2="${e.b.sx}" y2="${e.b.sy}" stroke="#f80" stroke-width="0.35"/>`;
    for (const e of walls.floors['1'].entrances ?? []) out += `<line x1="${e.a.sx}" y1="${e.a.sy}" x2="${e.b.sx}" y2="${e.b.sy}" stroke="#3f6" stroke-width="1.1"/>`;
    (walls.floors['1'].entrances ?? []).forEach((e, i) => { out += `<text x="${(e.a.sx + e.b.sx) / 2 + 1}" y="${(e.a.sy + e.b.sy) / 2 - 1}" font-size="3.5" fill="#3f6">E${i + 1}</text>`; });
  }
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
  writeFileSync(`data/raw/captures/walls-exterior-route-${l.key}.png`, new Resvg(out, { font: { loadSystemFonts: true } }).render().asPng());
  void k;
}
console.log('그림: data/raw/captures/walls-exterior-route-{U,1,2,3}.png (회색 = 통과 가능, 빨강 = 벽, 초록 = 문, 주황 = 외벽, 연두 = 출입구, 노랑 = 루트)');
