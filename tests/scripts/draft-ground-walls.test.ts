// tests/scripts/draft-ground-walls.test.ts — 지상 건물 외벽 고리 뽑기(스트리트)
import { innerEdgeSegments, keepEntrances } from '../../scripts/draft-ground-walls';
import { supercoverCells } from '../../src/engine/walls';
import { gridFrom } from '../engine/helpers';

// '.' = 덩어리(칠한 칸), '#' = 덩어리 밖
const cellsOf = (segs: ReturnType<typeof innerEdgeSegments>) =>
  new Set(segs.flatMap((s) => supercoverCells(s, 1).map(([c, r]) => `${c},${r}`)));

test('외벽 = 덩어리 가장자리 칸(덩어리 밖 칸과 8방향으로 붙은 칸), 가운데는 넣지 않는다', () => {
  const mass = gridFrom(['#####', '#...#', '#...#', '#...#', '#####']);
  const cells = cellsOf(innerEdgeSegments(mass));
  expect([...cells].sort()).toEqual(['1,1', '1,2', '1,3', '2,1', '2,3', '3,1', '3,2', '3,3']);
});

test('지도 끝에 닿은 쪽은 외벽이 아니다(격자 밖은 덩어리 밖으로 보지 않음)', () => {
  const mass = gridFrom(['...#', '...#', '...#']);
  expect([...cellsOf(innerEdgeSegments(mass))].sort()).toEqual(['2,0', '2,1', '2,2']);
});

test('다시 뽑아도 출입구는 새 외벽의 가장 가까운 선분 위로 다시 붙이고, 3 m 넘게 떨어지면 멈춘다', () => {
  const exterior = [{ a: { sx: 0.5, sy: 0.5 }, b: { sx: 10.5, sy: 0.5 } }];
  const kept = keepEntrances(exterior, [{ a: { sx: 4, sy: 1 }, b: { sx: 5.5, sy: 1 } }]);
  expect(kept).toEqual([{ a: { sx: 4, sy: 0.5 }, b: { sx: 5.5, sy: 0.5 } }]);
  expect(() => keepEntrances(exterior, [{ a: { sx: 4, sy: 9 }, b: { sx: 5.5, sy: 9 } }])).toThrow(/출입구 1/);
});
