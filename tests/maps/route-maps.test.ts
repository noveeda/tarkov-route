import { mapFromArgs } from '../../scripts/map-arg.ts';
import { dataDir } from '../../src/maps/route-maps.ts';
// 쇼어라인 설정·생성물이 그대로인지는 shoreline-baseline.test.ts가 본다.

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
