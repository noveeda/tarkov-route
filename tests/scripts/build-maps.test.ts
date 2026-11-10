// tests/scripts/build-maps.test.ts
import { aspectMismatch, hiddenGroupIds, registryDiff, withHiddenGroups } from '../../scripts/build-maps';
import { findMap, MAPS } from '../../src/maps/registry';

// 표(MAPS)를 원본 maps.json 모양으로 되돌린다.
function upstreamOf(maps: typeof MAPS) {
  const interactive = maps.map((m) => ({
    key: m.id,
    projection: 'interactive',
    bounds: m.bounds,
    svgBounds: m.svgBounds,
    coordinateRotation: m.rotation,
    transform: m.transform,
    svgPath: m.svgSource,
    svgLayer: m.svgLayer,
    heightRange: m.heightRange,
    minZoom: m.minZoom,
    maxZoom: m.maxZoom,
    tilePath: m.tileUrl,
    tileSize: m.tileSize,
    labels: m.labels.map((l) => ({ ...l, size: l.size ?? null, rotation: l.rotation ?? 0, extra: 1 })),
    // 원본 extent bounds에는 세 번째 값(설명 문자열)이 붙어 있다.
    layers: m.layers.map((l) => ({
      ...l,
      extents: l.extents.map((e) => (e.bounds ? { ...e, bounds: e.bounds.map((b) => [...b, 'comment']) } : e)),
    })),
  }));
  const groups: [{ maps: typeof interactive }, { maps: { key: string; projection: string }[] }] = [
    { maps: interactive },
    { maps: [{ key: 'customs-2d', projection: '2D' }] },
  ];
  return groups;
}

test('registryDiff: 원본과 같으면 비어 있다', () => {
  expect(registryDiff(MAPS, upstreamOf(MAPS))).toEqual([]);
});

test('registryDiff: 바뀐 값과 빠진 맵을 알린다', () => {
  const upstream = upstreamOf(MAPS);
  const reserve = upstream[0].maps.find((m) => m.key === 'reserve')!;
  reserve.coordinateRotation = 90;
  reserve.labels = reserve.labels.map((l, i) => (i === 0 ? { ...l, rotation: 45 } : l));
  upstream[0].maps = upstream[0].maps.filter((m) => m.key !== 'terminal');
  const diff = registryDiff(MAPS, upstream);
  expect(diff).toHaveLength(3);
  expect(diff[0]).toMatch(/^reserve\.rotation: 표 180 ≠ 원본 90/);
  expect(diff[1]).toMatch(/^reserve\.labels:/);
  expect(diff[2]).toBe('terminal: 원본에 없음');
});

test('registryDiff: 층 범위(extents)나 show가 바뀌어도 알린다', () => {
  const upstream = upstreamOf(MAPS);
  const interchange = upstream[0].maps.find((m) => m.key === 'interchange')!;
  interchange.layers = interchange.layers.map((l, i) => (i === 0 ? { ...l, show: false, extents: [{ height: [20, 34] }] } : l));
  const diff = registryDiff(MAPS, upstream);
  expect(diff).toHaveLength(1);
  expect(diff[0]).toMatch(/^interchange\.layers:/);
});

test('CSS 선택자로 쓸 수 없는 층 id는 멈춘다(규칙 전체가 무시되므로)', () => {
  expect(() => withHiddenGroups('<svg viewBox="0 0 1 1"></svg>', ['Second_Floor', '2nd Floor'])).toThrow(
    'CSS 선택자로 쓸 수 없는 층 id: 2nd Floor',
  );
});

const SVG = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
  <defs><style>.a{fill:#000}</style></defs>
  <g id="Stairs"/>
  <g id="Ground_Level" data-layer="Ground_Level"><rect class="a" width="10" height="10"/></g>
  <g id="First_Floor" class="shadow" data-keep-with-group="Ground_Level"><g id="inner"/></g>
  <g id="Second_Floor" class="shadow"/>
  <g><rect width="1" height="1"/></g>
</svg>`;

test('기본 층과 함께 두는 그룹을 빼고 id 있는 맨 위 그룹을 숨긴다', () => {
  expect(hiddenGroupIds(SVG, 'Ground_Level')).toEqual(['Stairs', 'Second_Floor']);
});

test('숨길 그룹은 <svg> 바로 안의 <style>로 숨기고 나머지 내용은 그대로 둔다', () => {
  const out = withHiddenGroups(SVG, ['Stairs', 'Second_Floor']);
  expect(out).toContain('viewBox="0 0 200 100"><style>#Stairs, #Second_Floor { display: none; }</style>');
  expect(out.replace('<style>#Stairs, #Second_Floor { display: none; }</style>', '')).toBe(SVG);
  expect(withHiddenGroups(SVG, [])).toBe(SVG);
});

test('aspectMismatch: viewBox 비율과 평면 비율의 차이', () => {
  const customs = findMap('customs')!; // 평면 1070 × 544
  expect(aspectMismatch('<svg viewBox="0 0 1070 544">', customs)).toBeCloseTo(0, 9);
  expect(aspectMismatch('<svg viewBox="0 0 1062.4827 535.17401">', customs)).toBeLessThan(0.02);
  expect(aspectMismatch('<svg viewBox="0 0 544 1070">', customs)).toBeGreaterThan(0.5);
});
