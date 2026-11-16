// tests/scripts/build-quest-regions.test.ts
import { readBundle } from '../../scripts/build-quest-data';
import { buildQuestRegions, REGIONS } from '../../scripts/build-quest-regions';

const loadFixtureBundle = () => readBundle('tests/fixtures/tarkovdev');
const regions = buildQuestRegions(loadFixtureBundle());
const ids = (key: string) => {
  const region = regions.regions.find((r) => r.key === key);
  if (!region) throw new Error(`지역 없음: ${key}`);
  return region.tasks.map((t) => t.id);
};

test('지역은 사용자가 정한 순서와 이름. 목록에 없던 미궁·쇄빙선은 터미널 뒤, 아무지역은 맨 끝', () => {
  expect(regions.regions.map((r) => r.label)).toEqual([
    '그라운드 제로', '랩', '커스텀', '스오타', '인터체인지', '리저브', '팩토리', '우드', '등대', '쇼라', '터미널', '미궁', '쇄빙선', '아무지역',
  ]);
  expect(REGIONS.find((r) => r.label === '그라운드 제로')!.normalizedNames).toEqual(['ground-zero', 'ground-zero-21', 'ground-zero-tutorial']);
  expect(REGIONS.find((r) => r.label === '랩')!.normalizedNames).toEqual(['the-lab', 'the-lab-dark', 'infected-lab']);
  expect(REGIONS.find((r) => r.label === '팩토리')!.normalizedNames).toEqual(['factory', 'night-factory', 'infected-factory']);
  expect(REGIONS.find((r) => r.label === '아무지역')!.normalizedNames).toEqual([]);
});

test('task.map과 목표들의 맵 모두의 지역에 넣는다. 여러 지역에 들어갈 수 있다', () => {
  // A·B·E: 쇼어라인. C: task.map 세관 + 목표 쇼어라인·세관. V: task.map 없음 + 목표 세관·쇼어라인
  expect(ids('shoreline')).toEqual(['C', 'V', 'A', 'B', 'E']); // 최소 레벨, 다음 이름 순서
  expect(ids('customs')).toEqual(['C', 'V']);
});

test('task.map도 목표 맵도 없으면 아무지역', () => {
  expect(ids('any')).toEqual(['D']); // 목표의 maps가 없거나 빈 배열
});

test('퀘스트가 없는 지역도 빈 목록으로 둔다', () => {
  expect(ids('lighthouse')).toEqual([]);
  expect(ids('ground-zero')).toEqual([]);
});

test('퀘스트 이름은 한국어 → 영어 → 키, 트레이더는 한국어 이름', () => {
  const shoreline = regions.regions.find((r) => r.key === 'shoreline')!;
  expect(shoreline.tasks.find((t) => t.id === 'A')).toEqual({ id: 'A', name: '퀘스트 A', trader: '프라퍼', minPlayerLevel: 5 });
  expect(shoreline.tasks.find((t) => t.id === 'C')!.name).toBe('Quest C');
  expect(regions.regions.find((r) => r.key === 'any')!.tasks[0].name).toBe('D name');
});

test('모든 퀘스트가 한 지역 이상에 들어간다. 쇼어라인 제외 표(Vitamins)는 지역 분류에서는 빼지 않는다', () => {
  const placed = new Set(regions.regions.flatMap((r) => r.tasks.map((t) => t.id)));
  expect([...placed].sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'V']);
});

describe('모르는 맵이면 빌드를 멈춘다', () => {
  test('maps.json에 지역 표에 없는 normalizedName이 있으면', () => {
    const raw = loadFixtureBundle();
    raw.maps.data.maps['5704e4dad2720bb55b8b4567'].normalizedName = 'new-map';
    expect(() => buildQuestRegions(raw)).toThrow(/new-map/);
  });

  test('퀘스트가 maps.json에 없는 맵 id를 가리키면', () => {
    const raw = loadFixtureBundle();
    raw.tasks.data.tasks.D.map = 'missing-map';
    expect(() => buildQuestRegions(raw)).toThrow(/D.*missing-map/);
  });
});

test('위키 기준 수행 맵(questMaps)이 있는 퀘스트는 그 지역에만 넣는다(위키 아무 지역은 아무지역)', () => {
  const r = buildQuestRegions(loadFixtureBundle(), new Map([['A', ['customs']], ['D', ['shoreline']], ['C', ['the-lab']], ['B', ['any']]]));
  const of = (key: string) => r.regions.find((x) => x.key === key)!.tasks.map((t) => t.id);
  expect(of('shoreline')).toEqual(['D', 'V', 'E']); // 최소 레벨, 다음 이름 순서
  expect(of('customs')).toEqual(['V', 'A']);
  expect(of('lab')).toEqual(['C']);
  expect(of('any')).toEqual(['B']);
  // questMaps가 없으면(null) 지금 그대로
  expect(buildQuestRegions(loadFixtureBundle(), null).regions.map((x) => x.tasks.map((t) => t.id))).toEqual(
    regions.regions.map((x) => x.tasks.map((t) => t.id)),
  );
});
