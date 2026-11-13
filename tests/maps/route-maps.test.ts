import { mapFromArgs } from '../../scripts/map-arg.ts';
import { dataDir, ROUTE_MAPS } from '../../src/maps/route-maps.ts';
import { SHORELINE_PAINT_ORDER } from '../../src/maps/shoreline.ts';

test('쇼어라인 칠하기 순서는 지금 표 그대로', () => {
  expect(ROUTE_MAPS.shoreline.paintOrder).toEqual(SHORELINE_PAINT_ORDER);
});

test('데이터 폴더는 data/<id>/', () => {
  expect(dataDir('customs')).toBe('data/customs/');
  expect(dataDir('shoreline')).toBe('data/shoreline/');
});

test('--map으로 맵을 고른다', () => {
  expect(mapFromArgs(['node', 'x.ts', '--map', 'customs']).id).toBe('customs');
});

test('--map이 없으면 쇼어라인', () => {
  expect(mapFromArgs([]).id).toBe('shoreline');
  expect(mapFromArgs(['node', 'x.ts', '--refresh']).id).toBe('shoreline');
});

test('모르는 맵이면 목록과 함께 멈춘다', () => {
  expect(() => mapFromArgs(['--map', 'nope'])).toThrow(/nope.*shoreline/s);
});
