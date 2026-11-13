import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { CostGrid, CostGridMeta } from '../src/engine/grid.ts';
import { parseCostGrid } from '../src/engine/grid.ts';
import type { FloorKey, FloorsMeta, LayerLink, LayeredGrid } from '../src/engine/layered.ts';
import { bakeApplied, emptyWalls, parseWalls, wallStatus, type ResortWalls } from '../src/engine/walls.ts';
import { SHORELINE, type LayerRule } from '../src/maps/shoreline.ts';
import {
  FLOOR_ORDER,
  FLOOR_SVG_GROUPS,
  GROUND_SVG_GROUP,
  RESORT_BASEMENT_STAIRS,
  RESORT_LAYERS,
  RESORT_MARGIN,
  RESORT_WALLS_PATH,
  RESORT_STAIR_LAYERS,
  RESORT_STAIRS,
  STAIR_LINK_COST,
  STAIR_MAX_OFFSET,
  type ResortStair,
} from '../src/maps/shoreline-resort.ts';
import { buildCostGrid } from './build-cost-grid.ts';
import { hiddenGroupIds, withHiddenGroups } from './build-maps.ts';
import { mapFromArgs } from './map-arg.ts';

export type FloorBuildConfig = {
  layers: Array<{ key: FloorKey; rules: LayerRule[] | null }>; // rules가 null인 층은 지상 격자
  stairLayers: Partial<Record<FloorKey, string>>;
  stairs: ResortStair[];
  basementStairs: ReadonlySet<string>;
  margin: number;
  linkCost: number;
  maxOffset: number;
  walls?: ResortWalls; // 리조트 벽·문. auto·reviewed 층만 굽는다(1층은 build:grid가 지상 격자에 굽는다)
};

export type FloorBuild = LayeredGrid & {
  stairs: FloorsMeta['stairs'];
  entrances: NonNullable<FloorsMeta['entrances']>;
  walls: FloorsMeta['walls'];
};

type Cell = [number, number]; // 지상 격자 기준 [col, row]

function filledCells(grid: CostGrid): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; row < grid.height; row++) {
    for (let col = 0; col < grid.width; col++) if (grid.costs[row * grid.width + col] > 0) cells.push([col, row]);
  }
  return cells;
}

function crop(grid: CostGrid, col0: number, row0: number, width: number, height: number): CostGrid {
  const costs = new Uint8Array(width * height);
  for (let row = 0; row < height; row++) {
    const from = (row0 + row) * grid.width + col0;
    costs.set(grid.costs.subarray(from, from + width), row * width);
  }
  return { width, height, cellSize: grid.cellSize, costs };
}

// 칸 중심(SVG 좌표)이 상자 안에 드는가.
function inBox([col, row]: Cell, [x0, y0, x1, y1]: [number, number, number, number], cellSize: number): boolean {
  const sx = (col + 0.5) * cellSize;
  const sy = (row + 0.5) * cellSize;
  return sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
}

function centerOf(cells: Cell[], cellSize: number): { sx: number; sy: number } {
  const n = cells.length;
  return {
    sx: (cells.reduce((s, [c]) => s + c, 0) / n + 0.5) * cellSize,
    sy: (cells.reduce((s, [, r]) => s + r, 0) / n + 0.5) * cellSize,
  };
}

// 점에 가장 가까운 칸. 같으면 행 우선 순서로 먼저인 칸.
function nearestCell(cells: Cell[], p: { sx: number; sy: number }, cellSize: number): Cell {
  let best = cells[0];
  let bestD = Infinity;
  for (const cell of cells) {
    const d = Math.hypot((cell[0] + 0.5) * cellSize - p.sx, (cell[1] + 0.5) * cellSize - p.sy);
    if (d < bestD) [best, bestD] = [cell, d];
  }
  return best;
}

// 리조트 층 격자와 계단 링크를 만든다. 계단 표가 SVG와 어긋나면(빈 상자, 상자 밖 계단 칸, 층별 위치 차이) 멈춘다.
export function buildFloorGrids(
  svgText: string,
  viewBox: { width: number; height: number },
  ground: CostGrid,
  config: FloorBuildConfig,
): FloorBuild {
  const { cellSize } = ground;
  const problems: string[] = [];

  // 층마다 지도 전체 크기로 칠한 뒤, 모든 층의 칠해진 범위 + 여유로 같은 원점에서 자른다.
  const full = config.layers.map((l) => (l.rules ? buildCostGrid(svgText, viewBox, l.rules, cellSize) : null));
  let [minCol, minRow, maxCol, maxRow] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const grid of full) {
    if (!grid) continue;
    for (const [col, row] of filledCells(grid)) {
      [minCol, minRow] = [Math.min(minCol, col), Math.min(minRow, row)];
      [maxCol, maxRow] = [Math.max(maxCol, col), Math.max(maxRow, row)];
    }
  }
  if (minCol === Infinity) throw new Error('층 레이어에 칠해진 칸이 없습니다');
  const pad = Math.ceil(config.margin / cellSize);
  const col0 = Math.max(0, minCol - pad);
  const row0 = Math.max(0, minRow - pad);
  const width = Math.min(ground.width, maxCol + pad + 1) - col0;
  const height = Math.min(ground.height, maxRow + pad + 1) - row0;
  const walls = config.walls ?? emptyWalls();
  const layers = config.layers.map((l, i) => {
    const grid = full[i];
    return grid
      ? { key: l.key, grid: bakeApplied(crop(grid, col0, row0, width, height), col0, row0, walls, l.key), originCol: col0, originRow: row0 }
      : { key: l.key, grid: ground, originCol: 0, originRow: 0 };
  });

  // 층별 계단 칸을 계단 상자에 나눈다. 모든 계단 칸은 정확히 한 상자에 들어야 한다.
  const stairs: FloorsMeta['stairs'] = config.stairs.map((s) => ({ id: s.id, label: s.label, cells: {}, centers: {} }));
  for (const [key, layerId] of Object.entries(config.stairLayers) as Array<[FloorKey, string]>) {
    const cells = filledCells(buildCostGrid(svgText, viewBox, [{ ids: [layerId], cost: 10 }], cellSize));
    for (const cell of cells) {
      const owners = config.stairs.filter((s) => s.boxes[key] && inBox(cell, s.boxes[key], cellSize));
      if (owners.length !== 1) {
        const where = owners.length === 0 ? '계단 상자 밖' : `계단 상자 ${owners.map((s) => s.id).join('·')}에 겹침`;
        problems.push(`${key}층 계단 칸 (${cell[0]}, ${cell[1]})이 ${where}`);
        continue;
      }
      const i = config.stairs.indexOf(owners[0]);
      (stairs[i].cells[key] ??= []).push(cell);
    }
  }
  config.stairs.forEach((s, i) => {
    for (const key of Object.keys(s.boxes) as FloorKey[]) {
      const cells = stairs[i].cells[key];
      if (!cells) problems.push(`계단 ${s.id}의 ${key}층 상자에 계단 칸이 없습니다`);
      else stairs[i].centers[key] = centerOf(cells, cellSize);
    }
  });

  // 위아래로 이웃한 층끼리 잇는다. 지하는 지하 계단 표에 있는 계단만 잇는다.
  const layerIndex = new Map(layers.map((l, i) => [l.key, i]));
  const links: LayerLink[] = [];
  config.stairs.forEach((s, i) => {
    const floors = FLOOR_ORDER.filter(
      (key) => stairs[i].cells[key] && layerIndex.has(key) && (key !== 'U' || config.basementStairs.has(s.id)),
    );
    for (let k = 0; k + 1 < floors.length; k++) {
      const [lo, hi] = [floors[k], floors[k + 1]];
      const [p, q] = [stairs[i].centers[lo]!, stairs[i].centers[hi]!];
      if (Math.hypot(p.sx - q.sx, p.sy - q.sy) > config.maxOffset) {
        problems.push(`계단 ${s.id}의 ${lo}층·${hi}층 중심이 ${config.maxOffset}m보다 멉니다`);
      }
      const mid = { sx: (p.sx + q.sx) / 2, sy: (p.sy + q.sy) / 2 };
      const end = (key: FloorKey) => {
        const layer = layerIndex.get(key)!;
        const [col, row] = nearestCell(stairs[i].cells[key]!, mid, cellSize);
        const l = layers[layer];
        if (l.grid.costs[(row - l.originRow) * l.grid.width + (col - l.originCol)] === 0) {
          problems.push(`계단 ${s.id}의 ${key}층 링크 칸 (${col}, ${row})이 통과 불가입니다`);
        }
        return { layer, col: col - l.originCol, row: row - l.originRow };
      };
      links.push({ a: end(lo), b: end(hi), cost: config.linkCost, stair: s.id });
    }
  });

  if (problems.length > 0) {
    throw new Error(`리조트 계단 표가 SVG와 맞지 않습니다(src/maps/shoreline-resort.ts):\n  ${problems.join('\n  ')}`);
  }
  // 1층 출입구(사용자가 찍은 것)는 가운데 점만 지도 표시용으로 내보낸다. 번호는 편집 도구와 같은 순서(1부터).
  const entrances = (walls.floors['1'].entrances ?? []).map((e, i) => ({ n: i + 1, sx: (e.a.sx + e.b.sx) / 2, sy: (e.a.sy + e.b.sy) / 2 }));
  return { layers, links, stairs, entrances, walls: wallStatus(walls) };
}

// 지도 화면용 그림. ground = 지상 레이어만, 층 키 = 그 층 레이어만(나머지는 SVG 안 <style>로 숨김, 원본 내용은 그대로).
// 원본에 없는 층 그룹은 만들지 않는다.
export function floorSvgs(svgText: string): { ground: string } & Partial<Record<FloorKey, string>> {
  const top = new Set([...hiddenGroupIds(svgText, ''), GROUND_SVG_GROUP]);
  const out: { ground: string } & Partial<Record<FloorKey, string>> = {
    ground: withHiddenGroups(svgText, hiddenGroupIds(svgText, GROUND_SVG_GROUP)),
  };
  for (const key of FLOOR_ORDER) {
    const group = FLOOR_SVG_GROUPS[key];
    if (top.has(group)) out[key] = withHiddenGroups(svgText, hiddenGroupIds(svgText, group));
  }
  return out;
}

// 쇼어라인 리조트의 층 격자 설정(벽 없음). draft:walls도 닫힌 영역 검사에 쓴다.
export const RESORT_FLOOR_CONFIG: FloorBuildConfig = {
  layers: RESORT_LAYERS,
  stairLayers: RESORT_STAIR_LAYERS,
  stairs: RESORT_STAIRS,
  basementStairs: RESORT_BASEMENT_STAIRS,
  margin: RESORT_MARGIN,
  linkCost: STAIR_LINK_COST,
  maxOffset: STAIR_MAX_OFFSET,
};

const RAW_PATH = 'data/raw/Shoreline.svg'; // build:grid가 내려받는다
const OUT_DIR = 'public/data/shoreline';

async function main(): Promise<void> {
  const start = performance.now();
  // 층 격자는 쇼어라인 리조트에만 있다. 다른 맵은 아무것도 쓰지 않는다.
  const map = mapFromArgs(process.argv);
  if (!map.hasFloors) {
    console.log(`${map.id}: 층 격자 없음, 건너뜀`);
    return;
  }
  const meta = JSON.parse(readFileSync(`${OUT_DIR}/cost-grid.json`, 'utf8')) as CostGridMeta;
  const groundBuf = readFileSync(`${OUT_DIR}/cost-grid.bin`);
  const ground = parseCostGrid(meta, groundBuf.buffer.slice(groundBuf.byteOffset, groundBuf.byteOffset + groundBuf.byteLength));
  const svgText = readFileSync(RAW_PATH, 'utf8');
  const built = buildFloorGrids(svgText, SHORELINE.viewBox, ground, {
    ...RESORT_FLOOR_CONFIG,
    walls: parseWalls(readFileSync(RESORT_WALLS_PATH, 'utf8')),
  });

  mkdirSync(OUT_DIR, { recursive: true });
  const out: FloorsMeta = {
    mapId: SHORELINE.id,
    builtAt: new Date().toISOString(),
    cellSize: ground.cellSize,
    layers: built.layers.map((l, i) => {
      const file = RESORT_LAYERS[i].rules ? `floor-${l.key}.bin` : null;
      if (file) writeFileSync(`${OUT_DIR}/${file}`, l.grid.costs);
      return { key: l.key, file, originCol: l.originCol, originRow: l.originRow, width: l.grid.width, height: l.grid.height };
    }),
    stairs: built.stairs,
    links: built.links,
    entrances: built.entrances,
    walls: built.walls,
  };
  writeFileSync(`${OUT_DIR}/floors.json`, `${JSON.stringify(out)}\n`);
  const svgs = floorSvgs(svgText);
  writeFileSync(`${OUT_DIR}/map-ground.svg`, svgs.ground);
  for (const key of FLOOR_ORDER) if (svgs[key]) writeFileSync(`${OUT_DIR}/map-floor-${key}.svg`, svgs[key]);

  const first = out.layers[1];
  console.log(`리조트 층 격자 ${first.width}×${first.height} (원점 ${first.originCol}, ${first.originRow})`);
  for (const l of built.layers.slice(1)) {
    const open = l.grid.costs.reduce((n, c) => n + (c > 0 ? 1 : 0), 0);
    console.log(`  ${l.key}층: 통과 가능 ${open}칸`);
  }
  for (const link of built.links) {
    console.log(`  ${link.stair}: ${built.layers[link.a.layer].key}층 ↔ ${built.layers[link.b.layer].key}층`);
  }
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
