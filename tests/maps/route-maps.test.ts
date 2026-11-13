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

// 스폰 툴팁 "지하"는 사용자가 스폰 층 판정을 확인한 맵(그라운드 제로)에서만 켠다. 리저브(높이 12.6 스폰이 Bunkers 범위에 걸림)·
// 팩토리(-2.6 m 스폰 30개가 Tunnels)는 확인 전이라 끈다(통합 검토 I1).
test('지하 스폰 표기는 그라운드 제로만 켠다', () => {
  const on = Object.entries(ROUTE_MAPS).filter(([, m]) => m.undergroundSpawnNote).map(([id]) => id);
  expect(on).toEqual(['ground-zero']);
});
