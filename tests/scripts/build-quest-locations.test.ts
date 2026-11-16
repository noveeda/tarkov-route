// tests/scripts/build-quest-locations.test.ts
import { readBundle } from '../../scripts/build-quest-data';
import {
  baseMapId, buildQuestLocations, compareMaps, diffKind, extractLocation, hasQuestInfobox, fetchBatch, mapNameToId, parseLocation, type WikiPage,
} from '../../scripts/build-quest-locations';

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

test('불일치 이유: 위키에만 / dev에만 / 양쪽 다름 / 아레나', () => {
  expect(diffKind({ wikiMaps: ['woods', 'reserve'], devMaps: ['woods'] })).toBe('wiki-only');
  expect(diffKind({ wikiMaps: ['woods'], devMaps: ['woods', 'reserve'] })).toBe('dev-only');
  expect(diffKind({ wikiMaps: ['customs'], devMaps: ['any'] })).toBe('both');
  expect(diffKind({ wikiMaps: ['reserve-bear', 'lighthouse-usec'], devMaps: ['lighthouse'] })).toBe('wiki-only');
  expect(diffKind({ wikiMaps: ['arena'], devMaps: ['any'] })).toBe('arena');
});

test('대조 판정: 같음(순서 무관) / 다름 / 위키 없음 / 받기 실패. 모르는 값이 있으면 다름', () => {
  expect(compareMaps(['woods', 'reserve'], ['reserve', 'woods'], 'ok')).toBe('same');
  expect(compareMaps(['woods'], ['woods', 'reserve'], 'ok')).toBe('differs');
  expect(compareMaps(['any'], ['customs'], 'ok')).toBe('differs');
  expect(compareMaps(['customs'], ['customs'], 'ok', true)).toBe('differs');
  // 진영별 맵은 맵 id로 접어 비교하고, 아레나는 비교에서 뺀다
  expect(compareMaps(['reserve-bear'], ['reserve'], 'ok')).toBe('same');
  expect(compareMaps(['reserve-bear', 'lighthouse-usec'], ['lighthouse'], 'ok')).toBe('differs');
  expect(compareMaps(['arena', 'customs'], ['customs'], 'ok')).toBe('same');
  expect(compareMaps([], ['customs'], 'missing')).toBe('wiki-missing');
  expect(compareMaps([], ['customs'], 'failed')).toBe('fetch-failed');
});

test('퀘스트 기록: 위키 페이지 상태와 tarkov.dev 맵에 따라 판정한다', () => {
  const raw = readBundle('tests/fixtures/tarkovdev');
  const tasks = Object.values(raw.tasks.data.tasks);
  const title = (i: number) => decodeURIComponent(tasks[i].wikiLink.split('/').pop()!).replace(/_/g, ' ');
  const pages = new Map<string, WikiPage>([
    [title(0), { state: 'ok', wikitext: box('[[Shoreline]]') }],
    [title(1), { state: 'ok', wikitext: box('') }],
    [title(2), { state: 'failed' }],
  ]);
  const rows = buildQuestLocations(raw, pages);
  expect(rows).toHaveLength(tasks.length);
  expect(rows[0]).toMatchObject({ id: tasks[0].id, wikiTitle: title(0), wikiMaps: ['shoreline'], wikiRaw: '[[Shoreline]]' });
  expect(rows[0].match).toBe(rows[0].devMaps.join() === 'shoreline' ? 'same' : 'differs');
  expect(rows[1]).toMatchObject({ wikiMaps: [], wikiRaw: '', match: 'wiki-missing', missingReason: 'empty-field' });
  expect(rows[2].match).toBe('fetch-failed');
  expect(rows[2].missingReason).toBeUndefined();
  // 페이지 상태가 아예 없는 퀘스트는 위키 없음
  if (rows.length > 3) expect(rows[3]).toMatchObject({ match: 'wiki-missing', missingReason: 'no-page' });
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
