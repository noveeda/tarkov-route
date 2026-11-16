// tests/scripts/build-quest-data.test.ts
import { areaEntryPoints, buildMapData, clusterPoints, curatedTableMismatches, isAreaOutline, NO_LOCATION_NOTE, readBundle } from '../../scripts/build-quest-data';
import type { Objective, Poi } from '../../src/data/types';
import { gameToSvg } from '../../src/engine/coords';
import { SHORELINE, SHORELINE_ROUTE_MAP } from '../../src/maps/shoreline';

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

test('쇼어라인 관련 퀘스트만. 제외 표의 퀘스트(V = vitamins-bear)는 쇼어라인 목표가 있어도 뺀다', () => {
  expect(data.quests.map(q => q.id).sort()).toEqual(['A', 'B', 'C', 'E']);
  expect(data.pois.some((p) => p.label.startsWith('V name'))).toBe(false);
});

const exits = () => data.pois.filter(p => p.kind === 'exit');
const exit = (key: string) => {
  const found = exits().find((p) => p.exitKey === key);
  if (!found) throw new Error(`탈출구 없음: ${key}`);
  return found;
};

test('PMC 플레이어 스폰 3개를 20m 안끼리 묶어 스폰 지점 2개, PMC/shared 탈출구 9개', () => {
  expect(data.pois.filter(p => p.kind === 'spawn')).toHaveLength(2);
  expect(exits().map(p => p.conditional)).toEqual([true, true, true, true, true, true, false, true, true]);
});

test('지금 게임에 없는 탈출구(Alpinist, Rock Passage, CCP Temporary)는 지점으로 만들지 않는다', () => {
  const keys = exits().map((p) => p.exitKey);
  for (const key of ['Alpinist', 'Rock Passage', 'CCP Temporary']) expect(keys).not.toContain(key);
});

test('조건부 탈출구의 이유', () => {
  expect(exits().map(p => [p.exitKey, p.conditionReason])).toEqual([
    ['Shared Gate', '스위치 필요'],
    ['Smugglers_Trail_coop', '협동 탈출 (스캐브 + PMC)'], // 조건 표가 자동 문구("협동 탈출(스캐브 필요)")를 대신한다
    ['RedRebel_alp', 'Red Rebel 아이스 픽 + 파라코드 · 방탄조끼 미장착'], // Climber's Trail
    ['Paid Gate', '스위치 필요 · 통행료: 20,000 루블'], // 화폐는 금액과 화폐 이름
    ['Bunker', '통행료: 가스 분석기 ×1'], // 그 밖의 아이템은 이름과 개수
    ['Pier Boat', '확률 개방 (초록 신호탄 = 열림)'],
    ['Tunnel', undefined], // 조건 없음
    // 원본에 통행료(20,000 루블)가 있어도 조건 표의 문구만 쓴다
    ['Shorl_V-Ex', '1인당 20,000루블 (최대 5명, 스캐브 카르마에 따라 변동) · 1회용'],
    ['shoreline_secret_heartbeat', 'Heartbeat 암호 쪽지 필요'], // Mountain Bunker. 원본 통행료(가스 분석기) 대신
  ]);
  expect(exit('Tunnel')).not.toHaveProperty('conditionReason');
});

describe('맵 이동', () => {
  test('트랜짓은 지점이 아니라 따로 둔다: 이동할 맵의 한국어 이름, 좌표, 층', () => {
    expect(data.transits).toEqual([
      {
        id: '24', sx: 87.22, sy: 200.85, floor: '지상', target: '등대',
        condition: '레이드 시작 1분 후 · 등대로 가는 길 탈출구 앞',
      },
      // 조건 표에 없는 맵이면 condition이 없다. y -9.83이고 서관 지하 범위 안 → 지하
      { id: '43', sx: 699.13, sy: 332.07, floor: '지하', target: '세관' },
    ]);
  });

  test('이동할 맵이 maps.json에 없으면 빌드를 멈춘다', () => {
    const raw = loadFixtureBundle();
    raw.maps.data.maps['5704e554d2720bac5b8b456e'].transits![0].map = 'missing';
    expect(() => buildMapData(raw)).toThrow(/트랜짓 24.*missing/);
  });
});

describe('조건 표와 원본 맞춰 보기', () => {
  test('표에만 있는 키, 표에 없는 PMC 탈출구, 조건 표에 없는 맵 이동을 모두 알린다', () => {
    // 픽스처는 일부러 어긋난다: 가짜 탈출구(Shared Gate 등)와 세관 트랜짓이 표에 없고, 실제 탈출구 3개가 원본에 없다.
    expect(curatedTableMismatches(loadFixtureBundle())).toEqual([
      '표에 있는 탈출구가 원본에 없음: Lighthouse_pass',
      '표에 있는 탈출구가 원본에 없음: Road to Customs',
      '표에 있는 탈출구가 원본에 없음: Road_at_railbridge',
      '표에 없는 탈출구: Shared Gate',
      '표에 없는 탈출구: Paid Gate',
      '표에 없는 탈출구: Bunker',
      '조건 표에 없는 맵 이동: 43 → customs',
    ]);
  });

  test('조건 없는 탈출구에 원본 조건이 생기면 알린다', () => {
    const raw = loadFixtureBundle();
    const tunnel = raw.maps.data.maps['5704e554d2720bac5b8b456e'].extracts.find((e) => e.name === 'Tunnel')!;
    tunnel.switches = [{ id: 'sw' }];
    expect(curatedTableMismatches(raw)).toContain('조건 없는 탈출구에 원본 조건(스위치·통행료)이 생김: Tunnel');
  });

  test('퀘스트 제외 표의 이름이 원본에서 사라지면 알린다', () => {
    const raw = loadFixtureBundle();
    raw.tasks.data.tasks.V.normalizedName = 'vitamins-renamed';
    expect(curatedTableMismatches(raw)).toContain('제외 표에 있는 퀘스트가 원본에 없음: vitamins-bear');
  });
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
  expect(exits().map(p => p.label)).toEqual([
    'Shared Gate (EN)', 'Smugglers_Trail_coop', 'RedRebel_alp', 'Paid Gate', 'Bunker', 'Pier Boat', '터널', 'Shorl_V-Ex',
    'shoreline_secret_heartbeat',
  ]);
});

test('층 표시', () => {
  const floorOf = (o: Objective) => o.candidates.map((id) => poi(id).floor);
  expect(floorOf(objective('oA1'))).toEqual(['3층']); // y = 3
  // y = 0 → 2층, y = -10이고 서관 지하 범위(x -237~-137, z -104~-68) 안 → 지하
  expect(floorOf(objective('oB1'))).toEqual(['2층', '지하']);
  expect(floorOf(objective('oC1'))).toEqual(['지상']); // y = -48, 지하 범위 밖
  expect(poi(1).floor).toBe('지상'); // 스폰 y = -55, 지하 범위 밖
  expect(exit('RedRebel_alp').floor).toBe('지상'); // y = -3, 지하 범위 밖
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

test('퀘스트를 주는 트레이더의 우호도 레벨과 평판 조건만 담는다', () => {
  const quest = (id: string) => data.quests.find((q) => q.id === id)!;
  expect(quest('A').loyaltyLevel).toBe(2);
  // 다른 트레이더(T2 LL4) 조건은 뺀다
  expect(quest('B').loyaltyLevel).toBe(3);
  expect(quest('B').reputation).toEqual({ compare: '>=', value: 0.2 });
  // 펜스의 음수 평판 퀘스트처럼 비교가 "이하"인 조건도 그대로 둔다
  expect(quest('E')).not.toHaveProperty('loyaltyLevel');
  expect(quest('E').reputation).toEqual({ compare: '<=', value: -1 });
  expect(quest('C')).not.toHaveProperty('loyaltyLevel');
  expect(quest('C')).not.toHaveProperty('reputation');
  expect(quest('A')).not.toHaveProperty('reputation');
});

describe('트레이더 조건이 원본에서 바뀌면 빌드를 멈춘다', () => {
  type Req = { id: string; requirementType: string; compareMethod: string; value: number; trader: string };
  const buildWith = (reqs: Req[]) => {
    const raw = loadFixtureBundle();
    raw.tasks.data.tasks.B.traderRequirements = reqs;
    return () => buildMapData(raw);
  };
  const req = (requirementType: string, compareMethod: string, value = 1): Req =>
    ({ id: 'r', requirementType, compareMethod, value, trader: 'T1' });

  test('모르는 비교', () => {
    expect(buildWith([req('reputation', '=')])).toThrow(/B: 트레이더 조건 reputation의 비교 = /);
  });
  test('"이상"이 아닌 LL 조건', () => {
    expect(buildWith([req('level', '<')])).toThrow(/B: 트레이더 조건 level의 비교 < /);
  });
  test('모르는 조건 종류', () => {
    expect(buildWith([req('standing', '>=')])).toThrow(/B: 모르는 트레이더 조건 standing/);
  });
  test('같은 종류 조건이 둘', () => {
    expect(buildWith([req('reputation', '>=', 0.2), req('reputation', '<=', 1)])).toThrow(/B: 트레이더 조건 reputation이 2개/);
  });
  test('다른 트레이더 조건은 따지지 않는다', () => {
    expect(buildWith([{ ...req('standing', '='), trader: 'T2' }])).not.toThrow();
  });
});

test('좌표는 gameToSvg 값을 그대로 저장한다', () => {
  // SHORELINE bounds[0] = [504, -415] → sx = 504 - x, sy = z + 415
  expect(poi(0)).toMatchObject({ kind: 'spawn', sx: 304, sy: 215 }); // s2 (200, -200)
  expect(poi(objective('oA1').candidates[0])).toMatchObject({ kind: 'objective', sx: 504, sy: 415 });
});

describe('스폰 묶기', () => {
  const spawns = () => data.pois.filter((p) => p.kind === 'spawn');

  test('20m 안의 스폰은 무리의 중심 한 지점으로, 멤버 수와 멤버 위치를 함께 둔다', () => {
    // s1 (-100, 100)과 s5 (-110, 100)은 10m 떨어져 한 무리, s2 (200, -200)는 혼자다.
    expect(spawns().map((p) => p.members)).toEqual([1, 2]);
    expect(spawns()[1]).toMatchObject({ sx: 609, sy: 515, floor: '지상' }); // 중심 (-105, 100)
    expect(spawns()[1].memberPoints).toEqual([{ sx: 604, sy: 515 }, { sx: 614, sy: 515 }]);
    expect(spawns()[0].memberPoints).toEqual([{ sx: 304, sy: 215 }]);
  });

  test('번호는 중심의 sy, 다음 sx 순서', () => {
    expect(spawns().map((p) => p.label)).toEqual(['스폰 1', '스폰 2']);
  });

  test('단일 연결: 이웃끼리만 20m 안이어도 한 무리', () => {
    const at = (x: number, z: number) => ({ x, y: 0, z });
    // 0-1, 1-2는 15m, 0-2는 30m. 3은 2에서 21m.
    expect(clusterPoints([at(0, 0), at(15, 0), at(30, 0), at(51, 0)], 20)).toEqual([[0, 1, 2], [3]]);
    // 경계 20m는 묶는다. 무리 안 순서는 원래 순서.
    expect(clusterPoints([at(20, 0), at(100, 0), at(0, 0)], 20)).toEqual([[0, 2], [1]]);
  });
});

test('탈출구는 원본 이름 키를 exitKey로 갖는다', () => {
  expect(exits().map(p => p.exitKey)).toEqual([
    'Shared Gate', 'Smugglers_Trail_coop', 'RedRebel_alp', 'Paid Gate', 'Bunker', 'Pier Boat', 'Tunnel', 'Shorl_V-Ex',
    'shoreline_secret_heartbeat',
  ]);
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

describe('영역 미션', () => {
  const rect = (w: number, h: number, x0 = 0, z0 = 0) => [
    { x: x0, y: 3, z: z0 },
    { x: x0 + w, y: 3, z: z0 },
    { x: x0 + w, y: 3, z: z0 + h },
    { x: x0, y: 3, z: z0 + h },
  ];
  // 픽스처의 oA1(zone zA)에 경계를 붙인 번들.
  const withOutline = (outline: Array<{ x: number; y: number; z: number }>) => {
    const raw = loadFixtureBundle();
    const tasks = raw.tasks.data.tasks as unknown as Record<string, { objectives: Array<{ id: string; zones?: Array<Record<string, unknown>> }> }>;
    for (const o of tasks.A.objectives) if (o.id === 'oA1') for (const z of o.zones ?? []) z.outline = outline;
    return buildMapData(raw);
  };

  test('경계 폭이 40m 이상이면 영역 미션, 아니면 지금처럼 중심 후보', () => {
    expect(isAreaOutline(rect(40, 5))).toBe(true);
    expect(isAreaOutline(rect(5, 40))).toBe(true);
    expect(isAreaOutline(rect(39.9, 39.9))).toBe(false);
    const small = withOutline(rect(30, 30));
    const o = small.quests.flatMap((q) => q.objectives).find((x) => x.id === 'oA1')!;
    expect(o.area).toBeUndefined();
    expect(o.candidates).toHaveLength(1);
  });

  test('진입점은 둘레 ÷ 16 간격(최소 20m), 최대 16개', () => {
    expect(areaEntryPoints(rect(209, 22))).toHaveLength(16); // 둘레 462 → 간격 28.9
    expect(areaEntryPoints(rect(40, 40))).toHaveLength(8); // 둘레 160 → 최소 간격 20
    expect(areaEntryPoints(rect(1510, 441))).toHaveLength(16);
    const pts = areaEntryPoints(rect(40, 40));
    expect(pts[0]).toEqual({ x: 0, z: 0 });
    expect(pts[1]).toEqual({ x: 20, z: 0 });
    expect(pts[2]).toEqual({ x: 40, z: 0 });
    expect(pts[3]).toEqual({ x: 40, z: 20 });
  });

  test('영역 미션은 중심 후보 대신 경계 진입점을 후보로 갖고, 경계 다각형(SVG)을 담는다', () => {
    const big = withOutline(rect(60, 20, -30, -10));
    const o = big.quests.flatMap((q) => q.objectives).find((x) => x.id === 'oA1')!;
    expect(o.kind).toBe('route');
    expect(o.candidates).toHaveLength(8); // 둘레 160 → 20m 간격
    expect(o.area!.outline).toHaveLength(4);
    const centre = big.pois[o.candidates[0]];
    expect(centre.floor).toBe('지상'); // 높이와 상관없이 영역 진입점은 지상
    // 경계 위의 점이다: 진입점 하나는 경계 첫 꼭짓점
    expect({ sx: centre.sx, sy: centre.sy }).toEqual(o.area!.outline[0]);
  });
});

describe('잠긴 문(리조트)', () => {
  const withLocks = () => {
    const raw = loadFixtureBundle();
    const shoreline = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === 'shoreline')!;
    (shoreline as unknown as { locks: unknown[] }).locks = [
      { lockType: 'door', key: 'i1', needsPower: false, position: { x: 0, y: 3, z: 0 } }, // 안, 3층
      { lockType: 'door', key: 'unknown-key', needsPower: false, position: { x: 0, y: -6, z: 0 } }, // 안, 높이로 지상
      { lockType: 'trunk', key: 'i1', needsPower: false, position: { x: 400, y: 0, z: 400 } }, // 범위 밖
    ];
    return raw;
  };
  const at = (x: number, z: number) => gameToSvg(SHORELINE, x, z);

  test('리조트 범위 안의 잠긴 문만, 높이로 층을 정하고 열쇠는 한국어 이름', () => {
    const c = at(0, 0);
    const d = buildMapData(withLocks(), { resortBounds: { x0: c.sx - 5, y0: c.sy - 5, x1: c.sx + 5, y1: c.sy + 5 } });
    expect(d.locks).toEqual([
      { sx: round(c.sx), sy: round(c.sy), floor: '3층', keyName: '가스 분석기' },
      { sx: round(c.sx), sy: round(c.sy), floor: '지상', keyName: 'unknown-key' },
    ]);
  });
  test('리조트 범위를 주지 않으면 잠긴 문을 넣지 않는다', () => {
    expect(buildMapData(withLocks()).locks).toBeUndefined();
  });
});
const round = (v: number) => Math.round(v * 100) / 100;

// 걸어서 못 가는 곳(우드 Train Depot 사용자 판정). 원본 없이 fixture로 규칙을 확인한다.
// 사각형 x 490–510, y 405–430: oA1(504,415) 모두 안, oB1(494,425 / 684,335) 일부만 안, oC1(524,445) 밖.
describe('noWalkAreas', () => {
  const area = { name: 'Depot', note: '걸어서 못 감', rect: { x0: 490, y0: 405, x1: 510, y1: 430 } };
  const walled = buildMapData(loadFixtureBundle(), { map: { ...SHORELINE_ROUTE_MAP, noWalkAreas: [area] } });
  const obj = (id: string) => walled.quests.flatMap((q) => q.objectives).find((o) => o.id === id)!;
  const at = (ids: number[]) => ids.map((i) => [walled.pois[i].sx, walled.pois[i].sy]);

  test('후보가 모두 안이면 사유를 붙이고 후보 지점은 남긴다(지도 마커·카드)', () => {
    expect(obj('oA1').noWalk).toBe('Depot: 걸어서 못 감');
    expect(at(obj('oA1').candidates)).toEqual([[504, 415]]);
  });

  test('후보 일부만 안이면 사유 없이 안쪽 후보를 뺀다(역 밖 칸으로 보정돼 루트에 들어가지 않게)', () => {
    expect(obj('oB1').noWalk).toBeUndefined();
    expect(at(obj('oB1').candidates)).toEqual([[684, 335]]);
  });

  test('밖이거나 x1·y1 경계 위면 그대로다', () => {
    expect(obj('oC1').noWalk).toBeUndefined();
    const edge = buildMapData(loadFixtureBundle(), {
      map: { ...SHORELINE_ROUTE_MAP, noWalkAreas: [{ ...area, rect: { x0: 400, y0: 400, x1: 504, y1: 415 } }] },
    });
    const a1 = edge.quests.flatMap((q) => q.objectives).find((o) => o.id === 'oA1')!;
    expect(a1.noWalk).toBeUndefined();
    expect(a1.candidates).toHaveLength(1);
  });
});

// 위키 기준 수행 맵(설계 5.3-2). questMaps: 퀘스트 id → 위키 맵 id. 없는 퀘스트는 tarkov.dev 그대로.
describe('위키 기준 수행 맵(questMaps)', () => {
  const build = (entries: Array<[string, string[]]>) => buildMapData(loadFixtureBundle(), { questMaps: new Map(entries) });
  const quest = (d: ReturnType<typeof build>, id: string) => d.quests.find((q) => q.id === id);

  test('questMaps가 없거나 비면 tarkov.dev 기준과 같다', () => {
    const { builtAt: _a, ...plain } = buildMapData(loadFixtureBundle());
    const { builtAt: _b, ...empty } = build([]);
    const { builtAt: _c, ...nul } = buildMapData(loadFixtureBundle(), { questMaps: null });
    expect(empty).toEqual(plain);
    expect(nul).toEqual(plain);
  });

  test('위키 맵에 이 맵이 없으면 빼고(좌표도 루트 후보가 아님), 있으면 tarkov.dev에 없어도 넣는다', () => {
    const d = build([['A', ['customs']], ['D', ['shoreline']]]);
    expect(d.quests.map((q) => q.id).sort()).toEqual(['B', 'C', 'D', 'E']);
    expect(d.pois.some((p) => p.label.startsWith('퀘스트 A'))).toBe(false);
    // D는 목표에 맵이 없다: 어느 맵에서나 하는 목표로 남는다
    expect(quest(d, 'D')!.objectives.map((o) => [o.id, o.kind])).toEqual([['oD0', 'offRaid'], ['oD1', 'onTheWay']]);
  });

  test('tarkov.dev가 위키 맵 아닌 곳에만 둔 목표는 이 맵의 위치 정보 없음 목표(루트 후보 아님)', () => {
    const d = build([['C', ['shoreline']]]);
    const c = quest(d, 'C')!;
    const oC2 = c.objectives.find((o) => o.id === 'oC2')!;
    expect(oC2).toMatchObject({ kind: 'route', candidates: [], noWalk: NO_LOCATION_NOTE });
    expect(NO_LOCATION_NOTE).toBe('위치 정보 없음(위키 참고)');
    expect(c.otherMapObjectives).toBe(0);
    // 이 맵 좌표가 있는 목표는 그대로
    expect(c.objectives.find((o) => o.id === 'oC1')!.candidates.length).toBeGreaterThan(0);
  });

  test('다른 위키 맵에 있는 목표는 지금처럼 다른 맵 목표로 센다', () => {
    const c = quest(build([['C', ['customs', 'shoreline']]]), 'C')!;
    expect(c.objectives.map((o) => o.id)).toEqual(['oC1']);
    expect(c.otherMapObjectives).toBe(1);
  });

  test('옮긴 목표라도 tarkov.dev 좌표가 아예 없으면 위치 정보 없음이 아니라 지금처럼 가는 길에·레이드 밖', () => {
    const raw = loadFixtureBundle();
    const oC2 = raw.tasks.data.tasks.C.objectives.find((o) => o.id === 'oC2')!;
    delete oC2.zones;
    const c = buildMapData(raw, { questMaps: new Map([['C', ['shoreline']]]) }).quests.find((q) => q.id === 'C')!;
    const o = c.objectives.find((x) => x.id === 'oC2')!;
    expect(o).toMatchObject({ kind: 'offRaid', candidates: [] });
    expect(o.noWalk).toBeUndefined();
  });

  test('이 맵의 변형 맵(밤 공장 등)에 있는 목표는 옮기지 않고 다른 맵 목표로 센다', () => {
    const raw = loadFixtureBundle();
    raw.maps.data.maps['56f40101d2720b2a4d8b45d6'].normalizedName = 'shoreline'; // 커스텀 맵을 쇼어라인 변형처럼
    const c = buildMapData(raw, { questMaps: new Map([['C', ['shoreline']]]) }).quests.find((q) => q.id === 'C')!;
    expect(c.objectives.map((o) => o.id)).toEqual(['oC1']);
    expect(c.otherMapObjectives).toBe(1);
  });

  test('위키 아무 지역 퀘스트의 다른 맵 목표는 옮기지 않는다', () => {
    const c = quest(build([['C', ['any']]]), 'C')!;
    expect(c.objectives.map((o) => o.id)).toEqual(['oC1']);
    expect(c.objectives.some((o) => o.noWalk)).toBe(false);
  });

  test('위키 맵인데 목표가 모두 다른 위키 맵에 있으면 목록에는 넣고 이 맵 목표는 0개', () => {
    const raw = loadFixtureBundle();
    const a = raw.tasks.data.tasks.A;
    a.map = null;
    a.objectives[0].maps = ['56f40101d2720b2a4d8b45d6']; // 커스텀
    const q = buildMapData(raw, { questMaps: new Map([['A', ['customs', 'shoreline']]]) }).quests.find((x) => x.id === 'A')!;
    expect(q.objectives).toEqual([]);
    expect(q.otherMapObjectives).toBe(1);
  });

  test('위키가 아무 지역이면 맵 목록과 목표는 tarkov.dev 그대로', () => {
    const d = build([['E', ['any']], ['D', ['any']]]);
    expect(d.quests.map((q) => q.id).sort()).toEqual(['A', 'B', 'C', 'E']);
    expect(quest(d, 'E')).toEqual(quest(buildMapData(loadFixtureBundle()), 'E'));
  });
});

// 손 표(src/maps/quest-overrides.ts): 사람이 준 목표 위치가 위키 기준 규칙·tarkov.dev 좌표보다 먼저 적용된다.
describe('목표 위치 손 표(overrides)', () => {
  const questMaps = new Map([['C', ['shoreline']]]);
  const base = { questId: 'C', objectiveId: 'oC2', map: 'shoreline', source: '시험' } as const;
  const build = (overrides: Parameters<typeof buildMapData>[1] extends infer O ? NonNullable<O extends { overrides?: infer V } ? V : never> : never) =>
    buildMapData(loadFixtureBundle(), { questMaps, overrides });
  const oC2 = (d: ReturnType<typeof build>) => d.quests.find((q) => q.id === 'C')!.objectives.find((o) => o.id === 'oC2')!;

  test('손 표가 없으면 지금처럼 위치 정보 없음', () => {
    expect(oC2(build([]))).toMatchObject({ kind: 'route', candidates: [], noWalk: NO_LOCATION_NOTE });
  });

  test('트랜짓 참조: 그 트랜짓 위치·지정한 층이 루트 후보 하나가 된다', () => {
    const d = build([{ ...base, position: { kind: 'transit', id: '43' }, floor: '지하' }]);
    const o = oC2(d);
    expect(o).toMatchObject({ kind: 'route' });
    expect(o.noWalk).toBeUndefined();
    expect(o.approximate).toBeUndefined();
    expect(o.candidates).toHaveLength(1);
    const { sx, sy } = gameToSvg(SHORELINE_ROUTE_MAP.config, -195.13, -82.93);
    expect(d.pois[o.candidates[0]]).toMatchObject({ kind: 'objective', floor: '지하', sx: Math.round(sx * 100) / 100, sy: Math.round(sy * 100) / 100 });
  });

  test('라벨 참조 + 근사: 라벨 위치에 두고 approximate가 붙는다', () => {
    const d = build([{ ...base, position: { kind: 'label', text: '리조트' }, floor: '지상', approximate: true }]);
    const o = oC2(d);
    const { sx, sy } = gameToSvg(SHORELINE_ROUTE_MAP.config, -258.2, -71.2);
    expect(o).toMatchObject({ kind: 'route', approximate: true });
    expect(d.pois[o.candidates[0]]).toMatchObject({ sx: Math.round(sx * 100) / 100, sy: Math.round(sy * 100) / 100, floor: '지상' });
  });

  test('게임 좌표 참조, 다른 맵용 손 표와 없는 트랜짓·라벨', () => {
    const o = oC2(build([{ ...base, position: { kind: 'game', x: -200, y: 0, z: -80 } }]));
    expect(o.candidates).toHaveLength(1);
    expect(oC2(build([{ ...base, map: 'reserve', position: { kind: 'game', x: 0, y: 0, z: 0 } }])).noWalk).toBe(NO_LOCATION_NOTE);
    expect(() => build([{ ...base, position: { kind: 'transit', id: 'nope' } }])).toThrow(/트랜짓/);
    expect(() => build([{ ...base, position: { kind: 'label', text: 'nope' } }])).toThrow(/라벨/);
  });

  test('위키 기준 맵이 없어도 그 퀘스트가 이 맵에 있으면 손 표 목표를 쓴다(tarkov.dev 목표 + 손 표)', () => {
    const d = buildMapData(loadFixtureBundle(), {
      overrides: [{ questId: 'A', objectiveId: 'oA1', map: 'shoreline', position: { kind: 'game', x: 1, y: 0, z: 2 }, source: '시험' }],
    });
    const a = d.quests.find((q) => q.id === 'A')!;
    expect(a.objectives.filter((o) => o.id === 'oA1')[0]?.candidates).toHaveLength(1);
  });
});
