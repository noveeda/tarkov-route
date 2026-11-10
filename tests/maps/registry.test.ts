// tests/maps/registry.test.ts
import { gameToSvg, planeSize } from '../../src/engine/coords';
import { SHORELINE } from '../../src/maps/shoreline';
import { findMap, isOnBaseLevel, MAPS, type MapEntry, type PlaceLabel } from '../../src/maps/registry';

test('맵 11개가 사용자가 정한 순서와 한국어 이름으로 있다', () => {
  expect(MAPS.map((m) => [m.id, m.label])).toEqual([
    ['ground-zero', '그라운드 제로'],
    ['the-lab', '랩'],
    ['customs', '커스텀'],
    ['streets-of-tarkov', '스오타'],
    ['interchange', '인터체인지'],
    ['reserve', '리저브'],
    ['factory', '팩토리'],
    ['woods', '우드'],
    ['lighthouse', '등대'],
    ['shoreline', '쇼라'],
    ['terminal', '터미널'],
  ]);
});

test('랩만 SVG 없이 타일로 보고 루트를 만들 수 없다. 나머지는 SVG가 public/data/<id>/map.svg에 있다', () => {
  for (const m of MAPS) {
    expect([0, 90, 180, 270]).toContain(m.rotation);
    expect(m.transform).toHaveLength(4);
    if (m.id === 'the-lab') {
      expect(m.routable).toBe(false);
      expect(m.svgUrl).toBeUndefined();
      expect(m.tileUrl).toMatch(/^https:\/\/assets\.tarkov\.dev\/maps\/.*\{z\}\/\{x\}\/\{y\}\.png$/);
      expect(m.tileSize).toBe(175);
    } else {
      expect(m.routable).toBe(true);
      expect(m.svgUrl).toBe(`/data/${m.id}/map.svg`);
      expect(m.svgSource).toMatch(/^https:\/\/assets\.tarkov\.dev\/maps\/svg\/\w+\.svg$/);
      expect(m.svgLayer).toBeTruthy();
      expect(m.tileUrl).toBeUndefined();
    }
  }
});

test('리저브만 svgBounds가 bounds와 다르다', () => {
  expect(MAPS.filter((m) => m.svgBounds).map((m) => m.id)).toEqual(['reserve']);
});

test('쇼어라인 표 값은 SHORELINE 설정과 같다(좌표 결과가 같다)', () => {
  const s = findMap('shoreline')!;
  expect(s.bounds).toEqual(SHORELINE.bounds);
  expect(s.rotation).toBe(SHORELINE.rotation);
  expect(s.svgUrl).toBe(SHORELINE.svgUrl);
  expect(gameToSvg(s, -200.5, 87.25)).toEqual(gameToSvg(SHORELINE, -200.5, 87.25));
});

test('findMap은 모르는 id에 undefined', () => {
  expect(findMap('icebreaker')).toBeUndefined();
  expect(findMap(null)).toBeUndefined();
});

const svgMaps = MAPS.filter((m) => m.svgUrl);
test.each(svgMaps.map((m) => [m.id, m] as const))('%s: 기본 층 지명 라벨은 지도 그림 안에 놓인다', (_id, map: MapEntry) => {
  const { width, height } = planeSize(map);
  const shown = map.labels.filter((l) => isOnBaseLevel(map, l));
  if (map.labels.length > 0) expect(shown.length).toBeGreaterThan(0);
  for (const l of shown) {
    const { sx, sy } = gameToSvg(map, l.position[0], l.position[1]);
    expect(sx, l.text).toBeGreaterThanOrEqual(0);
    expect(sx, l.text).toBeLessThanOrEqual(width);
    expect(sy, l.text).toBeGreaterThanOrEqual(0);
    expect(sy, l.text).toBeLessThanOrEqual(height);
  }
});

test('랩 라벨도 bounds 안에 놓인다', () => {
  const lab = findMap('the-lab')!;
  const { width, height } = planeSize(lab);
  for (const l of lab.labels.filter((x) => isOnBaseLevel(lab, x))) {
    const { sx, sy } = gameToSvg(lab, l.position[0], l.position[1]);
    expect(sx, l.text).toBeGreaterThanOrEqual(0);
    expect(sx, l.text).toBeLessThanOrEqual(width);
    expect(sy, l.text).toBeGreaterThanOrEqual(0);
    expect(sy, l.text).toBeLessThanOrEqual(height);
  }
});

describe('isOnBaseLevel (tarkov-dev markerIsOnActiveLayer, 층을 고르지 않은 화면)', () => {
  const factory = findMap('factory')!; // heightRange [-1, 3], 층 범위에 bounds 없음
  const label = (text: string): PlaceLabel => factory.labels.find((l) => l.text === text)!;

  test('높이 범위가 기본 층에 걸치면 보인다', () => {
    expect(isOnBaseLevel(factory, label('Office Building'))).toBe(true); // top 10000, bottom -1
    expect(isOnBaseLevel(factory, label('Med Tent'))).toBe(true); // top 2, bottom -1
  });
  test('기본 층 위나 아래에만 있으면 숨긴다', () => {
    expect(isOnBaseLevel(factory, label('Locker Rooms'))).toBe(false); // 3~5층
    expect(isOnBaseLevel(factory, label('Pit'))).toBe(false); // 지하
  });
  test('bounds가 있는 층에 높이까지 통째로 들어가면 숨긴다', () => {
    const map: MapEntry = {
      ...factory,
      heightRange: undefined,
      layers: [{ name: 'Mall', show: false, extents: [{ height: [25, 34], bounds: [[[0, 0], [10, 10]]] }] }],
    };
    expect(isOnBaseLevel(map, { text: 'in', position: [5, 5], top: 30, bottom: 26 })).toBe(false);
    expect(isOnBaseLevel(map, { text: 'outside', position: [50, 5], top: 30, bottom: 26 })).toBe(true);
    expect(isOnBaseLevel(map, { text: 'no height', position: [5, 5] })).toBe(true); // top 1000, bottom −1000은 통째로 들어가지 않는다
  });
  test('기본 층 bounds 밖이면 숨긴다', () => {
    expect(isOnBaseLevel(factory, { text: 'far', position: [500, 500] })).toBe(false);
  });
});

test('인터체인지: tarkov-dev는 2nd Floor(show: true)를 기본으로 켜지만 이 앱은 기본 층만 보인다', () => {
  const interchange = findMap('interchange')!;
  expect(interchange.layers.find((l) => l.name === '2nd Floor')?.show).toBe(true);
  const shown = interchange.labels.filter((l) => isOnBaseLevel(interchange, l)).map((l) => l.text);
  expect(shown).toContain('Power Station'); // 몰 밖 라벨
  expect(shown).not.toContain('IDEA'); // 몰 2층 가게
  expect(shown).toHaveLength(14);
});
