import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { MapData, MatrixMeta, Poi } from '../src/data/types.ts';
import { walkableComponents } from '../src/engine/components.ts';
import { cellToSvg, svgToCell } from '../src/engine/coords.ts';
import { distancesFrom, snapToWalkable } from '../src/engine/dijkstra.ts';
import { parseCostGrid, type CostGrid, type CostGridMeta } from '../src/engine/grid.ts';

const SNAP_RADIUS_M = 10;
// 목표 지점은 담으로 막힌 건물 안에 있는 일이 많아서, 10m 안에서 못 옮기면 30m까지 넓혀 다시 찾는다.
const OBJECTIVE_SNAP_RADIUS_M = 30;

// dist는 n × n 행 우선. dist[i * n + j] = 지점 i에서 j까지의 환산 거리.
// 스폰 무리는 중심을 먼저 옮기고, 안 되면 memberPoints 중 중심에 가까운 멤버부터 옮겨 본다. snapMeters는 늘 중심에서 잰다.
// 옮긴 지점의 대각선은 0, 스폰끼리와 도달 불가는 Infinity, 옮길 수 없는 지점의 행·열은 대각선까지 Infinity.
// 다익스트라는 스폰이 아닌 지점에서만 돌리고, 각 쌍은 한 번만 읽어 양쪽에 넣으므로 행렬은 정확히 대칭이다.
// questsBuiltAt은 pois를 읽은 quests.json의 builtAt이다.
export function buildDistanceMatrix(
  grid: CostGrid,
  pois: Poi[],
  questsBuiltAt: string,
): { meta: MatrixMeta; dist: Float32Array } {
  const n = pois.length;
  const { cellSize } = grid;
  // 1단계와 같이 가장 큰 덩어리 안의 칸으로만 옮긴다.
  const { labels, largest } = walkableComponents(grid);
  const inLargest = (idx: number) => largest !== -1 && labels[idx] === largest;
  const snapNear = (sx: number, sy: number, meters: number) => {
    const raw = svgToCell(sx, sy, cellSize);
    return snapToWalkable(grid, raw.col, raw.row, meters / cellSize, inLargest);
  };
  const snapped = pois.map((p) => {
    const near = snapNear(p.sx, p.sy, SNAP_RADIUS_M);
    if (near) return near;
    if (p.kind === 'objective') return snapNear(p.sx, p.sy, OBJECTIVE_SNAP_RADIUS_M);
    // 스폰 무리의 중심이 담 안 등에 떨어지면, 옮길 수 있는 멤버 중 중심에 가장 가까운 멤버의 위치에서 10m로 찾는다.
    const members = [...(p.memberPoints ?? [])].sort(
      (a, b) => Math.hypot(a.sx - p.sx, a.sy - p.sy) - Math.hypot(b.sx - p.sx, b.sy - p.sy),
    );
    for (const m of members) {
      const cell = snapNear(m.sx, m.sy, SNAP_RADIUS_M);
      if (cell) return cell;
    }
    return null;
  });
  const snapMeters = pois.map((p, i) => {
    const cell = snapped[i];
    if (!cell) return null;
    const { sx, sy } = cellToSvg(cell.col, cell.row, cellSize);
    return Math.hypot(sx - p.sx, sy - p.sy);
  });

  const dist = new Float32Array(n * n).fill(Infinity);
  for (let i = 0; i < n; i++) {
    if (snapped[i]) dist[i * n + i] = 0;
  }
  for (let i = 0; i < n; i++) {
    const from = snapped[i];
    if (pois[i].kind === 'spawn' || !from) continue;
    // 결과는 이 반복 안에서만 쓰고 버린다.
    const field = distancesFrom(grid, from.col, from.row).dist;
    for (let j = 0; j < n; j++) {
      const to = snapped[j];
      if (j === i || !to) continue;
      // 스폰이 아닌 j < i 쌍은 j의 다익스트라에서 이미 채웠다.
      if (pois[j].kind !== 'spawn' && j < i) continue;
      const d = field[to.row * grid.width + to.col];
      dist[i * n + j] = d;
      dist[j * n + i] = d;
    }
  }

  return { meta: { n, builtAt: new Date().toISOString(), questsBuiltAt, snapped, snapMeters }, dist };
}

const OUT_DIR = 'public/data/shoreline';

function main(): void {
  const start = performance.now();
  const gridMeta = JSON.parse(readFileSync(`${OUT_DIR}/cost-grid.json`, 'utf8')) as CostGridMeta;
  const bin = readFileSync(`${OUT_DIR}/cost-grid.bin`);
  const grid = parseCostGrid(gridMeta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const { pois, builtAt } = JSON.parse(readFileSync(`${OUT_DIR}/quests.json`, 'utf8')) as MapData;

  const { meta, dist } = buildDistanceMatrix(grid, pois, builtAt);
  writeFileSync(`${OUT_DIR}/distance-matrix.bin`, Buffer.from(dist.buffer));
  writeFileSync(`${OUT_DIR}/distance-matrix.json`, `${JSON.stringify(meta)}\n`);

  let moved = 0;
  const far: number[] = [];
  const failed: Poi[] = [];
  pois.forEach((p, i) => {
    const cell = meta.snapped[i];
    if (!cell) {
      failed.push(p);
      return;
    }
    const raw = svgToCell(p.sx, p.sy, grid.cellSize);
    if (cell.col !== raw.col || cell.row !== raw.row) moved++;
    if (meta.snapMeters[i]! > SNAP_RADIUS_M) far.push(i);
  });

  console.log(`지점 ${meta.n}개, 행렬 ${meta.n}×${meta.n}`);
  console.log(`옮긴 지점 ${moved}개, ${SNAP_RADIUS_M} m 넘게 옮긴 지점 ${far.length}개, 보정 불가 ${failed.length}개`);
  for (const i of far) console.log(`  ${meta.snapMeters[i]!.toFixed(1)} m: #${pois[i].id} ${pois[i].kind} ${pois[i].label}`);
  for (const p of failed) console.log(`  보정 불가: #${p.id} ${p.kind} ${p.label}`);
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
