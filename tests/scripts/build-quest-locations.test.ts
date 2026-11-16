// tests/scripts/build-quest-locations.test.ts
import { readBundle } from '../../scripts/build-quest-data';
import {
  baseMapId, buildQuestLocations, eftlibSlugFor, extractLocation, fetchBatch, gradeSources, hasQuestInfobox, mapNameToId, parseLocation,
  parseObjectiveMaps, type WikiPage,
} from '../../scripts/build-quest-locations';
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

test('본문 목표: 장소 이름만 있으면 맵으로 추정하지 않고, 절이 없으면 구분한다', () => {
  expect(parseObjectiveMaps('==Objectives==\n* Locate the [[Sawmill]]\n* Find the [[Factory exit key]]\n')).toEqual({ state: 'not-found' });
  expect(parseObjectiveMaps('==Guide==\nWoods\n')).toEqual({ state: 'no-section' });
  // 하위 절은 Objectives에 포함된다
  expect(parseObjectiveMaps('==Objectives==\n* a\n===Optional===\n* on [[Shoreline]]\n==Guide==\n')).toEqual({ state: 'ok', maps: ['shoreline'] });
});

const S = (dev: string[] | null, wiki: string[] | null, eftlib: string[] | null) => ({ dev, wiki, eftlib });

test('세 출처 등급: 모두 같음 / 다수 일치 / 모두 다름 / 출처 하나', () => {
  expect(gradeSources(S(['woods'], ['woods'], ['woods']))).toMatchObject({ grade: 'all-same', recommended: ['woods'] });
  expect(gradeSources(S(['woods', 'customs'], ['customs', 'woods'], ['woods', 'customs']))).toMatchObject({ grade: 'all-same' });
  // 2:1은 다수가 추천 맵
  expect(gradeSources(S(['woods'], ['customs'], ['woods']))).toMatchObject({ grade: 'majority', recommended: ['woods'], agree: ['dev', 'eftlib'] });
  expect(gradeSources(S(['woods'], ['customs'], ['customs']))).toMatchObject({ grade: 'majority', recommended: ['customs'] });
  // 가져온 출처가 둘이고 같으면 모두 같음
  expect(gradeSources(S(['woods'], ['woods'], null))).toMatchObject({ grade: 'all-same', recommended: ['woods'] });
  // 서로 다르면 우선순위 없이 추천 맵 없음
  expect(gradeSources(S(['woods'], ['customs'], ['reserve']))).toEqual({ grade: 'all-differ', recommended: [], agree: [] });
  expect(gradeSources(S(['woods'], ['customs'], null))).toMatchObject({ grade: 'all-differ', recommended: [] });
  // 출처 하나뿐이면 그대로
  expect(gradeSources(S(['woods'], null, null))).toEqual({ grade: 'single', recommended: ['woods'], agree: ['dev'] });
  expect(gradeSources(S(['any'], null, null))).toMatchObject({ grade: 'single', recommended: ['any'] });
});

test('세 출처 등급: 진영 맵은 진영을 떼고 비교하되 추천 맵에는 진영을 붙이고, 아레나는 뺀다', () => {
  expect(gradeSources(S(['reserve'], ['reserve-bear'], ['reserve']))).toMatchObject({ grade: 'all-same', recommended: ['reserve-bear'] });
  expect(gradeSources(S(['lighthouse'], ['lighthouse-usec'], null))).toMatchObject({ grade: 'all-same', recommended: ['lighthouse-usec'] });
  expect(gradeSources(S(['reserve'], ['lighthouse-usec'], ['reserve']))).toMatchObject({ grade: 'majority', recommended: ['reserve'] });
  expect(gradeSources(S(['customs'], ['arena', 'customs'], null))).toMatchObject({ grade: 'all-same', recommended: ['customs'] });
  // 모르는 값은 맵과 다른 값으로 본다
  expect(gradeSources(S(['customs'], ['Mystery'], null))).toMatchObject({ grade: 'all-differ' });
});

test('EFT Library slug 찾기: 같은 이름, 진영 꼬리표를 뗀 이름, 없으면 null', () => {
  const listed = new Set(['debut', 'debtor', 'gunsmith-part-1']);
  expect(eftlibSlugFor('debut', listed)).toBe('debut');
  expect(eftlibSlugFor('debtor-bear', listed)).toBe('debtor');
  expect(eftlibSlugFor('perfect-mediator', listed)).toBeNull();
});

test('퀘스트 기록: 세 출처를 합쳐 등급과 추천 맵을 정한다', () => {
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
  // 출처 둘(dev, 위키 본문)이 있고 같으면 모두 같음, 다르면 모두 다름(추천 없음)
  expect(rows[1].grade).toBe(rows[1].devMaps.join() === 'customs' ? 'all-same' : 'all-differ');
  expect(rows[1].recommendedMaps).toEqual(rows[1].grade === 'all-same' ? ['customs'] : []);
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
