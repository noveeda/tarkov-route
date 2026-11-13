import { mapFromArgs } from '../../scripts/map-arg.ts';
import { dataDir, ROUTE_MAPS } from '../../src/maps/route-maps.ts';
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

// 스폰 툴팁 "지하"는 사용자가 스폰 층 판정을 확인한 맵에서만 켠다. 그라운드 제로는 통합 때, 리저브·팩토리는 2026-11-14 스폰 층 확인 뒤
// 켰다(리저브는 지상 스폰 2가 지하로 잡히던 판정을 고침). 다른 맵은 확인 전이라 끈다.
test('지하 스폰 표기는 스폰 층을 확인한 맵(그라운드 제로·리저브·팩토리)만 켠다', () => {
  const on = Object.entries(ROUTE_MAPS).filter(([, m]) => m.undergroundSpawnNote).map(([id]) => id).sort();
  expect(on).toEqual(['factory', 'ground-zero', 'reserve']);
});
