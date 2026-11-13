// tests/app/mapChoice.test.ts
import { loadMapId, pageTitle, saveMapId } from '../../src/app/mapChoice';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

const throwing = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
} as unknown as Storage;

test('저장한 맵을 되살린다', () => {
  const s = memoryStorage();
  saveMapId(s, 'factory');
  expect(loadMapId(s)).toBe('factory');
});

test('저장한 것이 없거나 모르는 id면 쇼어라인', () => {
  const s = memoryStorage();
  expect(loadMapId(s)).toBe('shoreline');
  saveMapId(s, 'icebreaker');
  expect(loadMapId(s)).toBe('shoreline');
  expect(loadMapId(null)).toBe('shoreline');
});

test('저장소가 예외를 던져도 멈추지 않는다', () => {
  expect(loadMapId(throwing)).toBe('shoreline');
  expect(() => saveMapId(throwing, 'woods')).not.toThrow();
});

test('브라우저 탭 제목은 고른 맵의 영어 이름을 따른다. 루트 맵은 "Quest Route", 나머지는 "Map"', () => {
  expect(pageTitle('customs')).toBe('Customs Quest Route');
  expect(pageTitle('shoreline')).toBe('Shoreline Quest Route');
  expect(pageTitle('woods')).toBe('Woods Quest Route');
  expect(pageTitle('lighthouse')).toBe('Lighthouse Quest Route');
  expect(pageTitle('the-lab')).toBe('The Lab Map');
});
