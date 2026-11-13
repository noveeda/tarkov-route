import type { Poi } from '../src/data/types.ts';
import { walkableComponents } from '../src/engine/components.ts';
import { svgToCell } from '../src/engine/coords.ts';
import { snapToWalkable } from '../src/engine/dijkstra.ts';
import { MinHeap } from '../src/engine/heap.ts';
import { layerIndex, type FloorKey, type LayerCell, type LayeredGrid } from '../src/engine/layered.ts';
import { bakeApplied, bakeWalls, type Door, type ResortWalls, type Seg } from '../src/engine/walls.ts';
import { FLOOR_LABEL } from '../src/maps/shoreline-resort.ts';
import { FLOOR_SNAP_RADIUS_M } from './build-distance-matrix.ts';

// 리조트 벽의 문을 사람 손 없이 정한다(사용자 결정, 2026-11-11).
//   1) 초안 벽이 끊긴 자리 = 문(gapDoors)
//   2) 그래도 닫힌 영역에 미션 지점·계단 링크 끝이 있으면 가장 가까운 벽 한 칸을 뚫는다(openSealedRooms)

const JOIN_M = 0.3; // 초안이 같은 선으로 합치는 거리. 이보다 길게 끊긴 자리부터 문이다
const DOOR_MAX_M = 3; // 이보다 길게 끊긴 자리는 문이 아니라 트인 곳이다(1m 칸에서도 막히지 않는다)

const round2 = (v: number) => Math.round(v * 100) / 100;

// 같은 선 위(위치 차 0.3m 이하)에서 이웃한 두 벽 사이가 0.3m 넘게, 3m 이하로 끊겨 있으면 그 자리를 문으로 본다.
// 끊긴 자리를 수직 방향 벽이 지나거나 닿으면 벽이 만나는 자리이므로 문이 아니다. 수평·수직 벽만 본다(초안은 모두 그렇다).
export function gapDoors(walls: Seg[]): Door[] {
  type Line = { vertical: boolean; at: number; from: number; to: number };
  const lines: Line[] = [];
  for (const s of walls) {
    if (s.a.sx === s.b.sx) lines.push({ vertical: true, at: s.a.sx, from: Math.min(s.a.sy, s.b.sy), to: Math.max(s.a.sy, s.b.sy) });
    else if (s.a.sy === s.b.sy) lines.push({ vertical: false, at: s.a.sy, from: Math.min(s.a.sx, s.b.sx), to: Math.max(s.a.sx, s.b.sx) });
  }
  const doors: Door[] = [];
  for (const vertical of [true, false]) {
    const same = lines.filter((l) => l.vertical === vertical).sort((a, b) => a.at - b.at || a.from - b.from);
    const across = lines.filter((l) => l.vertical !== vertical);
    for (const l of same) {
      // 같은 선 위에서 l 다음에 오는 가장 가까운 벽.
      let next: Line | null = null;
      for (const o of same) {
        if (o !== l && Math.abs(o.at - l.at) <= JOIN_M && o.from >= l.to && (!next || o.from < next.from)) next = o;
      }
      if (!next) continue;
      const [from, to, at] = [l.to, next.from, (l.at + next.at) / 2];
      if (to - from <= JOIN_M + 1e-9 || to - from > DOOR_MAX_M + 1e-9) continue;
      const crossed = across.some((p) => p.at > from - JOIN_M && p.at < to + JOIN_M && p.from <= at + JOIN_M && p.to >= at - JOIN_M);
      if (crossed) continue;
      const [a, b] = vertical ? [{ sx: at, sy: from }, { sx: at, sy: to }] : [{ sx: from, sy: at }, { sx: to, sy: at }];
      doors.push({ a: { sx: round2(a.sx), sy: round2(a.sy) }, b: { sx: round2(b.sx), sy: round2(b.sy) }, source: 'gap' });
    }
  }
  return doors;
}

function bakeAll(base: LayeredGrid, walls: ResortWalls): LayeredGrid {
  return {
    links: base.links,
    layers: base.layers.map((l) => ({ ...l, grid: bakeApplied(l.grid, l.originCol, l.originRow, walls, l.key) })),
  };
}

export type OpenTarget = { name: string; cell: LayerCell };
export type Unreached = { name: string; reason: string };

// base: 벽을 굽지 않은 층 격자 묶음. 벽을 구웠을 때 targets의 칸이 주 연결 지역(가장 큰 덩어리)에 닿지 않으면,
// 그 칸에서 주 연결 지역까지 벽 칸을 가장 적게 지나고 그중 가장 가까운 길의 벽 칸을 한 칸짜리 문(source 'auto')으로 뚫는다.
// 원래 0인 칸(잠긴 방, 바닥 밖)과 외벽 칸은 지나지 않는다. 그런 칸으로만 막힌 지점은 unreached로 돌려준다. walls는 바꾸지 않는다.
export function openSealedRooms(base: LayeredGrid, walls: ResortWalls, targets: OpenTarget[]): { walls: ResortWalls; unreached: Unreached[] } {
  let out = walls;
  const unreached: Unreached[] = [];
  for (const t of targets) {
    const lg = bakeAll(base, out);
    const { labels, largest } = walkableComponents(lg);
    const first = layerIndex(lg, { layer: t.cell.layer, col: 0, row: 0 });
    const layer = base.layers[t.cell.layer];
    const { width, height, cellSize } = layer.grid;
    const baked = lg.layers[t.cell.layer].grid.costs;
    // 외벽 칸(외벽을 빼고 구우면 열리는 칸)은 뚫지 않는다. 외벽 너머로만 나갈 수 있으면 알리기만 한다.
    const { exterior: _ext, ...inside } = out.floors[layer.key];
    const noExterior = bakeWalls(layer.grid, layer.originCol, layer.originRow, inside).costs;
    const blocked = (i: number) => layer.grid.costs[i] === 0 || (baked[i] === 0 && noExterior[i] !== 0);
    const start = t.cell.row * width + t.cell.col;
    if (labels[first + start] === largest) continue;
    if (layer.grid.costs[start] === 0) {
      unreached.push({ name: t.name, reason: '잠긴 방이거나 바닥 밖' });
      continue;
    }
    // 벽 칸 하나의 값이 어떤 걸음 수보다 크므로, 벽 칸 수가 먼저고 걸음 수가 다음이다. 직선 4방향만 간다.
    const WALL = width * height;
    const cost = new Float64Array(width * height).fill(Infinity);
    const prev = new Int32Array(width * height).fill(-1);
    const done = new Uint8Array(width * height);
    const heap = new MinHeap();
    cost[start] = 0;
    heap.push(start, 0);
    let goal = -1;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (done[cur]) continue;
      done[cur] = 1;
      if (labels[first + cur] === largest) {
        goal = cur;
        break;
      }
      const row = (cur / width) | 0;
      const col = cur - row * width;
      const visit = (next: number) => {
        if (blocked(next)) return;
        const c = cost[cur] + 1 + (baked[next] === 0 ? WALL : 0);
        if (c < cost[next]) {
          cost[next] = c;
          prev[next] = cur;
          heap.push(next, c);
        }
      };
      if (col > 0) visit(cur - 1);
      if (col < width - 1) visit(cur + 1);
      if (row > 0) visit(cur - width);
      if (row < height - 1) visit(cur + width);
    }
    if (goal === -1) {
      unreached.push({ name: t.name, reason: '주 연결 지역과의 사이가 잠긴 방·바닥 밖·외벽으로 막혀 있음' });
      continue;
    }
    const doors: Door[] = [];
    for (let i = goal; i !== -1; i = prev[i]) {
      if (baked[i] !== 0) continue;
      const row = (i / width) | 0;
      const [gc, gr] = [i - row * width + layer.originCol, row + layer.originRow];
      // 칸 가운데의 짧은 선분: 구우면 이 칸 하나만 열린다.
      doors.push({ a: { sx: (gc + 0.25) * cellSize, sy: (gr + 0.5) * cellSize }, b: { sx: (gc + 0.75) * cellSize, sy: (gr + 0.5) * cellSize }, source: 'auto' });
    }
    const f = out.floors[layer.key];
    out = { ...out, floors: { ...out.floors, [layer.key]: { ...f, doors: [...f.doors, ...doors] } } };
  }
  return { walls: out, unreached };
}

// 4층은 층 격자가 없는 커스텀에만 있다.
const FLOOR_KEY: Record<Poi['floor'], FloorKey> = { 지상: '1', 지하: 'U', '2층': '2', '3층': '3', '4층': '3' };

// 닫혀 있으면 열어 줄 칸: 계단 링크 양 끝과 리조트 범위(층 격자 범위) 안의 지점.
// 지점은 거리 행렬(build-distance-matrix.ts)과 같은 규칙으로 자기 층의 칸에 둔다: 지점의 위치에서 10m 안의 가장 가까운 열린 칸.
// 다만 주 연결 지역만 보지 않고 닫힌 영역의 칸도 고른다. 그 칸이 닫혀 있으면 openSealedRooms가 열고, 그 뒤 행렬이 같은 칸으로 옮긴다.
// 벽 칸 위의 지점은 지점이 있는 쪽 방, 잠긴 방·바닥 밖의 지점은 가장 가까운 방의 칸이 된다.
// 그 층 격자가 없거나 10m 안에 열린 칸이 없는 지점은 skipped로 돌려준다(행렬이 지상에 둔다).
export function resortTargets(base: LayeredGrid, walls: ResortWalls, pois: Poi[]): { targets: OpenTarget[]; skipped: Unreached[] } {
  const lg = bakeAll(base, walls);
  const targets: OpenTarget[] = [];
  const skipped: Unreached[] = [];
  for (const link of base.links) {
    for (const cell of [link.a, link.b]) targets.push({ name: `계단 ${link.stair} ${FLOOR_LABEL[base.layers[cell.layer].key]}`, cell });
  }
  const extent = base.layers[1]; // 0번은 지상 격자, 나머지 층은 모두 같은 리조트 범위다
  if (!extent) return { targets, skipped };
  const { cellSize } = extent.grid;
  for (const p of pois) {
    const raw = svgToCell(p.sx, p.sy, cellSize);
    const [ec, er] = [raw.col - extent.originCol, raw.row - extent.originRow];
    if (ec < 0 || er < 0 || ec >= extent.grid.width || er >= extent.grid.height) continue;
    const name = `#${p.id} ${p.label}`;
    const index = base.layers.findIndex((l) => l.key === FLOOR_KEY[p.floor]);
    const layer = base.layers[index];
    if (!layer) {
      skipped.push({ name, reason: `${p.floor} 층 격자 없음` });
      continue;
    }
    const at = { x: p.sx / cellSize - layer.originCol, y: p.sy / cellSize - layer.originRow };
    const cell = snapToWalkable(lg.layers[index].grid, raw.col - layer.originCol, raw.row - layer.originRow, FLOOR_SNAP_RADIUS_M / cellSize, undefined, at);
    if (cell) targets.push({ name, cell: { layer: index, ...cell } });
    else skipped.push({ name, reason: `${p.floor} 바닥에서 ${FLOOR_SNAP_RADIUS_M}m 넘게 떨어짐` });
  }
  return { targets, skipped };
}
