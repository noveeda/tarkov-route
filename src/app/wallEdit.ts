import type { FloorKey } from '../engine/layered.ts';
import type { FloorWalls, ResortWalls, Seg } from '../engine/walls.ts';

// ?edit=walls 벽·문 편집 도구의 순수 도우미(개발 서버 전용).

type Pt = { sx: number; sy: number };
export type SegKind = 'walls' | 'doors';
export type Pick = { kind: SegKind; index: number };

// Shift를 누르고 그리면 더 많이 움직인 축으로 수평·수직을 고정한다.
export function axisLock(a: Pt, p: Pt): Pt {
  return Math.abs(p.sx - a.sx) >= Math.abs(p.sy - a.sy) ? { sx: p.sx, sy: a.sy } : { sx: a.sx, sy: p.sy };
}

function distToSeg(p: Pt, s: Seg): number {
  const [dx, dy] = [s.b.sx - s.a.sx, s.b.sy - s.a.sy];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.sx - s.a.sx) * dx + (p.sy - s.a.sy) * dy) / len2));
  return Math.hypot(p.sx - (s.a.sx + t * dx), p.sy - (s.a.sy + t * dy));
}

// 누른 점에서 tolerance(m) 안의 가장 가까운 선분. 없으면 null.
export function pickSegment(fw: FloorWalls, p: Pt, tolerance: number): Pick | null {
  let best: Pick | null = null;
  let bestD = tolerance;
  for (const kind of ['walls', 'doors'] as const) {
    fw[kind].forEach((s, index) => {
      const d = distToSeg(p, s);
      if (d <= bestD) [best, bestD] = [{ kind, index }, d];
    });
  }
  return best;
}

const ENTRANCE_WIDTH_M = 1.5; // 출입구 폭
const ENTRANCE_SNAP_M = 3; // 외벽에서 이보다 멀리 누르면 무시한다
const ENTRANCE_PICK_M = 1; // 출입구에서 이 거리 안을 누르면 그 출입구를 지운다

// 누른 점에서 가장 가까운 외벽 선분 위의 폭 1.5m 출입구(선분 밖으로 나가지 않게 당긴다). 3m 넘게 떨어지면 null.
export function placeEntrance(exterior: Seg[], p: Pt): Seg | null {
  let best: Seg | null = null;
  let bestD = ENTRANCE_SNAP_M;
  for (const s of exterior) {
    const d = distToSeg(p, s);
    if (d <= bestD) [best, bestD] = [s, d];
  }
  if (!best) return null;
  const s: Seg = best;
  const [dx, dy] = [s.b.sx - s.a.sx, s.b.sy - s.a.sy];
  const len = Math.hypot(dx, dy);
  if (len === 0) return null;
  const [ux, uy] = [dx / len, dy / len];
  const half = ENTRANCE_WIDTH_M / 2;
  const along = (p.sx - s.a.sx) * ux + (p.sy - s.a.sy) * uy;
  const mid = len <= ENTRANCE_WIDTH_M ? len / 2 : Math.max(half, Math.min(len - half, along));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const at = (t: number) => ({ sx: r2(s.a.sx + ux * t), sy: r2(s.a.sy + uy * t) });
  return { a: at(mid - half), b: at(mid + half) };
}

export type EditState = { walls: ResortWalls; history: ResortWalls[]; selected: Pick | null; dirty: boolean };
export type EditAction =
  | { type: 'add'; floor: FloorKey; kind: SegKind; seg: Seg }
  | { type: 'select'; pick: Pick | null }
  | { type: 'removeSelected'; floor: FloorKey }
  | { type: 'toggleReviewed'; floor: FloorKey }
  | { type: 'toggleEntrance'; floor: FloorKey; p: Pt }
  | { type: 'undo' }
  | { type: 'saved' };

export function initialEdit(walls: ResortWalls): EditState {
  return { walls, history: [], selected: null, dirty: false };
}

// 한 층만 바꾼 새 묶음(원본은 그대로).
function withFloor(w: ResortWalls, floor: FloorKey, f: FloorWalls): ResortWalls {
  return { ...w, floors: { ...w.floors, [floor]: f } };
}

function commit(s: EditState, walls: ResortWalls): EditState {
  return { walls, history: [...s.history, s.walls], selected: null, dirty: true };
}

export function editReducer(s: EditState, a: EditAction): EditState {
  switch (a.type) {
    case 'add': {
      if (a.seg.a.sx === a.seg.b.sx && a.seg.a.sy === a.seg.b.sy) return s;
      const f = s.walls.floors[a.floor];
      return commit(s, withFloor(s.walls, a.floor, { ...f, [a.kind]: [...f[a.kind], a.seg] }));
    }
    case 'select':
      return { ...s, selected: a.pick };
    case 'removeSelected': {
      if (!s.selected) return s;
      const f = s.walls.floors[a.floor];
      const { kind, index } = s.selected;
      return commit(s, withFloor(s.walls, a.floor, { ...f, [kind]: f[kind].filter((_, i) => i !== index) }));
    }
    case 'toggleReviewed': {
      const f = s.walls.floors[a.floor];
      return commit(s, withFloor(s.walls, a.floor, { ...f, status: f.status === 'reviewed' ? 'auto' : 'reviewed' }));
    }
    case 'toggleEntrance': {
      const f = s.walls.floors[a.floor];
      const entrances = f.entrances ?? [];
      const hit = entrances.findIndex((e) => distToSeg(a.p, e) <= ENTRANCE_PICK_M);
      if (hit !== -1) return commit(s, withFloor(s.walls, a.floor, { ...f, entrances: entrances.filter((_, i) => i !== hit) }));
      const seg = placeEntrance(f.exterior ?? [], a.p);
      return seg ? commit(s, withFloor(s.walls, a.floor, { ...f, entrances: [...entrances, seg] })) : s;
    }
    case 'undo': {
      const prev = s.history.at(-1);
      return prev ? { walls: prev, history: s.history.slice(0, -1), selected: null, dirty: true } : s;
    }
    case 'saved':
      return { ...s, dirty: false };
  }
}
