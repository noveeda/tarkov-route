export type Rotation = 0 | 90 | 180 | 270;
export type Bounds = [[number, number], [number, number]]; // [[x, z], [x, z]] 게임 좌표

// 좌표 변환에 필요한 맵 값. 출처: tarkov-dev maps.json (bounds, svgBounds, coordinateRotation, transform).
export type MapProjection = {
  bounds: Bounds;
  svgBounds?: Bounds; // 지도 그림이 놓이는 범위. 없으면 bounds.
  rotation: Rotation;
  transform?: [number, number, number, number]; // 없으면 [1, 0, 1, 0]
};

// "SVG 좌표"는 지도 그림 위의 평면 좌표다: 단위 1 = 게임 1m, 원점은 svgBounds의 화면 왼쪽 위, 오른쪽·아래가 +.
// tarkov-dev(src/pages/map/index.jsx)의 getCRS·applyRotation과 같은 방향으로 놓는다.
//   1) applyRotation: lng = x, lat = z를 rotation만큼 돌린다. (rx, ry) = (x cos − z sin, x sin + z cos)
//   2) transformation(transform[0], m, −transform[2], m'): 화면 x ∝ transform[0]·rx, 화면 y ∝ −transform[2]·ry
//   3) 지도 그림은 svgBounds 두 모서리를 2)로 옮긴 화면 사각형을 채운다. 그 왼쪽 위가 원점이다.
// 배율(transform 크기)과 여백은 그림과 좌표에 똑같이 걸리므로 빼고, 방향(부호)만 쓴다.
// 쇼어라인(rotation 180)은 sx = bounds[0][0] − x, sy = z − bounds[0][1]로 이전 계산과 같다.

// 90도 단위 회전은 cos·sin을 정수로 써서 부동소수점 오차(cos 180° = −1, sin 180° ≈ 1.2e−16)를 피한다.
function rotate(rotation: number, x: number, z: number): { rx: number; ry: number } {
  switch (rotation) {
    case 0:
      return { rx: x, ry: z };
    case 90:
      return { rx: -z, ry: x };
    case 180:
      return { rx: -x, ry: -z };
    case 270:
      return { rx: z, ry: -x };
    default:
      throw new Error(`지원하지 않는 rotation: ${rotation}`);
  }
}

function unrotate(rotation: number, rx: number, ry: number): { x: number; z: number } {
  switch (rotation) {
    case 0:
      return { x: rx, z: ry };
    case 90:
      return { x: ry, z: -rx };
    case 180:
      return { x: -rx, z: -ry };
    case 270:
      return { x: -ry, z: rx };
    default:
      throw new Error(`지원하지 않는 rotation: ${rotation}`);
  }
}

// 화면 방향 좌표(원점 이동 전). 화면 x는 transform[0]의 부호, 화면 y는 −transform[2]의 부호를 따른다.
function screen(map: MapProjection, x: number, z: number): { px: number; py: number } {
  const { rx, ry } = rotate(map.rotation, x, z);
  const [scaleX, , scaleY] = map.transform ?? [1, 0, 1, 0];
  return { px: scaleX < 0 ? -rx : rx, py: scaleY < 0 ? ry : -ry };
}

// svgBounds 두 모서리를 화면 방향으로 옮겼을 때의 왼쪽 위(최소)와 크기.
function frame(map: MapProjection): { minX: number; minY: number; width: number; height: number } {
  const [a, b] = map.svgBounds ?? map.bounds;
  const p = screen(map, a[0], a[1]);
  const q = screen(map, b[0], b[1]);
  return {
    minX: Math.min(p.px, q.px),
    minY: Math.min(p.py, q.py),
    width: Math.abs(p.px - q.px),
    height: Math.abs(p.py - q.py),
  };
}

export function gameToSvg(map: MapProjection, x: number, z: number): { sx: number; sy: number } {
  const { px, py } = screen(map, x, z);
  const f = frame(map);
  return { sx: px - f.minX, sy: py - f.minY };
}

export function svgToGame(map: MapProjection, sx: number, sy: number): { x: number; z: number } {
  const f = frame(map);
  const [scaleX, , scaleY] = map.transform ?? [1, 0, 1, 0];
  const px = sx + f.minX;
  const py = sy + f.minY;
  return unrotate(map.rotation, scaleX < 0 ? -px : px, scaleY < 0 ? py : -py);
}

// 지도 그림이 차지하는 평면 크기(m). 그림은 이 사각형 [0, width] × [0, height]에 늘여 놓는다.
export function planeSize(map: MapProjection): { width: number; height: number } {
  const { width, height } = frame(map);
  return { width, height };
}

// Leaflet CRS.Simple 위에서 tarkov-dev의 타일 좌표와 맞추는 변환 [a, b, c, d].
// 이 앱은 평면 좌표를 [lat, lng] = [planeHeight − sy, sx]로 놓는다. 그 점을 tarkov-dev의
// 화면 점 (transform[0]·rx + transform[1], −transform[2]·ry + transform[3])으로 보내려면
//   x = a·lng + b, y = c·lat + d 에서 a = |t0|, b = |t0|·minX + t1, c = −|t2|, d = |t2|·(planeHeight + minY) + t3.
// (rx = ±(sx + minX), ry = ∓(sy + minY)이고 부호는 transform 부호와 맞물려 지워진다.)
export function tileTransformation(map: MapProjection): [number, number, number, number] {
  const [t0, t1, t2, t3] = map.transform ?? [1, 0, 1, 0];
  const f = frame(map);
  return [Math.abs(t0), Math.abs(t0) * f.minX + t1, -Math.abs(t2), Math.abs(t2) * (f.height + f.minY) + t3];
}

// 칸 번호는 내림으로 구한다.
export function svgToCell(sx: number, sy: number, cellSize: number): { col: number; row: number } {
  return { col: Math.floor(sx / cellSize), row: Math.floor(sy / cellSize) };
}

// 칸 중심의 SVG 좌표.
export function cellToSvg(col: number, row: number, cellSize: number): { sx: number; sy: number } {
  return { sx: (col + 0.5) * cellSize, sy: (row + 0.5) * cellSize };
}
