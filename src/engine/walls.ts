import type { CostGrid } from './grid.ts';
import type { FloorKey } from './layered.ts';

// 리조트 층 안의 벽·문(src/maps/shoreline-resort-walls.json). 좌표는 SVG(1단위 = 1m).
// status: 'draft'는 격자에 넣지 않는다. 'auto'는 지도 파일에서 자동으로 정한 벽·문(draft:walls), 'reviewed'는 편집 도구로 확인한 층.
// 문의 source: 'gap' = 초안 벽이 끊긴 자리, 'auto' = 닫힌 영역을 열려고 뚫은 칸. 없으면 편집 도구로 그린 문.
// exterior: 외벽(1층만, 건물 외곽선 ∪ 1층 바닥의 바로 바깥 한 칸 고리 — draft-resort-walls.ts exteriorRing). entrances: 사용자가 편집 도구로 찍은 출입구. 출입구가 하나도 없으면 외벽은 굽지 않는다
// (건물이 통째로 닫히는 것을 막음, 사용자 결정 2026-11-13).
export type Seg = { a: { sx: number; sy: number }; b: { sx: number; sy: number } };
export type Door = Seg & { source?: 'gap' | 'auto' };
export type FloorWalls = { status: 'draft' | 'auto' | 'reviewed'; walls: Seg[]; doors: Door[]; exterior?: Seg[]; entrances?: Seg[] };
export type ResortWalls = { version: 1; floors: Record<FloorKey, FloorWalls> };

const KEYS: FloorKey[] = ['U', '1', '2', '3'];
const EPS = 1e-9;

export function emptyWalls(): ResortWalls {
  const floors = {} as Record<FloorKey, FloorWalls>;
  for (const k of KEYS) floors[k] = { status: 'draft', walls: [], doors: [] };
  return { version: 1, floors };
}

// 선분이 지나는 칸(지상 격자 기준 [col, row]). 칸 모서리를 정확히 지나면 양옆 칸도 넣어
// 4방향으로 끊김 없는 띠가 된다(대각선 이동은 양옆 칸이 모두 열려야 하므로 벽 사이로 새지 않는다).
// 끝점이 칸 경계에 정확히 놓이면 그 너머 칸은 넣지 않는다.
export function supercoverCells(s: Seg, cellSize: number): Array<[number, number]> {
  const [x0, y0, x1, y1] = [s.a.sx / cellSize, s.a.sy / cellSize, s.b.sx / cellSize, s.b.sy / cellSize];
  const out: Array<[number, number]> = [];
  const seen = new Set<string>();
  const add = (c: number, r: number) => {
    const k = `${c},${r}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push([c, r]);
    }
  };
  let c = Math.floor(x0);
  let r = Math.floor(y0);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepC = Math.sign(dx);
  const stepR = Math.sign(dy);
  const tDeltaX = dx === 0 ? Infinity : 1 / Math.abs(dx);
  const tDeltaY = dy === 0 ? Infinity : 1 / Math.abs(dy);
  let tMaxX = dx === 0 ? Infinity : (stepC > 0 ? c + 1 - x0 : x0 - c) * tDeltaX;
  let tMaxY = dy === 0 ? Infinity : (stepR > 0 ? r + 1 - y0 : y0 - r) * tDeltaY;
  // 왼쪽·위로 가는데 시작점이 경계 위면 시작 칸은 선분 밖이다. 그래도 넣어 두는 쪽이 안전하다(벽이 조금 두꺼워질 뿐).
  add(c, r);
  while (Math.min(tMaxX, tMaxY) < 1 - EPS) {
    if (Math.abs(tMaxX - tMaxY) < EPS) {
      add(c + stepC, r);
      add(c, r + stepR);
      c += stepC;
      r += stepR;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    } else if (tMaxX < tMaxY) {
      c += stepC;
      tMaxX += tDeltaX;
    } else {
      r += stepR;
      tMaxY += tDeltaY;
    }
    add(c, r);
  }
  return out;
}

// 벽 선분 칸을 0(막힘)으로 굽고, 문 선분 칸을 원래 값으로 되돌린 새 격자. originCol·originRow는 층 격자의 원점(지상 격자 기준).
// 출입구가 있으면 그다음 외벽을 굽고 출입구 칸만 되돌린다(실내 문은 외벽을 열지 않는다).
// 원래 0인 칸(바닥 밖, 잠긴 방)은 문으로도 열리지 않는다.
export function bakeWalls(
  grid: CostGrid,
  originCol: number,
  originRow: number,
  fw: Pick<FloorWalls, 'walls' | 'doors' | 'exterior' | 'entrances'>,
): CostGrid {
  const costs = grid.costs.slice();
  const each = (segs: Seg[], f: (idx: number) => void) => {
    for (const s of segs) {
      for (const [gc, gr] of supercoverCells(s, grid.cellSize)) {
        const [col, row] = [gc - originCol, gr - originRow];
        if (col >= 0 && row >= 0 && col < grid.width && row < grid.height) f(row * grid.width + col);
      }
    }
  };
  each(fw.walls, (i) => (costs[i] = 0));
  each(fw.doors, (i) => (costs[i] = grid.costs[i]));
  if (fw.entrances?.length) {
    each(fw.exterior ?? [], (i) => (costs[i] = 0));
    each(fw.entrances, (i) => (costs[i] = grid.costs[i]));
  }
  return { ...grid, costs };
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const segText = (s: Door) =>
  JSON.stringify({ a: { sx: round2(s.a.sx), sy: round2(s.a.sy) }, b: { sx: round2(s.b.sx), sy: round2(s.b.sy) }, source: s.source });

// 사람이 고치고 diff로 보기 쉽게 선분 하나를 한 줄에 쓴다.
export function serializeWalls(w: ResortWalls): string {
  const list = (segs: Door[]) => (segs.length === 0 ? '[]' : `[\n${segs.map((s) => `        ${segText(s)}`).join(',\n')}\n      ]`);
  const floors = KEYS.map((k) => {
    const f = w.floors[k];
    const extra = (['exterior', 'entrances'] as const)
      .map((name) => (f[name] ? `,\n      "${name}": ${list(f[name])}` : ''))
      .join('');
    return `    "${k}": {\n      "status": "${f.status}",\n      "walls": ${list(f.walls)},\n      "doors": ${list(f.doors)}${extra}\n    }`;
  });
  return `{\n  "version": 1,\n  "floors": {\n${floors.join(',\n')}\n  }\n}\n`;
}

function parseSeg(v: unknown, where: string): Door {
  const s = v as Door;
  const ok = (p: unknown) => typeof p === 'object' && p !== null && Number.isFinite((p as { sx: number }).sx) && Number.isFinite((p as { sy: number }).sy);
  if (!s || !ok(s.a) || !ok(s.b)) throw new Error(`벽 파일 형식 오류: ${where}의 선분`);
  if (s.source !== undefined && s.source !== 'gap' && s.source !== 'auto') throw new Error(`벽 파일 형식 오류: ${where}의 source ${String(s.source)}`);
  const seg = { a: { sx: round2(s.a.sx), sy: round2(s.a.sy) }, b: { sx: round2(s.b.sx), sy: round2(s.b.sy) } };
  return s.source ? { ...seg, source: s.source } : seg;
}

// 없는 층은 빈 초안으로 채운다. 형식이 틀리면 멈춘다(빌드가 엉뚱한 벽을 굽지 않도록).
export function parseWalls(text: string): ResortWalls {
  const raw = JSON.parse(text) as { version?: unknown; floors?: Record<string, Partial<FloorWalls>> };
  if (raw.version !== 1) throw new Error(`벽 파일 형식 오류: version ${String(raw.version)}`);
  const out = emptyWalls();
  for (const k of KEYS) {
    const f = raw.floors?.[k];
    if (!f) continue;
    if (f.status !== 'draft' && f.status !== 'auto' && f.status !== 'reviewed') throw new Error(`벽 파일 형식 오류: ${k}층 status ${String(f.status)}`);
    out.floors[k] = {
      status: f.status,
      walls: (f.walls ?? []).map((s, i) => parseSeg(s, `${k}층 walls[${i}]`)),
      doors: (f.doors ?? []).map((s, i) => parseSeg(s, `${k}층 doors[${i}]`)),
    };
    for (const name of ['exterior', 'entrances'] as const) {
      const segs = f[name];
      if (segs) out.floors[k][name] = segs.map((s, i) => parseSeg(s, `${k}층 ${name}[${i}]`));
    }
  }
  return out;
}

// 자동으로 정했거나(auto) 사용자가 확인한(reviewed) 층만 굽는다. draft면 같은 격자를 돌려준다.
export function bakeApplied(grid: CostGrid, originCol: number, originRow: number, w: ResortWalls, key: FloorKey): CostGrid {
  const f = w.floors[key];
  return f.status === 'draft' ? grid : bakeWalls(grid, originCol, originRow, f);
}

export function wallStatus(w: ResortWalls): Record<FloorKey, FloorWalls['status']> {
  return { U: w.floors.U.status, 1: w.floors['1'].status, 2: w.floors['2'].status, 3: w.floors['3'].status };
}
