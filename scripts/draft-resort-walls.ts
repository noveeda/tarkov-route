import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { MapData } from '../src/data/types.ts';
import type { FloorKey } from '../src/engine/layered.ts';
import { emptyWalls, parseWalls, serializeWalls, type Seg } from '../src/engine/walls.ts';
import { FLOOR_LABEL, RESORT_STAIR_LAYERS, RESORT_WALLS_PATH } from '../src/maps/shoreline-resort.ts';
import { SHORELINE, SHORELINE_PAINT_ORDER } from '../src/maps/shoreline.ts';
import { buildCostGrid, CELL_SIZE } from './build-cost-grid.ts';
import { buildFloorGrids, RESORT_FLOOR_CONFIG } from './build-floor-grids.ts';
import { gapDoors, openSealedRooms, resortTargets } from './wall-doors.ts';

// 리조트 벽·문. tarkov.dev Shoreline.svg의 층 바닥은 방 도형 여러 개로 되어 있고, 도형 사이에 폭 0.25m 안팎의 틈이 있다
// (2026-11-11 확인, 작업 1 Step 7). 그 틈을 벽으로 보고 선분으로 바꾼다.
// 문은 사람 손 없이 정한다(사용자 결정, 2026-11-11): 벽이 끊긴 자리를 문으로 보고, 그래도 미션 지점·계단이 닫혀 있으면
// 가장 가까운 벽 한 칸을 뚫는다(wall-doors.ts). 모든 층 status 'auto'로 써서 build:grid·build:floors가 격자에 굽는다.
// 1층 외벽은 건물 외곽선에서 뽑고, 출입구는 사용자가 편집 도구로 찍는다(사용자 결정, 2026-11-13). 다시 뽑아도 출입구는 지킨다.
// build:quests가 만든 quests.json이 있어야 한다. 이미 파일이 있으면 덮어쓰지 않는다(--force로 덮어씀).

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

// 건물 외곽선 → 외벽 선분. groupId 그룹 안 <path>의 다각형 변을 그대로 선분으로 쓴다(안쪽 구멍 = 안뜰의 변도 외벽).
// 경계 상자(box, SVG 좌표) 안에 다 들어오는 도형만 쓴다. 직선 명령(M L H V Z, 소문자 포함)만 읽고 곡선이 있으면 멈춘다.
export function exteriorFromSvg(svg: string, groupId: string, box: { x0: number; y0: number; x1: number; y1: number }): Seg[] {
  const group = new RegExp(`<g[^>]*\\bid="${groupId}"[^>]*>([\\s\\S]*?)</g>`).exec(svg);
  if (!group) throw new Error(`지도에 ${groupId} 그룹이 없습니다`);
  const out: Seg[] = [];
  for (const [, d] of group[1].matchAll(/<path[^>]*\sd="([^"]*)"/g)) {
    const segs: Seg[] = [];
    let [x, y, sx, sy] = [0, 0, 0, 0];
    let cmd = '';
    const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
    const line = (nx: number, ny: number) => {
      segs.push({ a: { sx: round2(x), sy: round2(y) }, b: { sx: round2(nx), sy: round2(ny) } });
      [x, y] = [nx, ny];
    };
    for (let i = 0; i < tokens.length; ) {
      if (/[a-zA-Z]/.test(tokens[i])) {
        cmd = tokens[i++];
        if (!'MmLlHhVvZz'.includes(cmd)) throw new Error(`${groupId}의 외곽선에 직선이 아닌 명령 ${cmd}가 있습니다`);
        if (cmd === 'Z' || cmd === 'z') {
          if (x !== sx || y !== sy) line(sx, sy);
          [x, y] = [sx, sy];
        }
        continue;
      }
      const n = () => Number(tokens[i++]);
      const rel = cmd === cmd.toLowerCase();
      if (cmd === 'M' || cmd === 'm') {
        const [nx, ny] = [n(), n()];
        [x, y] = rel ? [x + nx, y + ny] : [nx, ny];
        [sx, sy] = [x, y];
        cmd = rel ? 'l' : 'L'; // 뒤따르는 좌표는 직선
      } else if (cmd === 'L' || cmd === 'l') {
        const [nx, ny] = [n(), n()];
        line(rel ? x + nx : nx, rel ? y + ny : ny);
      } else if (cmd === 'H' || cmd === 'h') {
        const v = n();
        line(rel ? x + v : v, y);
      } else if (cmd === 'V' || cmd === 'v') {
        const v = n();
        line(x, rel ? y + v : v);
      } else throw new Error(`${groupId}의 외곽선 읽기 실패: ${d.slice(0, 40)}`);
    }
    const xs = segs.flatMap((s) => [s.a.sx, s.b.sx]);
    const ys = segs.flatMap((s) => [s.a.sy, s.b.sy]);
    if (Math.min(...xs) >= box.x0 && Math.max(...xs) <= box.x1 && Math.min(...ys) >= box.y0 && Math.max(...ys) <= box.y1) out.push(...segs);
  }
  return out.filter((s) => s.a.sx !== s.b.sx || s.a.sy !== s.b.sy);
}

// 층마다 바닥으로 칠할 레이어(방·잠긴 방·계단). 잠긴 방과 계단도 넣어야 그 둘레가 벽 틈으로 잡히지 않는다.
const QUESTS_PATH = 'public/data/shoreline/quests.json'; // build:quests가 만든다
const EXTERIOR_LAYER = 'Large_Buildings'; // 리조트 범위 안의 큰 건물 = 리조트 본관·서관·동관 외곽선(도형 하나, 안뜰 구멍 포함)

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
  if (!existsSync(QUESTS_PATH)) throw new Error(`${QUESTS_PATH}가 없습니다. npm run build:quests를 먼저 돌리세요`);
  const { pois } = JSON.parse(readFileSync(QUESTS_PATH, 'utf8')) as MapData;
  // 벽을 굽지 않은 지상·층 격자와 계단 링크. 닫힌 영역 검사의 바탕이다.
  const ground = buildCostGrid(svg, SHORELINE.viewBox, SHORELINE_PAINT_ORDER, CELL_SIZE);
  const base = buildFloorGrids(svg, SHORELINE.viewBox, ground, RESORT_FLOOR_CONFIG);
  const l = base.layers[1];
  // 층 격자 범위(지상 격자 기준 칸)를 0.25m 칸으로.
  const [c0, r0] = [Math.round((l.originCol * CELL_SIZE) / CELL), Math.round((l.originRow * CELL_SIZE) / CELL)];
  const [w, h] = [Math.round((l.grid.width * CELL_SIZE) / CELL), Math.round((l.grid.height * CELL_SIZE) / CELL)];
  // 사용자가 찍은 출입구는 다시 뽑아도 지킨다(외벽은 지도에서 다시 뽑는다).
  const entrances = existsSync(RESORT_WALLS_PATH) ? (parseWalls(readFileSync(RESORT_WALLS_PATH, 'utf8')).floors['1'].entrances ?? []) : [];
  const out = emptyWalls();
  for (const key of ['U', '1', '2', '3'] as FloorKey[]) {
    const cropped = (ids: string[]) => {
      const g = buildCostGrid(svg, SHORELINE.viewBox, [{ ids, cost: 10 }], CELL);
      const m = new Uint8Array(w * h);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) m[r * w + c] = g.costs[(r0 + r) * g.width + c0 + c] ? 1 : 0;
      return m;
    };
    const stairs = cropped([RESORT_STAIR_LAYERS[key]]);
    const walls = wallSegmentsFromMask(cropped(FLOOR_LAYERS[key]), w, h, CELL, c0 * CELL, r0 * CELL, stairs);
    out.floors[key] = { status: 'auto', walls, doors: gapDoors(walls) };
  }
  const box = { x0: c0 * CELL, y0: r0 * CELL, x1: (c0 + w) * CELL, y1: (r0 + h) * CELL };
  out.floors['1'].exterior = exteriorFromSvg(svg, EXTERIOR_LAYER, box);
  out.floors['1'].entrances = entrances;
  const { targets, skipped } = resortTargets(base, out, pois);
  const { walls: opened, unreached } = openSealedRooms(base, out, targets);
  writeFileSync(RESORT_WALLS_PATH, serializeWalls(opened));

  for (const key of ['U', '1', '2', '3'] as FloorKey[]) {
    const f = opened.floors[key];
    const count = (source: 'gap' | 'auto') => f.doors.filter((d) => d.source === source).length;
    console.log(`${FLOOR_LABEL[key]}: 벽 ${f.walls.length}개, 끊긴 자리 문 ${count('gap')}개, 자동으로 연 문 ${count('auto')}개`);
  }
  const first = opened.floors['1'];
  const entranceCount = first.entrances?.length ?? 0;
  console.log(`1층 외벽 ${first.exterior?.length ?? 0}개, 출입구 ${entranceCount}개${entranceCount ? '' : '(출입구가 없어 외벽은 격자에 굽지 않음)'}`);
  console.log(`검사한 칸 ${targets.length}개(계단 링크 끝 ${base.links.length * 2}, 리조트 지점 ${targets.length - base.links.length * 2})`);
  console.log(`건너뛴 지점 ${skipped.length}개(그 층 격자가 없거나 10m 안에 열린 칸이 없음. 거리 행렬이 지상에 둔다)`);
  for (const s of skipped) console.log(`  ${s.name}: ${s.reason}`);
  console.log(`끝내 닿지 않은 칸 ${unreached.length}개`);
  for (const u of unreached) console.log(`  ${u.name}: ${u.reason}`);
  console.log(`${RESORT_WALLS_PATH}에 썼습니다(모든 층 auto)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
