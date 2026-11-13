import { keepFitted } from '../../src/app/mapFit';

// Leaflet 지도 대신 쓰는 작은 이벤트 흉내. on/off는 Leaflet처럼 공백으로 여러 이벤트를 받는다.
function fakeMap() {
  const handlers = new Map<string, Set<() => void>>();
  const each = (types: string, f: (t: string) => void) => types.split(' ').forEach(f);
  return {
    on(types: string, fn: () => void) {
      each(types, (t) => (handlers.get(t) ?? handlers.set(t, new Set()).get(t)!).add(fn));
      return this;
    },
    off(types: string, fn: () => void) {
      each(types, (t) => handlers.get(t)?.delete(fn));
      return this;
    },
    fire(type: string) {
      for (const fn of [...(handlers.get(type) ?? [])]) fn();
    },
    count(type: string) {
      return handlers.get(type)?.size ?? 0;
    },
  };
}

test('처음에 한 번 맞추고, 지도 칸 크기가 바뀌면 다시 맞춘다', () => {
  const map = fakeMap();
  // Leaflet fitBounds(animate: false)는 맞추는 도중에 movestart·zoomstart를 낸다.
  const fit = vi.fn(() => {
    map.fire('zoomstart');
    map.fire('movestart');
  });
  keepFitted(map, fit);
  expect(fit).toHaveBeenCalledTimes(1);
  map.fire('resize');
  map.fire('resize');
  expect(fit).toHaveBeenCalledTimes(3);
});

test.each(['zoomstart', 'movestart'])('사용자가 직접 움직인 뒤(%s)에는 크기가 바뀌어도 다시 맞추지 않는다', (event) => {
  const map = fakeMap();
  const fit = vi.fn();
  keepFitted(map, fit);
  map.fire(event);
  map.fire('resize');
  expect(fit).toHaveBeenCalledTimes(1);
});

test('정리하면 이벤트를 모두 뗀다', () => {
  const map = fakeMap();
  const stop = keepFitted(map, () => {});
  stop();
  expect(map.count('resize') + map.count('zoomstart') + map.count('movestart')).toBe(0);
});
