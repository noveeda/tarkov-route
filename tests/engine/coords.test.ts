// tests/engine/coords.test.ts
import { SHORELINE } from '../../src/maps/shoreline';
import { gameToSvg, svgToGame, svgToCell, cellToSvg, planeSize, tileTransformation, type MapProjection, type Rotation } from '../../src/engine/coords';
import { findMap } from '../../src/maps/registry';

test('bounds 첫 모서리는 SVG 원점', () => {
  expect(gameToSvg(SHORELINE, 504, -415)).toEqual({ sx: 0, sy: 0 });
});
test('bounds 반대 모서리는 SVG 오른쪽 아래', () => {
  expect(gameToSvg(SHORELINE, -1056, 618)).toEqual({ sx: 1560, sy: 1033 });
});
test('왕복 변환', () => {
  const { sx, sy } = gameToSvg(SHORELINE, -200.5, 87.25);
  expect(svgToGame(SHORELINE, sx, sy)).toEqual({ x: -200.5, z: 87.25 });
});
test('칸 변환', () => {
  expect(svgToCell(10.9, 3.2, 1)).toEqual({ col: 10, row: 3 });
  expect(cellToSvg(10, 3, 1)).toEqual({ sx: 10.5, sy: 3.5 });
  expect(svgToCell(10.9, 3.2, 2)).toEqual({ col: 5, row: 1 });
});

// tarkov-dev src/pages/map/index.jsx의 getCRS·applyRotation을 그대로 옮긴 기준 계산.
// 게임 (x, z) → Leaflet 화면 점(확대 0): transformation(t0, t1, −t2, t3) ∘ LonLat.project ∘ applyRotation.
function tarkovDevPoint(map: MapProjection, x: number, z: number): { x: number; y: number } {
  const lat = z;
  const lng = x;
  const rad = (map.rotation * Math.PI) / 180;
  const rx = lng * Math.cos(rad) - lat * Math.sin(rad);
  const ry = lng * Math.sin(rad) + lat * Math.cos(rad);
  const [t0, t1, t2, t3] = map.transform ?? [1, 0, 1, 0];
  return { x: t0 * rx + t1, y: -t2 * ry + t3 };
}

// 이 앱의 평면 좌표를 tileTransformation으로 같은 화면 점으로 옮긴다([lat, lng] = [H − sy, sx]).
function appPoint(map: MapProjection, x: number, z: number): { x: number; y: number } {
  const { sx, sy } = gameToSvg(map, x, z);
  const H = planeSize(map).height;
  const [a, b, c, d] = tileTransformation(map);
  return { x: a * sx + b, y: c * (H - sy) + d };
}

const ROTATIONS = [0, 90, 180, 270] as const;
const synthetic = (rotation: Rotation, transform?: [number, number, number, number]): MapProjection => ({
  bounds: [[120, -80], [-40, 200]],
  rotation,
  transform,
});
const SAMPLES: [number, number][] = [[0, 0], [100, -50], [-30, 150], [57.5, 12.25]];

describe.each(ROTATIONS)('rotation %i', (rotation) => {
  const transforms: ([number, number, number, number] | undefined)[] = [undefined, [0.3, 12, 0.3, -7], [-0.5, 3, -0.25, 9]];
  test.each(transforms.map((t) => [t]))('tarkov-dev 화면 점과 같다 (transform %j)', (transform) => {
    const map = synthetic(rotation, transform);
    for (const [x, z] of SAMPLES) {
      const want = tarkovDevPoint(map, x, z);
      const got = appPoint(map, x, z);
      expect(got.x).toBeCloseTo(want.x, 9);
      expect(got.y).toBeCloseTo(want.y, 9);
    }
  });

  test('bounds 두 모서리는 평면의 맞은편 모서리, 평면 크기는 돌린 bounds 크기', () => {
    const map = synthetic(rotation);
    const { width, height } = planeSize(map);
    expect([width, height]).toEqual(rotation % 180 === 0 ? [160, 280] : [280, 160]);
    const corners = [gameToSvg(map, 120, -80), gameToSvg(map, -40, 200)].map((p) => [p.sx + 0, p.sy + 0]);
    expect(corners.flat().sort((a, b) => a - b)).toEqual([0, 0, height, width].sort((a, b) => a - b));
    for (const [sx, sy] of corners) {
      expect([0, width]).toContain(sx);
      expect([0, height]).toContain(sy);
    }
  });

  test('왕복 변환', () => {
    const map = synthetic(rotation, [-0.5, 3, 0.25, 9]);
    for (const [x, z] of SAMPLES) {
      const { sx, sy } = gameToSvg(map, x, z);
      const back = svgToGame(map, sx, sy);
      expect(back.x).toBeCloseTo(x, 9);
      expect(back.z).toBeCloseTo(z, 9);
    }
  });
});

test('방향: rotation 0은 x가 오른쪽, z가 위. 90은 z가 왼쪽, x가 위. 270은 z가 오른쪽, x가 아래', () => {
  const d = (rotation: Rotation, dx: number, dz: number) => {
    const map = synthetic(rotation);
    const a = gameToSvg(map, 0, 0);
    const b = gameToSvg(map, dx, dz);
    return [b.sx - a.sx, b.sy - a.sy];
  };
  expect(d(0, 1, 0)).toEqual([1, 0]);
  expect(d(0, 0, 1)).toEqual([0, -1]);
  expect(d(90, 0, 1)).toEqual([-1, 0]);
  expect(d(90, 1, 0)).toEqual([0, -1]);
  expect(d(180, 1, 0)).toEqual([-1, 0]);
  expect(d(180, 0, 1)).toEqual([0, 1]);
  expect(d(270, 0, 1)).toEqual([1, 0]);
  expect(d(270, 1, 0)).toEqual([0, 1]);
});

test('svgBounds가 있으면 원점은 svgBounds 모서리다 (리저브)', () => {
  const reserve = findMap('reserve')!;
  expect(gameToSvg(reserve, 289, -274)).toEqual({ sx: 0, sy: 0 });
  expect(planeSize(reserve)).toEqual({ width: 592, height: 546 });
});

test('실제 맵(팩토리 90, 랩 270, 쇼어라인 180)도 tarkov-dev 화면 점과 같다', () => {
  for (const id of ['factory', 'the-lab', 'shoreline', 'reserve']) {
    const map = findMap(id)!;
    for (const l of map.labels) {
      const want = tarkovDevPoint(map, l.position[0], l.position[1]);
      const got = appPoint(map, l.position[0], l.position[1]);
      expect(got.x).toBeCloseTo(want.x, 9);
      expect(got.y).toBeCloseTo(want.y, 9);
    }
  }
});

test('90도 단위가 아닌 rotation은 거부한다', () => {
  expect(() => gameToSvg({ ...SHORELINE, rotation: 45 as Rotation }, 0, 0)).toThrow('지원하지 않는 rotation');
});
