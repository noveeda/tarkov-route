import { costAt } from '../engine/grid.ts';
import type { FloorKey, FloorsMeta, LayeredGrid } from '../engine/layered.ts';
import { FLOOR_LABEL } from '../maps/shoreline-resort.ts';

// 개발용 층 격자 화면(?debug=floors)의 순수 도우미. 범위 기준 칸 = 지상 격자 칸 − 범위 원점.

export type DebugRegion = { col: number; row: number; width: number; height: number };

// 보는 범위: 리조트 층 격자(1번 층)의 범위. 지상 층(0번)도 이 범위만 잘라 본다.
export function debugRegion(lg: LayeredGrid): DebugRegion {
  const l = lg.layers[1];
  return { col: l.originCol, row: l.originRow, width: l.grid.width, height: l.grid.height };
}

// 비용별 색(A안 PDA 팔레트): 통과 불가 = 바탕, 10 = 어두운 카키, 15(숲) = 어두운 녹색, 20(건물) = 밝은 카키.
const COST_RGB: Record<number, [number, number, number]> = {
  0: [18, 17, 16],
  10: [93, 88, 72],
  15: [62, 74, 53],
  20: [138, 130, 104],
};

export function debugPixels(lg: LayeredGrid, layer: number, region: DebugRegion): Uint8ClampedArray<ArrayBuffer> {
  const { grid, originCol, originRow } = lg.layers[layer];
  const px = new Uint8ClampedArray(region.width * region.height * 4);
  for (let row = 0; row < region.height; row++) {
    for (let col = 0; col < region.width; col++) {
      const cost = costAt(grid, region.col + col - originCol, region.row + row - originRow);
      const [r, g, b] = COST_RGB[cost] ?? COST_RGB[10];
      px.set([r, g, b, 255], (row * region.width + col) * 4);
    }
  }
  return px;
}

export type DebugMark = { stair: string; col: number; row: number; text: string; side: 'left' | 'right' };

// 글자 자리(칸). 오른쪽으로 이만큼 안에 다른 표시가 있거나 범위 오른쪽 끝이면 글자를 왼쪽에 둔다.
const LABEL_ROOM = 25;
const LABEL_ROWS = 4;

// 이 층의 링크 칸마다 "계단 id ↑위층 ↓아래층". 같은 계단·같은 칸은 한 표시로 합친다.
export function debugLinkMarks(lg: LayeredGrid, layer: number, region: DebugRegion): DebugMark[] {
  const marks = new Map<string, { stair: string; col: number; row: number; up: FloorKey[]; down: FloorKey[] }>();
  const order = ['U', '1', '2', '3'];
  for (const link of lg.links) {
    for (const [here, there] of [
      [link.a, link.b],
      [link.b, link.a],
    ]) {
      if (here.layer !== layer) continue;
      const l = lg.layers[layer];
      const col = here.col + l.originCol - region.col;
      const row = here.row + l.originRow - region.row;
      const key = `${link.stair}:${col}:${row}`;
      const mark = marks.get(key) ?? { stair: link.stair, col, row, up: [], down: [] };
      const thereKey = lg.layers[there.layer].key;
      (order.indexOf(thereKey) > order.indexOf(lg.layers[layer].key) ? mark.up : mark.down).push(thereKey);
      marks.set(key, mark);
    }
  }
  const all = [...marks.values()];
  return all.map((m) => {
    const crowded = all.some((o) => Math.abs(o.row - m.row) <= LABEL_ROWS && o.col > m.col && o.col - m.col <= LABEL_ROOM + 5);
    const atEdge = m.col > region.width - LABEL_ROOM && m.col > region.width / 2;
    return {
      stair: m.stair,
      col: m.col,
      row: m.row,
      text: [m.stair, ...m.up.map((k) => `↑${FLOOR_LABEL[k]}`), ...m.down.map((k) => `↓${FLOOR_LABEL[k]}`)].join(' '),
      side: crowded || atEdge ? 'left' : 'right',
    };
  });
}

export function debugStairCells(
  stairs: FloorsMeta['stairs'],
  key: FloorKey,
  region: DebugRegion,
): Array<{ stair: string; col: number; row: number }> {
  return stairs.flatMap((s) => (s.cells[key] ?? []).map(([col, row]) => ({ stair: s.id, col: col - region.col, row: row - region.row })));
}
