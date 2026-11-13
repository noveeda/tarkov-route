import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { MapData, MatrixMeta, Poi, SnappedCell } from '../src/data/types.ts';
import { walkableComponents } from '../src/engine/components.ts';
import { cellToSvg, svgToCell } from '../src/engine/coords.ts';
import { distancesFrom, snapToWalkable } from '../src/engine/dijkstra.ts';
import { parseCostGrid, type CostGrid, type CostGridMeta } from '../src/engine/grid.ts';
import { mapFromArgs, outDir } from './map-arg.ts';
import {
  isLayered,
  layeredSpace,
  parseLayeredGrid,
  type FloorsMeta,
  layerIndex,
  singleLayer,
  toGlobalCell,
  type FloorKey,
  type LayerCell,
  type LayeredGrid,
} from '../src/engine/layered.ts';

const SNAP_RADIUS_M = 10;
// 목표 지점은 담으로 막힌 건물 안에 있는 일이 많아서, 10m 안에서 못 옮기면 30m까지 넓혀 다시 찾는다.
const OBJECTIVE_SNAP_RADIUS_M = 30;

// Poi.floor → 층 키. 4층은 층 격자가 없는 커스텀에만 있다.
const FLOOR_KEY: Record<Poi['floor'], FloorKey> = { 지상: '1', 지하: 'U', '2층': '2', '3층': '3', '4층': '3' };
// 지상이 아닌 지점은 그 층 바닥에서 이 거리 안에서만 옮긴다. 더 멀면 실외(높이 때문에 층이 잘못 잡힌 점)로 보고 지상에 둔다.
// 잠긴 방(통과 불가) 안의 지점과 지도에 바닥이 덜 그려진 지하 지점이 3.5~6 m 떨어져 있어 지상 보정 반경과 같은 10 m로 둔다.
export const FLOOR_SNAP_RADIUS_M = 10;

// dist는 n × n 행 우선. dist[i * n + j] = 지점 i에서 j까지의 환산 거리.
// 옮길 때는 칸 번호가 아니라 지점의 위치에서 칸 중심까지의 거리로 가장 가까운 칸을 고른다(벽 칸 위의 지점은 지점이 있는 쪽).
// 층 격자 묶음이면 지점을 floor에 맞는 층에 둔다. 그 층 격자가 없거나 범위 밖, 바닥 밖이면 지상에 두고
// floorFallbacks에 사유를 남긴다. snapped의 layer는 지상(0번 층)이면 적지 않는다.
// 스폰 무리는 중심을 먼저 옮기고, 안 되면 memberPoints 중 중심에 가까운 멤버부터 옮겨 본다. snapMeters는 늘 중심에서 잰다.
// 옮긴 지점의 대각선은 0, 스폰끼리와 도달 불가는 Infinity, 옮길 수 없는 지점의 행·열은 대각선까지 Infinity.
// 다익스트라는 스폰이 아닌 지점에서만 돌리고, 각 쌍은 한 번만 읽어 양쪽에 넣으므로 행렬은 정확히 대칭이다.
// questsBuiltAt은 pois를 읽은 quests.json의 builtAt이다.
export function buildDistanceMatrix(
  input: CostGrid | LayeredGrid,
  pois: Poi[],
  questsBuiltAt: string,
): { meta: MatrixMeta; dist: Float32Array; floorFallbacks: Array<{ id: number; reason: string }> } {
  const lg = isLayered(input) ? input : singleLayer(input);
  const n = pois.length;
  const ground = lg.layers[0].grid;
  const { cellSize } = ground;
  const { offsets } = layeredSpace(lg);
  // 1단계와 같이 가장 큰 덩어리(층을 넘어 계산) 안의 칸으로만 옮긴다.
  const { labels, largest } = walkableComponents(lg);
  const inLargest = (layer: number) => (idx: number) => largest !== -1 && labels[offsets[layer] + idx] === largest;
  const snapNear = (sx: number, sy: number, meters: number): SnappedCell | null => {
    const raw = svgToCell(sx, sy, cellSize);
    return snapToWalkable(ground, raw.col, raw.row, meters / cellSize, inLargest(0), { x: sx / cellSize, y: sy / cellSize });
  };
  const floorFallbacks: Array<{ id: number; reason: string }> = [];
  // 지상이 아닌 층에 둘 수 있으면 그 칸, 아니면 null(사유를 남긴다).
  const snapOnFloor = (p: Poi): SnappedCell | null => {
    const key = FLOOR_KEY[p.floor];
    if (key === '1') return null;
    const layer = lg.layers.findIndex((l) => l.key === key);
    if (layer === -1) {
      if (lg.layers.length > 1) floorFallbacks.push({ id: p.id, reason: `${p.floor} 층 격자 없음` });
      return null;
    }
    const { grid, originCol, originRow } = lg.layers[layer];
    const raw = svgToCell(p.sx, p.sy, cellSize);
    const [col, row] = [raw.col - originCol, raw.row - originRow];
    if (col < 0 || row < 0 || col >= grid.width || row >= grid.height) {
      floorFallbacks.push({ id: p.id, reason: `${p.floor} 층 격자 범위 밖` });
      return null;
    }
    const at = { x: p.sx / cellSize - originCol, y: p.sy / cellSize - originRow };
    const cell = snapToWalkable(grid, col, row, FLOOR_SNAP_RADIUS_M / cellSize, inLargest(layer), at);
    if (!cell) {
      floorFallbacks.push({ id: p.id, reason: `${p.floor} 바닥 밖(${FLOOR_SNAP_RADIUS_M} m 안에 바닥 없음)` });
      return null;
    }
    return { layer, ...cell };
  };
  const snapped = pois.map((p) => {
    const onFloor = snapOnFloor(p);
    if (onFloor) return onFloor;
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
  const cellOf = (c: SnappedCell): LayerCell => ({ layer: c.layer ?? 0, col: c.col, row: c.row });
  const snapMeters = pois.map((p, i) => {
    const cell = snapped[i];
    if (!cell) return null;
    const g = toGlobalCell(lg, cellOf(cell));
    const { sx, sy } = cellToSvg(g.col, g.row, cellSize);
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
    const field = distancesFrom(lg, cellOf(from)).dist;
    for (let j = 0; j < n; j++) {
      const to = snapped[j];
      if (j === i || !to) continue;
      // 스폰이 아닌 j < i 쌍은 j의 다익스트라에서 이미 채웠다.
      if (pois[j].kind !== 'spawn' && j < i) continue;
      const d = field[layerIndex(lg, cellOf(to), offsets)];
      dist[i * n + j] = d;
      dist[j * n + i] = d;
    }
  }

  return { meta: { n, builtAt: new Date().toISOString(), questsBuiltAt, snapped, snapMeters }, dist, floorFallbacks };
}

function main(): void {
  const start = performance.now();
  const OUT_DIR = outDir(mapFromArgs(process.argv));
  const gridMeta = JSON.parse(readFileSync(`${OUT_DIR}/cost-grid.json`, 'utf8')) as CostGridMeta;
  const bin = readFileSync(`${OUT_DIR}/cost-grid.bin`);
  const grid = parseCostGrid(gridMeta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const { pois, builtAt } = JSON.parse(readFileSync(`${OUT_DIR}/quests.json`, 'utf8')) as MapData;
  // 층 격자(build:floors)가 있으면 미션 지점을 자기 층에 둔다.
  let input: CostGrid | LayeredGrid = grid;
  if (existsSync(`${OUT_DIR}/floors.json`)) {
    const floors = JSON.parse(readFileSync(`${OUT_DIR}/floors.json`, 'utf8')) as FloorsMeta;
    const files: Record<string, ArrayBuffer> = {};
    for (const l of floors.layers) {
      if (!l.file) continue;
      const b = readFileSync(`${OUT_DIR}/${l.file}`);
      files[l.file] = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    }
    input = parseLayeredGrid(floors, grid, files);
  }

  const { meta, dist, floorFallbacks } = buildDistanceMatrix(input, pois, builtAt);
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
  if (isLayered(input)) {
    const lg = input;
    const byLayer = lg.layers.map((l, k) => `${l.key}층 ${meta.snapped.filter((c) => c && (c.layer ?? 0) === k).length}`);
    console.log(`층별 지점: ${byLayer.join(', ')}`);
    console.log(`지상으로 둔 층 지점 ${floorFallbacks.length}개`);
    for (const f of floorFallbacks) console.log(`  #${f.id} ${pois[f.id].label}: ${f.reason}`);
  }
  console.log(`소요 시간: ${Math.round(performance.now() - start)} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
