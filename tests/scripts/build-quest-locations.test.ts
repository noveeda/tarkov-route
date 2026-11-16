// tests/scripts/build-quest-locations.test.ts
import { readBundle } from '../../scripts/build-quest-data';
import {
  appImpact, baseMapId, buildQuestLocations, eftlibSlugFor, extractLocation, fetchBatch, hasQuestInfobox, mapNameToId, parseLocation,
  parseObjectiveMaps, relate, renderDoc, renderImpact, wikiMapsOf, type WikiPage,
} from '../../scripts/build-quest-locations';
import { SHORELINE_ROUTE_MAP } from '../../src/maps/shoreline';
import type { EftlibPage } from '../../scripts/eftlibrary';

const box = (location: string) => `{{Infobox quest
|image           =A.png
|given by        =[[Prapor]]
|location        =${location}
|LL requirement  =2
}}

'''{{PAGENAME}}''' is a quest.`;

test('정보 상자에서 location 필드 원문을 뽑는다. 필드가 비었거나 상자가 없으면 null', () => {
  expect(extractLocation(box('[[Customs]]'))).toBe('[[Customs]]');
  expect(extractLocation(box('[[Factory|Factory]], [[Woods]]'))).toBe('[[Factory|Factory]], [[Woods]]');
  expect(extractLocation(box(''))).toBeNull();
  expect(extractLocation('{{Infobox skill\n|location=[[Woods]]\n}}')).toBeNull();
  expect(extractLocation('본문만 있음')).toBeNull();
});

test('틀 이름 대소문자와 필드 이름 공백이 달라도 뽑는다. 다른 틀 안의 |는 나누지 않는다', () => {
  expect(extractLocation('{{infobox_quest\n| Location = [[Woods]]\n|x={{a|b}}\n}}')).toBe('[[Woods]]');
  expect(extractLocation('{{Infobox quest\n|x={{a|location=[[Woods]]}}\n|location=[[Reserve]]\n}}')).toBe('[[Reserve]]');
});

test('링크·표시 이름·여러 맵(쉼표, <br>, and)을 맵 id로 바꾼다', () => {
  expect(parseLocation('[[Customs]]')).toEqual({ maps: ['customs'], unknown: [] });
  expect(parseLocation('[[Factory|Night Factory]]')).toEqual({ maps: ['factory'], unknown: [] });
  expect(parseLocation('[[Woods]], [[Shoreline]]')).toEqual({ maps: ['woods', 'shoreline'], unknown: [] });
  expect(parseLocation('[[Woods]]<br>[[Reserve]]<br />[[Woods]]')).toEqual({ maps: ['woods', 'reserve'], unknown: [] });
  expect(parseLocation('[[Streets of Tarkov]] and [[Ground Zero]]')).toEqual({ maps: ['streets-of-tarkov', 'ground-zero'], unknown: [] });
  expect(parseLocation("''[[The Lab]]'' <!-- 메모 -->")).toEqual({ maps: ['the-lab'], unknown: [] });
});

test('Any 계열은 아무 지역(any)', () => {
  expect(parseLocation('Any')).toEqual({ maps: ['any'], unknown: [] });
  expect(parseLocation('Any location')).toEqual({ maps: ['any'], unknown: [] });
  expect(parseLocation('[[Any Location]]')).toEqual({ maps: ['any'], unknown: [] });
});

test('맵 이름 → id', () => {
  expect(mapNameToId('Streets of Tarkov')).toBe('streets-of-tarkov');
  expect(mapNameToId('the lab')).toBe('the-lab');
  expect(mapNameToId('The_Labyrinth')).toBe('labyrinth');
  expect(mapNameToId('Lighthouse')).toBe('lighthouse');
  expect(mapNameToId('Atlantis')).toBeNull();
});

test('모르는 값은 원문 그대로 남기고 아는 값은 id로 바꾼다', () => {
  expect(parseLocation('[[Atlantis]], [[Customs]]')).toEqual({ maps: ['customs'], unknown: ['Atlantis'] });
  expect(parseLocation('BEAR: [[Atlantis]]')).toEqual({ maps: [], unknown: ['BEAR: Atlantis'] });
});

test('진영별 맵(BEAR/USEC)은 진영을 붙인 맵 id로 인식한다', () => {
  expect(mapNameToId('BEAR: Reserve')).toBe('reserve-bear');
  expect(mapNameToId('usec : Lighthouse')).toBe('lighthouse-usec');
  expect(parseLocation('BEAR: [[Reserve]]<br/>USEC: [[Lighthouse]]')).toEqual({ maps: ['reserve-bear', 'lighthouse-usec'], unknown: [] });
  expect(baseMapId('reserve-bear')).toBe('reserve');
  expect(baseMapId('streets-of-tarkov')).toBe('streets-of-tarkov');
});

test('Arena는 맵이 아닌 값(arena)으로 인식하고 모르는 값에 올리지 않는다', () => {
  expect(parseLocation('[[Arena]]')).toEqual({ maps: ['arena'], unknown: [] });
  expect(parseLocation('[[Arena]], [[Customs]]')).toEqual({ maps: ['arena', 'customs'], unknown: [] });
});

test('정보 상자가 있는지 확인한다', () => {
  expect(hasQuestInfobox(box(''))).toBe(true);
  expect(hasQuestInfobox('{{Infobox skill\n|a=b\n}}')).toBe(false);
});

test('본문 목표에서 맵 찾기: 링크·평문, 별칭, 여러 맵', () => {
  const page = (obj: string) => `{{Infobox quest\n|location=\n}}\n==Dialogue==\nWoods dialogue\n==Objectives==\n${obj}\n==Rewards==\n* Reserve`;
  expect(parseObjectiveMaps(page('* Eliminate 5 [[Scavs]] on [[Woods]], [[Ground Zero]], [[Interchange]], or [[Customs]]'))).toEqual({
    state: 'ok', maps: ['customs', 'ground-zero', 'interchange', 'woods'],
  });
  // 별칭: Streets of Tarkov / The Lab / Labs / Lightkeeper's island(등대)
  expect(parseObjectiveMaps(page('* Survive on Streets of Tarkov\n* Go to The Lab'))).toEqual({ state: 'ok', maps: ['streets-of-tarkov', 'the-lab'] });
  expect(parseObjectiveMaps(page('* Find it in Labs'))).toEqual({ state: 'ok', maps: ['the-lab'] });
  expect(parseObjectiveMaps(page("* Reach Lightkeeper's island"))).toEqual({ state: 'ok', maps: ['lighthouse'] });
  // 다음 절(Rewards)의 맵 이름은 보지 않고, 파이프 링크는 대상 전체가 맵 이름일 때만 맵으로 본다
  expect(parseObjectiveMaps(page('* Hand over the [[Military checkpoint key|Customs military checkpoint key]]'))).toEqual({ state: 'not-found' });
});

test('본문 목표: 부정 문맥(excluding·except·not on)의 맵은 빼는 맵이므로 넣지 않는다', () => {
  const obj = (o: string) => `==Objectives==
${o}
==Rewards==
`;
  expect(parseObjectiveMaps(obj('* Survive and extract (Excluding [[Factory]])'))).toEqual({ state: 'not-found' });
  expect(parseObjectiveMaps(obj('* Eliminate PMCs on any location excluding Factory'))).toEqual({ state: 'not-found' });
  expect(parseObjectiveMaps(obj('* Kill Scavs on [[Woods]], except [[Customs]]'))).toEqual({ state: 'ok', maps: ['woods'] });
  expect(parseObjectiveMaps(obj('* Find it on Shoreline but not on Reserve\n* Then visit Customs'))).toEqual({ state: 'ok', maps: ['customs', 'shoreline'] });
});

test('본문 목표: 장소 이름만 있으면 맵으로 추정하지 않고, 절이 없으면 구분한다', () => {
  expect(parseObjectiveMaps('==Objectives==\n* Locate the [[Sawmill]]\n* Find the [[Factory exit key]]\n')).toEqual({ state: 'not-found' });
  expect(parseObjectiveMaps('==Guide==\nWoods\n')).toEqual({ state: 'no-section' });
  // 하위 절은 Objectives에 포함된다
  expect(parseObjectiveMaps('==Objectives==\n* a\n===Optional===\n* on [[Shoreline]]\n==Guide==\n')).toEqual({ state: 'ok', maps: ['shoreline'] });
});

test('관계: 위키 맵과 tarkov.dev 맵 비교', () => {
  expect(relate(['woods'], ['woods'])).toBe('same');
  expect(relate(['customs', 'woods'], ['woods', 'customs'])).toBe('same');
  expect(relate(['woods'], ['woods', 'customs'])).toBe('wiki-narrower');
  expect(relate(['woods', 'customs'], ['woods'])).toBe('wiki-wider');
  expect(relate(['woods', 'reserve'], ['woods', 'customs'])).toBe('overlap');
  expect(relate(['reserve'], ['customs'])).toBe('disjoint');
  // 어느 쪽이든 아무 지역이면 아무 지역, 위키 맵이 없으면 위키 없음(dev로 대신)
  expect(relate(['any'], ['woods'])).toBe('any');
  expect(relate(['woods'], ['any'])).toBe('any');
  expect(relate([], ['woods'])).toBe('no-wiki');
});

test('위키 기준 맵: 상자 ∪ 본문, 아레나·모르는 값은 뺀다', () => {
  expect(wikiMapsOf(['woods'], ['customs', 'woods'], 'Any')).toEqual(['customs', 'woods']);
  expect(wikiMapsOf([], ['customs'], 'Any')).toEqual(['customs']);
  expect(wikiMapsOf(['arena', 'customs', 'Atlantis'], [], 'Any')).toEqual(['customs']);
  expect(wikiMapsOf(['any'], [], 'Any')).toEqual(['any']);
  expect(wikiMapsOf([], [], 'Any')).toEqual([]);
});

test('위키 기준 맵: 진영별 맵은 퀘스트 진영을 보고 판정하고, 다른 진영 몫의 맵은 본문에 나와도 뺀다', () => {
  const box = ['lighthouse-usec', 'reserve-bear'];
  expect(wikiMapsOf(box, ['lighthouse', 'reserve'], 'BEAR')).toEqual(['reserve']);
  expect(wikiMapsOf(box, ['lighthouse', 'reserve'], 'USEC')).toEqual(['lighthouse']);
  expect(wikiMapsOf(box, [], 'Any')).toEqual(['lighthouse', 'reserve']);
});

test('EFT Library slug 찾기: 같은 이름, 진영 꼬리표를 뗀 이름, 없으면 null', () => {
  const listed = new Set(['debut', 'debtor', 'gunsmith-part-1']);
  expect(eftlibSlugFor('debut', listed)).toBe('debut');
  expect(eftlibSlugFor('debtor-bear', listed)).toBe('debtor');
  expect(eftlibSlugFor('perfect-mediator', listed)).toBeNull();
});

test('퀘스트 기록: 세 출처를 기록하고 위키 기준 맵(questMaps)과 관계를 정한다', () => {
  const raw = readBundle('tests/fixtures/tarkovdev');
  const tasks = Object.values(raw.tasks.data.tasks);
  const title = (i: number) => decodeURIComponent(tasks[i].wikiLink.split('/').pop()!).replace(/_/g, ' ');
  const pages = new Map<string, WikiPage>([
    [title(0), { state: 'ok', wikitext: box('[[Shoreline]]') }],
    [title(1), { state: 'ok', wikitext: `${box('')}\n==Objectives==\n* Kill on [[Customs]]\n==Guide==\n` }],
    [title(2), { state: 'failed' }],
  ]);
  const eftlib = new Map<string, EftlibPage>([
    [tasks[0].id, { state: 'ok', slugs: ['shoreline'] }],
    [tasks[1].id, { state: 'unavailable', reason: '봇 검사·도전 페이지가 나옴' }],
  ]);
  const rows = buildQuestLocations(raw, pages, eftlib);
  expect(rows).toHaveLength(tasks.length);
  expect(rows[0]).toMatchObject({
    id: tasks[0].id, wikiTitle: title(0), wikiBoxMaps: ['shoreline'], wikiRaw: '[[Shoreline]]', wikiBoxState: 'ok',
    eftlibMaps: ['shoreline'], eftlibState: 'ok', arena: false,
  });
  // 상자가 비면 본문이 위키 쪽 표가 된다. 상자 값과 본문 값은 따로 기록한다.
  expect(rows[1]).toMatchObject({
    wikiBoxMaps: [], wikiRaw: '', wikiBoxState: 'missing', missingReason: 'empty-field', wikiTextMaps: ['customs'], wikiTextState: 'ok',
    eftlibMaps: [], eftlibState: 'unavailable', eftlibReason: '봇 검사·도전 페이지가 나옴',
  });
  expect(rows[2]).toMatchObject({ wikiBoxState: 'failed', wikiTextState: 'failed', eftlibState: 'unavailable', eftlibReason: '가져오지 않음' });
  expect(rows[2].missingReason).toBeUndefined();
  // 위키 기준 맵: 상자가 있으면 상자(∪ 본문), 상자가 비면 본문. EFT Library는 기준에 쓰지 않는다
  expect(rows[0]).toMatchObject({ faction: 'Any', wikiMaps: ['shoreline'], questMaps: ['shoreline'], questMapsSource: 'wiki' });
  expect(rows[0].relation).toBe(relate(['shoreline'], rows[0].devMaps));
  expect(rows[1]).toMatchObject({ wikiMaps: ['customs'], questMaps: ['customs'], questMapsSource: 'wiki' });
  // 위키에 맵이 없으면 tarkov.dev 맵으로 대신한다
  expect(rows[2]).toMatchObject({ wikiMaps: [], relation: 'no-wiki', questMaps: rows[2].devMaps, questMapsSource: 'dev' });
  // 위키 페이지 상태가 아예 없는 퀘스트는 페이지 없음
  if (rows.length > 3) expect(rows[3]).toMatchObject({ wikiBoxState: 'missing', missingReason: 'no-page', wikiTextState: 'no-page' });
});

test('묶음 받기: 정규화·넘겨주기 제목을 요청 제목에 되돌려 놓고, 없는 쪽은 missing, 요청 실패는 묶음 전체 failed', async () => {
  const api = async () => ({
    query: {
      normalized: [{ from: 'quest a', to: 'Quest a' }],
      redirects: [{ from: 'Quest b', to: 'Quest B2' }],
      pages: [
        { title: 'Quest a', revisions: [{ slots: { main: { content: 'AAA' } } }] },
        { title: 'Quest B2', revisions: [{ slots: { main: { content: 'BBB' } } }] },
        { title: 'Quest c', missing: true },
      ],
    },
  });
  const r = await fetchBatch(api, ['quest a', 'Quest b', 'Quest c'], () => {});
  expect(r.get('quest a')).toEqual({ state: 'ok', wikitext: 'AAA' });
  expect(r.get('Quest b')).toEqual({ state: 'ok', wikitext: 'BBB' });
  expect(r.get('Quest c')).toEqual({ state: 'missing' });
  const warns: string[] = [];
  const failed = await fetchBatch(async () => { throw new Error('HTTP 429'); }, ['x', 'y'], (m) => warns.push(m));
  expect([...failed.values()]).toEqual([{ state: 'failed' }, { state: 'failed' }]);
  expect(warns).toHaveLength(1);
});

test('퀘스트 기록: 원본 진영(factionName)으로 진영별 위키 맵을 판정한다', () => {
  const raw = readBundle('tests/fixtures/tarkovdev');
  const t = Object.values(raw.tasks.data.tasks)[0];
  t.factionName = 'USEC';
  const title = decodeURIComponent(t.wikiLink.split('/').pop()!).replace(/_/g, ' ');
  const pages = new Map<string, WikiPage>([[title, { state: 'ok', wikitext: `${box('BEAR: [[Reserve]]<br/>USEC: [[Lighthouse]]')}
==Objectives==
* Go to Reserve or Lighthouse
` }]]);
  expect(buildQuestLocations(raw, pages)[0]).toMatchObject({ faction: 'USEC', wikiMaps: ['lighthouse'], questMaps: ['lighthouse'] });
});

test('앱 반영 영향: tarkov.dev 기준과 위키 기준의 맵별 퀘스트 차이를 센다', () => {
  const raw = readBundle('tests/fixtures/tarkovdev');
  // A: 위키는 커스텀만(쇼어라인에서 빠짐). D: dev 아무 지역 → 위키 쇼어라인(새로 들어옴). C: 위키 쇼어라인만 → 커스텀 목표 oC2가 위치 정보 없음
  const impact = appImpact(raw, new Map([['A', ['customs']], ['D', ['shoreline']], ['C', ['shoreline']]]), [SHORELINE_ROUTE_MAP]);
  expect(impact.maps).toHaveLength(1);
  const m = impact.maps[0];
  expect(m).toMatchObject({ mapId: 'shoreline', before: 4, after: 4, noLocationQuests: 1, noLocationObjectives: 1, emptyQuests: [] });
  expect(m.added.map((q) => q.id)).toEqual(['D']);
  expect(m.removed.map((q) => q.id)).toEqual(['A']);
  expect(m.droppedRouteObjectives).toBe(1); // A의 oA1
  expect(impact.regions.find((r) => r.label === '아무지역')).toEqual({ label: '아무지역', before: 1, after: 0 });
  const lines = renderImpact(impact, []);
  expect(lines[0]).toBe('## 앱 반영 영향');
  expect(lines).toContain('| 쇼라 | 4 → 4 | 1 | 1 | 1 (1) | 1 | 0 |');
  expect(renderDoc([], 'T', null, lines)).toContain('## 앱 반영 영향');
});

test('앱 반영 영향: 손 표로 위치를 정한 목표를 "손 표로 위치 지정"으로 적는다', () => {
  const raw = readBundle('tests/fixtures/tarkovdev');
  const questMaps = new Map([['C', ['shoreline']]]);
  const impact = appImpact(raw, questMaps, [SHORELINE_ROUTE_MAP]);
  expect(impact.maps[0].overridden).toEqual([]); // 실제 손 표의 퀘스트는 시험 자료에 없다
  const m = { ...impact.maps[0], overridden: [{ questName: '퀘스트 C', description: '목표', source: '사용자 2026-11-16', approximate: true }] };
  const lines = renderImpact({ ...impact, maps: [m] }, []);
  expect(lines).toContain('- 손 표로 위치 지정: 퀘스트 C · 목표 — 사용자 2026-11-16, 근사 위치');
});
