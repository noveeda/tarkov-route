import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { MapData, Poi } from '../src/data/types.ts';
import { walkableComponents } from '../src/engine/components.ts';
import { cellToSvg, svgToCell } from '../src/engine/coords.ts';
import { distancesFrom, snapToWalkable } from '../src/engine/dijkstra.ts';
import { parseCostGrid, type CostGrid, type CostGridMeta } from '../src/engine/grid.ts';

// snapped[i]: 지점 i를 옮긴 칸. 옮길 수 없으면 null.
export type MatrixMeta = { n: number; builtAt: string; snapped: Array<{ col: number; row: number } | null> };

const SNAP_RADIUS_M = 10;

// dist는 n × n 행 우선. dist[i * n + j] = 지점 i에서 j까지의 환산 거리.
// 옮긴 지점의 대각선은 0, 스폰끼리와 도달 불가는 Infinity, 옮길 수 없는 지점의 행·열은 대각선까지 Infinity.
// 다익스트라는 스폰이 아닌 지점에서만 돌리고, 각 쌍은 한 번만 읽어 양쪽에 넣으므로 행렬은 정확히 대칭이다.
export function buildDistanceMatrix(grid: CostGrid, pois: Poi[]): { meta: MatrixMeta; dist: Float32Array } {
  const n = pois.length;
  const radius = SNAP_RADIUS_M / grid.cellSize;
  // 1단계와 같이 가장 큰 덩어리 안의 칸으로만 옮긴다.
  const { labels, largest } = walkableComponents(grid);
  const inLargest = (idx: number) => largest !== -1 && labels[idx] === largest;
  const snapped = pois.map((p) => {
    const raw = svgToCell(p.sx, p.sy, grid.cellSize);
    return snapToWalkable(grid, raw.col, raw.row, radius, inLargest);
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

  return { meta: { n, builtAt: new Date().toISOString(), snapped }, dist };
}

const OUT_DIR = 'public/data/shoreline';

function main(): void {
  const start = performance.now();
  const gridMeta = JSON.parse(readFileSync(`${OUT_DIR}/cost-grid.json`, 'utf8')) as CostGridMeta;
  const bin = readFileSync(`${OUT_DIR}/cost-grid.bin`);
  const grid = parseCostGrid(gridMeta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const { pois } = JSON.parse(readFileSync(`${OUT_DIR}/quests.json`, 'utf8')) as MapData;

  const { meta, dist } = buildDistanceMatrix(grid, pois);
  writeFileSync(`${OUT_DIR}/distance-matrix.bin`, Buffer.from(dist.buffer));
  writeFileSync(`${OUT_DIR}/distance-matrix.json`, `${JSON.stringify(meta)}\n`);

  let moved = 0;
  let maxMove = 0;
  const failed: Poi[] = [];
  pois.forEach((p, i) => {
    const cell = meta.snapped[i];
    if (!cell) {
      failed.push(p);
      return;
    }
    const { sx, sy } = cellToSvg(cell.col, cell.row, grid.cellSize);
    const raw = svgToCell(p.sx, p.sy, grid.cellSize);
    if (cell.col === raw.col && cell.row === raw.row) return;
    moved++;
    maxMove = Math.max(maxMove, Math.hypot(sx - p.sx, sy - p.sy));
  });

  console.log(`지점 ${meta.n}개, 행렬 ${meta.n}×${meta.n}`);
  console.log(`옮긴 지점 ${moved}개 (최대 ${maxMove.toFixed(1)} m), 보정 불가 ${failed.length}개`);
  for (const p of failed) console.log(`  보정 불가: #${p.id} ${p.kind} ${p.label}`);
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
