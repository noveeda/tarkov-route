// tests/engine/coords.test.ts
import { SHORELINE } from '../../src/maps/shoreline';
import { gameToSvg, svgToGame, svgToCell, cellToSvg } from '../../src/engine/coords';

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
