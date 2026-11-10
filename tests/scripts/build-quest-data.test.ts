// tests/scripts/build-quest-data.test.ts
import { buildMapData, readBundle } from '../../scripts/build-quest-data';
import type { Objective, Poi } from '../../src/data/types';

const loadFixtureBundle = () => readBundle('tests/fixtures/tarkovdev');
const data = buildMapData(loadFixtureBundle());

function objective(id: string): Objective {
  const found = data.quests.flatMap((q) => q.objectives).find((o) => o.id === id);
  if (!found) throw new Error(`목표 없음: ${id}`);
  return found;
}

function poi(id: number): Poi {
  return data.pois[id];
}

test('쇼어라인 관련 퀘스트만', () => {
  expect(data.quests.map(q => q.id).sort()).toEqual(['A', 'B', 'C', 'E']);
});

const exits = () => data.pois.filter(p => p.kind === 'exit');

test('PMC 플레이어 스폰 2개, PMC/shared 탈출구 8개', () => {
  expect(data.pois.filter(p => p.kind === 'spawn')).toHaveLength(2);
  expect(exits().map(p => p.conditional)).toEqual([true, true, true, true, true, true, true, false]);
});

test('조건부 탈출구의 이유', () => {
  expect(exits().map(p => [p.exitKey, p.conditionReason])).toEqual([
    ['Alpinist', '레드 레벨 + 파라코드 필요 · 방탄복 착용 불가'], // SHORELINE_EXIT_REQUIREMENTS (Cliff Descent)
    ['Shared Gate', '스위치 필요'],
    ['Smugglers_Trail_coop', '협동 탈출(스캐브 필요)'],
    ['RedRebel_alp', '레드 레벨 + 파라코드 필요 · 방탄복 착용 불가'], // SHORELINE_EXIT_REQUIREMENTS (Climber's Trail)
    ['Paid Gate', '스위치 필요 · 통행료: 20,000 루블'], // 화폐는 금액과 화폐 이름
    ['Bunker', '통행료: 가스 분석기 ×1'], // 그 밖의 아이템은 이름과 개수
    ['Pier Boat', '확률 개방 (열리면 초록 연막)'], // SHORELINE_EXIT_REQUIREMENTS
    ['Tunnel', undefined], // 조건 없음
  ]);
  expect(exits()[7]).not.toHaveProperty('conditionReason');
});

test('지점 번호는 스폰 → 목표 후보 → 탈출구 순서로 0부터', () => {
  expect(data.pois.map(p => p.id)).toEqual(data.pois.map((_, i) => i));
  const kinds = data.pois.map(p => p.kind);
  expect(kinds.indexOf('objective')).toBeGreaterThan(kinds.lastIndexOf('spawn'));
  expect(kinds.indexOf('exit')).toBeGreaterThan(kinds.lastIndexOf('objective'));
});

test('중복 zone은 후보 1개로 합친다', () => {
  expect(objective('oA1').candidates).toHaveLength(1);
});

test('possibleLocations는 후보 2개, 열쇠는 한국어 이름의 OR 묶음', () => {
  const o = objective('oB1');
  expect(o.candidates).toHaveLength(2);
  expect(o.keys).toEqual([['열쇠1', '열쇠2']]);
});

test('목표 분류', () => {
  expect(objective('oA1').kind).toBe('route');
  expect(objective('oB2').kind).toBe('offRaid');
  const extract = objective('oE1');
  expect(extract.kind).toBe('onTheWay');
  expect(extract.exitKey).toBe('Alpinist');
  const give = objective('oE2');
  expect(give.kind).toBe('offRaid');
  expect(give.findItems?.[0].fir).toBe(true);
  expect(give.findItems).toEqual([{ id: 'i1', name: '가스 분석기', count: 2, fir: true }]);
});

test('한국어 번역과 영어 대체', () => {
  const quest = (id: string) => data.quests.find((q) => q.id === id);
  expect(quest('A')?.name).toBe('퀘스트 A');
  expect(quest('C')?.name).toBe('Quest C');
  expect(quest('A')?.trader).toBe('프라퍼');
  expect(objective('oA1').description).toBe('A 지점 방문');
  expect(exits().map(p => p.label)).toEqual(
    ['알피니스트', 'Shared Gate (EN)', 'Smugglers_Trail_coop', 'RedRebel_alp', 'Paid Gate', 'Bunker', 'Pier Boat', 'Tunnel'],
  );
});

test('층 표시', () => {
  const floorOf = (o: Objective) => o.candidates.map((id) => poi(id).floor);
  expect(floorOf(objective('oA1'))).toEqual(['3층']); // y = 3
  // y = 0 → 2층, y = -10이고 서관 지하 범위(x -237~-137, z -104~-68) 안 → 지하
  expect(floorOf(objective('oB1'))).toEqual(['2층', '지하']);
  expect(floorOf(objective('oC1'))).toEqual(['지상']); // y = -48, 지하 범위 밖
  expect(poi(0).floor).toBe('지상'); // 스폰 y = -55, 지하 범위 밖
  expect(exits()[3].floor).toBe('지상'); // RedRebel_alp y = -3, 지하 범위 밖
});

test('다른 맵 전용 목표는 빼고 개수만 센다', () => {
  const c = data.quests.find((q) => q.id === 'C');
  expect(c?.objectives.map((o) => o.id)).toEqual(['oC1']);
  expect(c?.otherMapObjectives).toBe(1);
  // maps가 비었거나 없는 목표는 남긴다
  expect(objective('oB2').type).toBe('giveQuestItem');
  expect(objective('oE2').type).toBe('giveItem');
  expect(data.quests.find((q) => q.id === 'E')?.otherMapObjectives).toBe(0);
});

test('좌표는 gameToSvg 값을 그대로 저장한다', () => {
  // SHORELINE bounds[0] = [504, -415] → sx = 504 - x, sy = z + 415
  expect(poi(0)).toMatchObject({ kind: 'spawn', sx: 604, sy: 515 });
  expect(poi(objective('oA1').candidates[0])).toMatchObject({ kind: 'objective', sx: 504, sy: 415 });
});

test('탈출구는 원본 이름 키를 exitKey로 갖는다', () => {
  expect(exits().map(p => p.exitKey)).toEqual(
    ['Alpinist', 'Shared Gate', 'Smugglers_Trail_coop', 'RedRebel_alp', 'Paid Gate', 'Bunker', 'Pier Boat', 'Tunnel'],
  );
});

test('마커 아이템과 사격 조건', () => {
  expect(objective('oC1').markerItem).toEqual({ id: 'm1', name: '표식기', count: 1 });
  expect(objective('oC1').optional).toBe(true);
  expect(objective('oE3').kind).toBe('onTheWay');
  expect(objective('oE3').shoot).toEqual({
    // 사격 대상 표가 한국어 사전보다 먼저다(Marksman: 사전 "저격수" → 표 "저격 스캐브").
    targets: ['스캐브', '저격 스캐브', 'Boss Y', 'bossX'],
    count: 10,
    weapons: ['AKM'],
    wearing: [['UNTAR']],
    zoneNames: [],
  });
});

test('사격 대상 이름은 대상 표 → 한국어 사전 → 영어 → 키 순서', () => {
  expect(objective('oE4').shoot?.targets).toEqual([
    '아무 적', // 사전은 "아무 지역"
    'PMC', // 사전은 "아무 PMC 대원"
    'USEC',
    'BEAR', // 사전은 "BEAR 대원"
    '레이더', // 사전은 "스캐브"
    '스톰트루퍼', // 사전은 키 그대로
    '나이트', // 사전은 영어 "Knight"
    '르샬라 경호원', // 사전에 없음
    'The Wedge', // 한국어 이름이 없어 게임 영어 이름 그대로
  ]);
});

test('목표 지점 이름은 "퀘스트 이름 · 목표 설명"', () => {
  const labels = (id: string) => objective(id).candidates.map((c) => poi(c).label);
  expect(labels('oA1')).toEqual(['퀘스트 A · A 지점 방문']);
  expect(labels('oB1')).toEqual(['퀘스트 B · 의료 기록 찾기', '퀘스트 B · 의료 기록 찾기']);
});

test('출처와 맵 id', () => {
  expect(data.mapId).toBe('shoreline');
  expect(data.source).toBe('json.tarkov.dev/regular');
});
