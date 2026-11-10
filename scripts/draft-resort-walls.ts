import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { FloorKey, FloorsMeta } from '../src/engine/layered.ts';
import { emptyWalls, serializeWalls, type Seg } from '../src/engine/walls.ts';
import { RESORT_STAIR_LAYERS, RESORT_WALLS_PATH } from '../src/maps/shoreline-resort.ts';
import { SHORELINE } from '../src/maps/shoreline.ts';
import { buildCostGrid } from './build-cost-grid.ts';

// 리조트 벽 초안. tarkov.dev Shoreline.svg의 층 바닥은 방 도형 여러 개로 되어 있고, 도형 사이에 폭 0.25m 안팎의 틈이 있다
// (2026-11-11 확인, 작업 1 Step 7). 그 틈을 벽으로 보고 선분으로 바꾼다. 문 자리는 지도에 없으므로 사용자가 편집 도구로 넣는다.
// 초안은 모든 층 status 'draft'라 격자에 들어가지 않는다. 이미 파일이 있으면 덮어쓰지 않는다(--force로 덮어씀).

const CELL = 0.25; // 래스터 칸 크기(m)
const MAX_GAP_CELLS = 4; // 이 폭(1m) 이하의 틈만 벽으로 본다
const MIN_LEN_M = 0.75; // 이보다 짧은 벽은 버린다
const JOIN_M = 0.3; // 같은 선 위에서 이 거리 이하로 끊긴 벽은 합친다(문 폭보다 훨씬 좁다)

type Run = { line: number; from: number; to: number }; // line = 열(세로 벽) 또는 행(가로 벽), [from, to] 칸

const round2 = (v: number) => Math.round(v * 100) / 100;

// filled: 바닥(방·잠긴 방·계단)을 칠한 칸. x0, y0: 래스터 (0,0) 칸 모서리의 SVG 좌표.
// stairs: 계단 칸. 한쪽이 계단인 틈은 계단으로 올라서는 곳이라 벽으로 보지 않는다.
export function wallSegmentsFromMask(
  filled: Uint8Array,
  w: number,
  h: number,
  cs: number,
  x0: number,
  y0: number,
  stairs?: Uint8Array,
): Seg[] {
  const F = (c: number, r: number) => c >= 0 && r >= 0 && c < w && r < h && filled[r * w + c] !== 0;
  // 빈 칸에서 한 방향으로 가장 가까운 칠한 칸까지의 칸 수(MAX_GAP_CELLS 넘거나 그 칸이 계단이면 Infinity).
  const reach = (c: number, r: number, dc: number, dr: number) => {
    for (let k = 1; k <= MAX_GAP_CELLS; k++) {
      const [cc, rr] = [c + dc * k, r + dr * k];
      if (F(cc, rr)) return stairs?.[rr * w + cc] ? Infinity : k;
    }
    return Infinity;
  };
  // 세로 벽 칸: 좌우가 1m 이하 틈으로 바닥에 막힌 빈 칸. 가로 벽 칸: 위아래가 그런 빈 칸.
  const gapAcross = (c: number, r: number, dc: number, dr: number) =>
    !F(c, r) && reach(c, r, -dc, -dr) + reach(c, r, dc, dr) - 1 <= MAX_GAP_CELLS;

  const runsOf = (vertical: boolean): Run[] => {
    const runs: Run[] = [];
    const lines = vertical ? w : h;
    const len = vertical ? h : w;
    for (let line = 0; line < lines; line++) {
      let start = -1;
      for (let i = 0; i <= len; i++) {
        const on =
          i < len && (vertical ? gapAcross(line, i, 1, 0) : gapAcross(i, line, 0, 1));
        if (on && start === -1) start = i;
        if (!on && start !== -1) {
          runs.push({ line, from: start, to: i - 1 });
          start = -1;
        }
      }
    }
    return runs;
  };

  // 이웃한 줄(두께 방향)에서 겹치는 칸 묶음을 하나로 합친다. 선 위치는 칸 수로 가중한 평균.
  const thicken = (runs: Run[]) => {
    const parent = runs.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < runs.length; i++) {
      for (let j = i + 1; j < runs.length; j++) {
        const [a, b] = [runs[i], runs[j]];
        if (Math.abs(a.line - b.line) === 1 && a.from <= b.to && b.from <= a.to) parent[find(j)] = find(i);
      }
    }
    const groups = new Map<number, Run[]>();
    runs.forEach((r, i) => {
      const g = groups.get(find(i));
      if (g) g.push(r);
      else groups.set(find(i), [r]);
    });
    return [...groups.values()].map((g) => {
      const n = g.reduce((s, r) => s + r.to - r.from + 1, 0);
      return {
        at: g.reduce((s, r) => s + (r.line + 0.5) * (r.to - r.from + 1), 0) / n,
        from: Math.min(...g.map((r) => r.from)),
        to: Math.max(...g.map((r) => r.to)) + 1,
      };
    });
  };

  // 같은 선 위(위치 차 JOIN_M 이하)에서 JOIN_M 이하로 끊기거나 겹치는 선분을 합친다.
  const join = (lines: Array<{ at: number; from: number; to: number }>) => {
    const sorted = lines.map((l) => ({ at: l.at * cs, from: l.from * cs, to: l.to * cs })).sort((a, b) => a.at - b.at || a.from - b.from);
    const out: typeof sorted = [];
    for (const l of sorted) {
      const hit = out.find((o) => Math.abs(o.at - l.at) <= JOIN_M && l.from <= o.to + JOIN_M && o.from <= l.to + JOIN_M);
      if (hit) {
        const [la, lb] = [hit.to - hit.from, l.to - l.from];
        hit.at = (hit.at * la + l.at * lb) / (la + lb);
        hit.from = Math.min(hit.from, l.from);
        hit.to = Math.max(hit.to, l.to);
      } else out.push({ ...l });
    }
    return out.filter((l) => l.to - l.from >= MIN_LEN_M - 1e-9);
  };

  const vertical = join(thicken(runsOf(true))).map((l) => ({
    a: { sx: round2(x0 + l.at), sy: round2(y0 + l.from) },
    b: { sx: round2(x0 + l.at), sy: round2(y0 + l.to) },
  }));
  const horizontal = join(thicken(runsOf(false))).map((l) => ({
    a: { sx: round2(x0 + l.from), sy: round2(y0 + l.at) },
    b: { sx: round2(x0 + l.to), sy: round2(y0 + l.at) },
  }));
  return [...vertical, ...horizontal];
}

// 층마다 바닥으로 칠할 레이어(방·잠긴 방·계단). 잠긴 방과 계단도 넣어야 그 둘레가 벽 틈으로 잡히지 않는다.
const FLOOR_LAYERS: Record<FloorKey, string[]> = {
  U: ['Floors-U', 'Stairs-U'],
  1: ['Floors-1', 'Floors-Locked-1', 'Stairs-1'],
  2: ['Floors-2', 'Floors-Locked-2', 'Stairs-2'],
  3: ['Floors-3', 'Floors-Locked-3', 'Stairs-3'],
};

function main(): void {
  if (existsSync(RESORT_WALLS_PATH) && !process.argv.includes('--force')) {
    console.log(`${RESORT_WALLS_PATH}가 이미 있습니다(사용자 편집을 지키려고 덮어쓰지 않음). 다시 뽑으려면 --force`);
    return;
  }
  const svg = readFileSync('data/raw/Shoreline.svg', 'utf8');
  const floors = JSON.parse(readFileSync('public/data/shoreline/floors.json', 'utf8')) as FloorsMeta;
  const l = floors.layers.find((x) => x.file !== null)!;
  // 층 격자 범위(지상 격자 기준 칸)를 0.25m 칸으로.
  const [c0, r0] = [Math.round((l.originCol * floors.cellSize) / CELL), Math.round((l.originRow * floors.cellSize) / CELL)];
  const [w, h] = [Math.round((l.width * floors.cellSize) / CELL), Math.round((l.height * floors.cellSize) / CELL)];
  const out = emptyWalls();
  for (const key of ['U', '1', '2', '3'] as FloorKey[]) {
    const cropped = (ids: string[]) => {
      const g = buildCostGrid(svg, SHORELINE.viewBox, [{ ids, cost: 10 }], CELL);
      const m = new Uint8Array(w * h);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) m[r * w + c] = g.costs[(r0 + r) * g.width + c0 + c] ? 1 : 0;
      return m;
    };
    const stairs = cropped([RESORT_STAIR_LAYERS[key]]);
    out.floors[key].walls = wallSegmentsFromMask(cropped(FLOOR_LAYERS[key]), w, h, CELL, c0 * CELL, r0 * CELL, stairs);
    console.log(`${key}층: 벽 초안 ${out.floors[key].walls.length}개`);
  }
  writeFileSync(RESORT_WALLS_PATH, serializeWalls(out));
  console.log(`${RESORT_WALLS_PATH}에 썼습니다(모든 층 draft, 문 없음)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
