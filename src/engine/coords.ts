import type { MapConfig } from '../maps/shoreline.ts';

// rotation 180 기준. SVG 1단위 = 1m.
function assertRotation(map: MapConfig): void {
  if (map.rotation !== 180) {
    throw new Error(`지원하지 않는 rotation: ${map.rotation}`);
  }
}

export function gameToSvg(map: MapConfig, x: number, z: number): { sx: number; sy: number } {
  assertRotation(map);
  return { sx: map.bounds[0][0] - x, sy: z - map.bounds[0][1] };
}

export function svgToGame(map: MapConfig, sx: number, sy: number): { x: number; z: number } {
  assertRotation(map);
  return { x: map.bounds[0][0] - sx, z: sy + map.bounds[0][1] };
}

// 칸 번호는 내림으로 구한다.
export function svgToCell(sx: number, sy: number, cellSize: number): { col: number; row: number } {
  return { col: Math.floor(sx / cellSize), row: Math.floor(sy / cellSize) };
}

// 칸 중심의 SVG 좌표.
export function cellToSvg(col: number, row: number, cellSize: number): { sx: number; sy: number } {
  return { sx: (col + 0.5) * cellSize, sy: (row + 0.5) * cellSize };
}
