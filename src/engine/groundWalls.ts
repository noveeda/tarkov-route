import type { CostGrid } from './grid.ts';
import { supercoverCells, type FloorWalls, type Seg } from './walls.ts';

// 지상 격자의 건물 외벽·출입구(스트리트, 사용자 결정 2026-11-14). 파일 형식은 리조트 벽 파일과 같고 1층(floors['1'])의
// exterior(건물 덩어리 가장자리 칸 고리, draft-ground-walls.ts)와 entrances(편집 도구로 찍은 출입구)만 쓴다.
// open: 건물 통과 20으로 칠한 격자. closed: 건물 덩어리 0, 실내(Floor-1)만 20으로 칠한 격자.
// 출입구가 하나도 없으면 open을 그대로 쓴다(건물이 통째로 닫혀 루트가 끊기지 않게).
// 출입구가 있으면 closed에서 외벽 고리 위의 실내 칸(20)을 막고(도로 등 10은 둔다), 출입구 칸을 열고,
// 출입구에서 안쪽 벽 칸(closed 0, open > 0)을 DOOR_DEPTH_M까지 4방향으로 뚫어 실내에 잇는다(외벽 고리는 다시 열지 않음).

export const DOOR_DEPTH_M = 3; // 출입구에서 안쪽으로 뚫는 벽 두께(m)
const INDOOR_COST = 20;

export function bakeGroundWalls(open: CostGrid, closed: CostGrid, fw: Pick<FloorWalls, 'exterior' | 'entrances'>): CostGrid {
  if (!fw.entrances?.length) return open;
  const { width, height, cellSize } = closed;
  const cellsOf = (segs: Seg[]) => {
    const out = new Set<number>();
    for (const s of segs) {
      for (const [c, r] of supercoverCells(s, cellSize)) if (c >= 0 && r >= 0 && c < width && r < height) out.add(r * width + c);
    }
    return out;
  };
  const costs = closed.costs.slice();
  const ring = cellsOf(fw.exterior ?? []);
  for (const i of ring) if (costs[i] === INDOOR_COST) costs[i] = 0;
  const depth = Math.round(DOOR_DEPTH_M / cellSize);
  let frontier = [...cellsOf(fw.entrances)];
  for (const i of frontier) costs[i] = open.costs[i];
  for (let d = 0; d < depth; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const [c, r] = [i % width, Math.floor(i / width)];
      for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
        if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
        const j = nr * width + nc;
        if (ring.has(j) || costs[j] !== 0 || open.costs[j] === 0) continue;
        costs[j] = open.costs[j];
        next.push(j);
      }
    }
    frontier = next;
  }
  return { ...closed, costs };
}
