// tests/scripts/quest-maps.test.ts
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadQuestMaps, mapIdOfNormalizedName, mapIdOfRegion, regionOfMapId } from '../../scripts/quest-maps';

const dir = mkdtempSync(join(tmpdir(), 'quest-maps-'));
const file = (name: string, body: unknown) => {
  const p = join(dir, name);
  writeFileSync(p, JSON.stringify(body));
  return p;
};

test('맵 id ↔ 지역 키, 변형 맵은 본 맵', () => {
  expect(mapIdOfRegion('lab')).toBe('the-lab');
  expect(mapIdOfRegion('streets')).toBe('streets-of-tarkov');
  expect(mapIdOfRegion('customs')).toBe('customs');
  expect(regionOfMapId('the-lab')).toBe('lab');
  expect(regionOfMapId('any')).toBe('any');
  expect(mapIdOfNormalizedName('night-factory')).toBe('factory');
  expect(mapIdOfNormalizedName('the-lab-dark')).toBe('the-lab');
  expect(mapIdOfNormalizedName('new-map')).toBeUndefined();
});

test('위키에서 정한 퀘스트만 읽는다(dev로 대신한 퀘스트는 tarkov.dev 그대로 두려고 뺀다)', () => {
  const p = file('ok.json', { quests: [
    { id: 'A', questMaps: ['customs'], questMapsSource: 'wiki' },
    { id: 'B', questMaps: ['woods'], questMapsSource: 'dev' },
  ] });
  expect(loadQuestMaps(p, () => {})).toEqual(new Map([['A', ['customs']]]));
});

test('파일이 없거나 questMaps가 없는 옛 형식이면 경고하고 null(빌드는 tarkov.dev로 계속)', () => {
  const warns: string[] = [];
  expect(loadQuestMaps(join(dir, 'none.json'), (m) => warns.push(m))).toBeNull();
  expect(loadQuestMaps(file('old.json', { quests: [{ id: 'A', recommendedMaps: ['customs'] }] }), (m) => warns.push(m))).toBeNull();
  expect(warns).toHaveLength(2);
  expect(warns[0]).toMatch(/없음.*tarkov\.dev/);
});

test('지역 표에 없는 맵 id는 경고하고 빼며, 맵이 안 남은 퀘스트는 tarkov.dev로 둔다', () => {
  const warns: string[] = [];
  const p = file('unknown.json', { quests: [
    { id: 'A', questMaps: ['customs', 'atlantis'], questMapsSource: 'wiki' },
    { id: 'B', questMaps: ['atlantis'], questMapsSource: 'wiki' },
  ] });
  expect(loadQuestMaps(p, (m) => warns.push(m))).toEqual(new Map([['A', ['customs']]]));
  expect(warns).toEqual([expect.stringContaining('atlantis')]);
});
