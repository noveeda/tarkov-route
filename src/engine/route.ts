import type { MapConfig } from '../maps/shoreline';
import { walkableComponents } from './components';
import { cellToSvg, gameToSvg, svgToCell } from './coords';
import { distancesFrom, pathTo, snapToWalkable, type DistanceField } from './dijkstra';
import type { CostGrid } from './grid';
import { solveOrder } from './order';

// 게임 좌표.
export type RoutePoint = { x: number; z: number };

// order, exit, unreachableTargets, unreachableExits의 숫자는 입력 배열 안의 인덱스다.
// snapped: 옮긴 점이 start이면 -1, 목표이면 그 목표 인덱스.
// totalCost: 순서를 고를 때 쓴 환산 거리(비용 가중치 포함). totalMeters: legs 점들을 이은 실제 길이.
export type PlannedRoute = {
  order: number[];
  exit: number | null;
  totalCost: number;
  totalMeters: number;
  legs: Array<Array<{ sx: number; sy: number }>>;
  unreachableTargets: number[];
  unreachableExits: number[];
  snapped: number[];
};

type Cell = { col: number; row: number };

const SNAP_RADIUS_M = 10;

export function planRoute(
  map: MapConfig,
  grid: CostGrid,
  start: RoutePoint,
  targets: RoutePoint[],
  exits: RoutePoint[],
): PlannedRoute {
  const radius = SNAP_RADIUS_M / grid.cellSize;
  // 모든 점은 가장 큰 덩어리 안의 칸으로만 옮긴다. 울타리 사이 같은 작은 주머니에 갇히지 않게 하려는 것이다.
  const { labels, largest } = walkableComponents(grid);
  const inLargest = (idx: number) => largest !== -1 && labels[idx] === largest;
  const snap = (p: RoutePoint): { cell: Cell | null; moved: boolean } => {
    const { sx, sy } = gameToSvg(map, p.x, p.z);
    const raw = svgToCell(sx, sy, grid.cellSize);
    const cell = snapToWalkable(grid, raw.col, raw.row, radius, inLargest);
    return { cell, moved: cell !== null && (cell.col !== raw.col || cell.row !== raw.row) };
  };

  const s = snap(start);
  if (s.cell === null) {
    return {
      order: [],
      exit: null,
      totalCost: 0,
      totalMeters: 0,
      legs: [],
      unreachableTargets: targets.map((_, i) => i),
      unreachableExits: exits.map((_, i) => i),
      snapped: [],
    };
  }

  const snapped: number[] = s.moved ? [-1] : [];
  const unreachableTargets: number[] = [];
  const unreachableExits: number[] = [];

  // 행렬 노드: 0 = 시작, 그 뒤 옮길 수 있는 목표, 그 뒤 옮길 수 있는 탈출구.
  // nodeInput[node]는 그 노드의 입력 배열 인덱스(시작은 -1).
  const cells: Cell[] = [s.cell];
  const nodeInput: number[] = [-1];
  const targetNodes: number[] = [];
  targets.forEach((p, i) => {
    const t = snap(p);
    if (t.moved) snapped.push(i);
    if (t.cell === null) {
      unreachableTargets.push(i);
      return;
    }
    targetNodes.push(cells.length);
    cells.push(t.cell);
    nodeInput.push(i);
  });
  const exitNodes: number[] = [];
  exits.forEach((p, i) => {
    const e = snap(p).cell;
    if (e === null) {
      unreachableExits.push(i);
      return;
    }
    exitNodes.push(cells.length);
    cells.push(e);
    nodeInput.push(i);
  });

  // 다익스트라는 시작점과, 시작점에서 갈 수 있는 목표에서만 돌린다.
  // 무방향 그래프라 갈 수 없는 목표의 거리는 모두 Infinity이고, 탈출구 행은 대칭으로 채운다.
  const n = cells.length;
  const at = (f: DistanceField, c: Cell) => f.dist[c.row * grid.width + c.col];
  const fields: Array<DistanceField | null> = new Array(n).fill(null);
  fields[0] = distancesFrom(grid, s.cell.col, s.cell.row);
  for (const t of targetNodes) {
    if (at(fields[0], cells[t]) !== Infinity) fields[t] = distancesFrom(grid, cells[t].col, cells[t].row);
  }
  const dist: number[][] = Array.from({ length: n }, (_, i) => {
    const f = fields[i];
    return cells.map((c, j) => (i === j ? 0 : f ? at(f, c) : Infinity));
  });
  for (const e of exitNodes) {
    for (let j = 0; j < n; j++) if (fields[j]) dist[e][j] = dist[j][e];
  }

  const result = solveOrder({ dist, start: 0, targets: targetNodes, exits: exitNodes });
  for (const t of result.unreachable) unreachableTargets.push(nodeInput[t]);
  for (const e of exitNodes) if (dist[0][e] === Infinity) unreachableExits.push(nodeInput[e]);

  // 구간마다 출발점의 거리 필드로 경로를 복원한다.
  const stops = result.exit === null ? [0, ...result.order] : [0, ...result.order, result.exit];
  const legs: Array<Array<{ sx: number; sy: number }>> = [];
  let totalMeters = 0;
  for (let i = 1; i < stops.length; i++) {
    const to = cells[stops[i]];
    const leg = pathTo(fields[stops[i - 1]]!, grid, to.col, to.row).map((c) => cellToSvg(c.col, c.row, grid.cellSize));
    for (let k = 1; k < leg.length; k++) {
      totalMeters += Math.hypot(leg[k].sx - leg[k - 1].sx, leg[k].sy - leg[k - 1].sy);
    }
    legs.push(leg);
  }

  return {
    order: result.order.map((t) => nodeInput[t]),
    exit: result.exit === null ? null : nodeInput[result.exit],
    totalCost: result.total,
    totalMeters,
    legs,
    unreachableTargets: unreachableTargets.sort((a, b) => a - b),
    unreachableExits: unreachableExits.sort((a, b) => a - b),
    snapped,
  };
}
