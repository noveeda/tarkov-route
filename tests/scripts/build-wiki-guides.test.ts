// tests/scripts/build-wiki-guides.test.ts
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildGuideData,
  isCacheable,
  isOverviewCaption,
  matchObjectiveImages,
  parseGuideSection,
  parseImageInfo,
  wikiTextToPlain,
  type WikiApi,
} from '../../scripts/build-wiki-guides';
import type { GuideImage, Quest } from '../../src/data/types';

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/wiki/${name}.json`, 'utf8'));
const hcp1 = fixture('parse-health-care-privacy-1');
const imageinfo = fixture('imageinfo');

describe('wikiTextToPlain', () => {
  test('링크·굵게·틀·꺾쇠 태그를 걷어 내고 텍스트만 남긴다', () => {
    expect(wikiTextToPlain("[[MS2000 Marker]] at '''Tunnel''' {{tpl}} <script>x</script>")).toBe('MS2000 Marker at Tunnel x');
  });

  test('[[대상|글]]은 글만, 중첩 틀과 파일 링크는 통째로 지운다', () => {
    expect(wikiTextToPlain('Go to [[Health Resort|the resort]] {{a|{{b}}}}[[File:X.png|thumb|cap]] now')).toBe(
      'Go to the resort now',
    );
  });

  test('다른 언어 위키로 가는 링크([[cs:…]])는 지운다', () => {
    expect(wikiTextToPlain('Done.\n\n[[cs:Oko Orla]]\n[[pt-br:Olho]]\n[[ru:Глаз]]')).toBe('Done.');
  });

  test('HTML 개체는 글자로 바꾸고, 바꾼 결과에 태그 모양이 생겨도 실행할 마크업으로 남기지 않는다', () => {
    const plain = wikiTextToPlain('a &amp; b &quot;c&quot; <img src=x onerror=alert(1)>');
    expect(plain).toBe('a & b "c"');
    expect(plain).not.toMatch(/[<>]/);
  });
});

describe('parseGuideSection', () => {
  const guide = parseGuideSection(hcp1.parse.wikitext);

  test('Health Care Privacy - Part 1: 갤러리 5개, 첫 사진은 위치 지도', () => {
    expect(guide.gallery).toHaveLength(5);
    expect(guide.gallery[0]).toEqual({ file: 'HCPP1.png', caption: 'Ambulance locations marked on map' });
    expect(guide.gallery[4]).toEqual({ file: 'Ambulance4.png', caption: 'Ambulance 4 at the cottages' });
    expect(isOverviewCaption(guide.gallery[0].caption)).toBe(true);
    expect(guide.gallery.slice(1).map((g) => isOverviewCaption(g.caption))).toEqual([false, false, false, false]);
  });

  test('설명 문단은 표·갤러리 없이 텍스트만, 다음 섹션(Trivia)은 넣지 않는다', () => {
    expect(guide.text).toMatch(/^Two of the wanted ambulances are located at the "Tunnel" extraction\./);
    expect(guide.text).toContain('The fourth one is located next at the cottages.');
    expect(guide.text).not.toMatch(/Related Quest Items|wikitable|File:|gallery|Trivia|Prapor/);
  });

  test('맵별 소제목(===[[맵]]===)이 있으면 앞 문단과 쇼어라인 부분만 남긴다', () => {
    const wikitext = [
      '==Guide==',
      'Place items on several maps.',
      '===[[Interchange]]===',
      'In front of the mall.',
      '<gallery>',
      'File:Inter Map.png|Locations marked on map',
      'File:Inter Track.png|The kart track',
      '</gallery>',
      '===[[Shoreline]]===',
      'Behind the health resort.',
      '<gallery>',
      'File:Shore Map.png|Locations marked on the map',
      'File:Shore Playground.png|The playground',
      '</gallery>',
      '===[[Woods]]===',
      'At the sawmill.',
      '<gallery>',
      'File:Woods.png|The sawmill',
      '</gallery>',
      '==Trivia==',
    ].join('\n');
    const g = parseGuideSection(wikitext);
    expect(g.gallery.map((x) => x.file)).toEqual(['Shore Map.png', 'Shore Playground.png']);
    expect(g.text).toBe(['Place items on several maps.', 'Shoreline', 'Behind the health resort.'].join('\n'));
  });

  test('맵별 소제목이 ====[[맵]]==== 수준이어도 쇼어라인 부분만 남긴다', () => {
    const wikitext = ['==Guide==', '====[[Woods]]====', '<gallery>', 'File:W.png|w', '</gallery>', '====[[Shoreline]]====',
      '<gallery>', 'File:S.png|s', '</gallery>'].join('\n');
    expect(parseGuideSection(wikitext).gallery.map((x) => x.file)).toEqual(['S.png']);
  });

  test('맵 이름이 아닌 소제목(층, 위치)은 그대로 둔다', () => {
    const wikitext = [
      '==Guide==',
      '===First floor===',
      '<gallery>',
      'File:A.png|First spawn',
      '</gallery>',
      '===Second floor===',
      '<gallery>',
      'File:B.png|Fourth spawn',
      '</gallery>',
    ].join('\n');
    expect(parseGuideSection(wikitext).gallery.map((x) => x.file)).toEqual(['A.png', 'B.png']);
  });

  test('Guide 섹션이 없으면 빈 결과', () => {
    expect(parseGuideSection('==Objectives==\n* Do it\n')).toEqual({ text: '', gallery: [] });
  });

  test('설명 글은 1,200자를 넘지 않는다', () => {
    const long = `==Guide==\n${'word '.repeat(600)}\n==Trivia==\n`;
    expect(parseGuideSection(long).text.length).toBeLessThanOrEqual(1200);
  });
});

describe('parseImageInfo', () => {
  test('파일 이름 → 480px 썸네일 주소와 크기. 없는 파일은 뺀다', () => {
    const map = parseImageInfo(imageinfo);
    expect(map.get('HCPP1.png')).toEqual({
      thumb: expect.stringMatching(/^https:\/\/static\.wikia\.nocookie\.net\/.*scale-to-width-down\/480/),
      width: 480,
      height: 329,
    });
    expect(map.has('Ambulance2.png')).toBe(true);
    expect(map.has('Nonexistent zz.png')).toBe(false);
  });

  test('위키 CDN이 아닌 썸네일 주소는 버린다', () => {
    const tampered = structuredClone(imageinfo);
    for (const p of tampered.query.pages) if (p.imageinfo) p.imageinfo[0].thumburl = 'https://evil.example/x.png';
    expect(parseImageInfo(tampered).size).toBe(0);
  });
});

// 퀘스트 두 개: 하나는 위키 페이지가 있고, 하나는 없다.
const quest = (id: string, wikiLink: string, objectiveIds: string[]): Quest => ({
  id, name: id, trader: 't', minPlayerLevel: 1, kappa: false, wikiLink, otherMapObjectives: 0,
  objectives: objectiveIds.map((oid) => ({
    id: oid, taskId: id, type: 'mark', kind: 'route', description: '', optional: false, candidates: [0], keys: [],
  })),
});

function fakeApi(): WikiApi & { calls: Array<Record<string, string>> } {
  const calls: Array<Record<string, string>> = [];
  const api = async (params: Record<string, string>) => {
    calls.push(params);
    if (params.action === 'parse') return params.page === 'Health_Care_Privacy_-_Part_1' ? hcp1 : fixture('parse-missing');
    // 썸네일: HCPP1, Ambulance2만 있는 응답에 나머지 세 장을 같은 형식으로 붙인다.
    const res = structuredClone(imageinfo);
    for (const n of [1, 3, 4]) {
      res.query.pages.push({
        ns: 6, title: `File:Ambulance${n}.png`,
        imageinfo: [{ thumburl: `https://static.wikia.nocookie.net/x/Ambulance${n}.png/480`, thumbwidth: 480, thumbheight: 270 }],
      });
    }
    return res;
  };
  return Object.assign(api, { calls });
}

describe('buildGuideData', () => {
  const quests = [
    quest('hcp1', 'https://escapefromtarkov.fandom.com/wiki/Health_Care_Privacy_-_Part_1', ['a1', 'a2', 'a3', 'a4']),
    quest('gone', 'https://escapefromtarkov.fandom.com/wiki/No_Such_Quest', ['g1']),
  ];
  const en = new Map([
    ['a1', 'Locate and mark the first ambulance'], ['a2', 'Locate and mark the second ambulance'],
    ['a3', 'Locate and mark the third ambulance'], ['a4', 'Locate and mark the fourth ambulance'],
    ['g1', 'Locate the thing'],
  ]);

  test('페이지가 없는 퀘스트는 경고하고 건너뛴다. 빌드는 멈추지 않는다', async () => {
    const warnings: string[] = [];
    const api = fakeApi();
    const data = await buildGuideData({ quests, en, api, localDir: 'tests/fixtures/no-such-dir', warn: (m) => warnings.push(m) });
    expect(Object.keys(data.quests)).toEqual(['hcp1']);
    expect(data.objectiveImages.g1).toBeUndefined();
    expect(warnings.some((w) => w.includes('No_Such_Quest'))).toBe(true);
    // 페이지 이름은 wikiLink의 마지막 경로이고, 리다이렉트를 따라간다.
    expect(api.calls[0]).toMatchObject({ action: 'parse', page: 'Health_Care_Privacy_-_Part_1', redirects: '1' });
  });

  test('찾은 퀘스트: 제목·주소·설명·사진 5장(첫 장은 지도)', async () => {
    const data = await buildGuideData({ quests, en, api: fakeApi(), localDir: 'tests/fixtures/no-such-dir', warn: () => {} });
    const g = data.quests.hcp1;
    expect(g.pageTitle).toBe('Health Care Privacy - Part 1');
    expect(g.pageUrl).toBe('https://escapefromtarkov.fandom.com/wiki/Health_Care_Privacy_-_Part_1');
    expect(g.text).toMatch(/^Two of the wanted ambulances/);
    expect(g.images.map((i) => [i.file, i.isOverview, i.source])).toEqual([
      ['HCPP1.png', true, 'wiki'],
      ['Ambulance2.png', false, 'wiki'],
      ['Ambulance1.png', false, 'wiki'],
      ['Ambulance3.png', false, 'wiki'],
      ['Ambulance4.png', false, 'wiki'],
    ]);
    for (const i of g.images) expect(i.thumb.startsWith('https://static.wikia.nocookie.net/')).toBe(true);
  });
});

const img = (caption: string): GuideImage => ({
  source: 'wiki', file: `${caption}.png`, thumb: 'https://static.wikia.nocookie.net/x', width: 480, height: 270, caption,
  isOverview: isOverviewCaption(caption),
});
const obj = (id: string, descriptionEn: string) => ({ id, descriptionEn });

describe('matchObjectiveImages', () => {
  test('지도 1장 + 사진 4장, 미션 4개: 지도를 뺀 사진을 순서대로 짝짓는다', () => {
    const images = ['Ambulance locations marked on map', 'A', 'B', 'C', 'D'].map(img);
    const objs = ['o1', 'o2', 'o3', 'o4'].map((id) => obj(id, 'Mark the ambulance'));
    expect(matchObjectiveImages(objs, images, {})).toEqual({
      o1: { images: [1], exact: true },
      o2: { images: [2], exact: true },
      o3: { images: [3], exact: true },
      o4: { images: [4], exact: true },
    });
  });

  test('사진 2장, 미션 3개: 짝을 모르면 퀘스트 전체 사진(지도 먼저)과 exact: false', () => {
    const images = ['House photo', 'Dwelling locations on map', 'Boat photo'].map(img);
    const objs = ['o1', 'o2', 'o3'].map((id) => obj(id, 'Locate the place'));
    const r = matchObjectiveImages(objs, images, {});
    for (const id of ['o1', 'o2', 'o3']) expect(r[id]).toEqual({ images: [1, 0, 2], exact: false });
  });

  test('서수 일치: "fourth ambulance" ↔ 캡션 "Ambulance 4 at the cottages"', () => {
    // 사진 수(5)와 미션 수(2)가 달라 개수 규칙은 못 쓴다.
    const images = ['Map', 'Ambulance 1 at Tunnel', 'Ambulance 2 at Tunnel', 'Ambulance 3 at the resort', 'Ambulance 4 at the cottages', 'Extra view'].map(img);
    const r = matchObjectiveImages(
      [obj('o4', 'Locate and mark the fourth ambulance with an MS2000 Marker'), obj('ox', 'Survive the raid')],
      images,
      {},
    );
    expect(r.o4).toEqual({ images: [4], exact: true });
    expect(r.ox.exact).toBe(false);
    expect(r.ox.images[0]).toBe(0); // 지도 먼저
  });

  test('서수 일치는 캡션의 서수 낱말도 본다: "first UN truck" ↔ "The first UN truck is located …"', () => {
    const images = ['Map with truck locations marked.', 'The first UN truck is located north', 'The second UN truck is located south'].map(img);
    const r = matchObjectiveImages(
      [
        obj('m1', 'Locate and mark the first UN truck'), obj('l1', 'Locate the first truck'),
        obj('m2', 'Locate and mark the second UN truck'), obj('l2', 'Locate the second truck'),
      ],
      images,
      {},
    );
    expect([r.m1, r.l1, r.m2, r.l2]).toEqual([
      { images: [1], exact: true }, { images: [1], exact: true }, { images: [2], exact: true }, { images: [2], exact: true },
    ]);
  });

  test('수동 표(파일 이름)가 있으면 다른 규칙보다 먼저 쓴다', () => {
    const images = ['Map', 'A', 'B'].map(img);
    const objs = [obj('o1', 'x'), obj('o2', 'y')];
    expect(matchObjectiveImages(objs, images, { o1: ['B.png'] })).toEqual({
      o1: { images: [2], exact: true },
      o2: { images: [2], exact: true }, // 개수 규칙(사진 2장 = 미션 2개)은 그대로
    });
  });

  test('수동 표의 파일이 갤러리에 없으면(위키가 바뀜) 경고하고 자동 규칙으로 넘어간다', () => {
    const images = ['Map', 'A', 'B'].map(img);
    const warnings: string[] = [];
    const r = matchObjectiveImages([obj('o1', 'x'), obj('o2', 'y')], images, { o1: ['B.png', 'Gone.png'] }, (m) => warnings.push(m));
    expect(r.o1).toEqual({ images: [1], exact: true }); // 개수 규칙
    expect(warnings).toEqual([expect.stringContaining('Gone.png')]);
  });
});

describe('직접 찍은 사진', () => {
  test('public/guides/shoreline/<미션 id>-<n>.webp|png|jpg를 번호순으로 맨 앞에 두고 exact: true', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'guides-'));
    for (const f of ['a2-2.png', 'a2-1.webp', 'a2-10.jpg', 'a2-x.png', 'a3-1.png', 'g1-1.png', 'notes.txt']) writeFileSync(join(dir, f), '');
    const quests = [
      quest('hcp1', 'https://escapefromtarkov.fandom.com/wiki/Health_Care_Privacy_-_Part_1', ['a1', 'a2', 'a3']),
      quest('gone', 'https://escapefromtarkov.fandom.com/wiki/No_Such_Quest', ['g1']),
    ];
    // a2는 서수로 위키 사진과 정확히 짝지어지고, a3는 짝을 못 찾아 대체가 된다.
    const en = new Map([['a2', 'Locate and mark the second ambulance']]);
    const data = await buildGuideData({ quests, en, api: fakeApi(), localDir: dir, warn: () => {} });
    const g = data.quests.hcp1;
    const pick = (id: string) => data.objectiveImages[id].images.map((i) => g.images[i]);
    const a2 = pick('a2');
    expect(a2.slice(0, 3).map((i) => [i.source, i.thumb, i.caption])).toEqual([
      ['local', '/guides/shoreline/a2-1.webp', ''],
      ['local', '/guides/shoreline/a2-2.png', ''],
      ['local', '/guides/shoreline/a2-10.jpg', ''],
    ]);
    expect(a2.slice(3).map((i) => [i.source, i.caption])).toEqual([['wiki', 'Ambulance 2 at the "Tunnel" extraction']]);
    expect(data.objectiveImages.a2.exact).toBe(true);
    // 위키 쪽이 대체(퀘스트 전체 사진)면 직접 찍은 사진만 쓴다. 남의 미션 사진을 exact로 보여 주지 않는다.
    expect(pick('a3').map((i) => i.source)).toEqual(['local']);
    expect(data.objectiveImages.a3.exact).toBe(true);
    // 다른 미션의 대체 사진에는 직접 찍은 사진을 섞지 않는다.
    expect(pick('a1').every((i) => i.source === 'wiki')).toBe(true);
    // 위키 페이지가 없어도 직접 찍은 사진은 보여 준다.
    const gone = data.quests.gone;
    expect(gone.pageUrl).toBe('');
    expect(data.objectiveImages.g1).toEqual({ images: [0], exact: true });
    expect(gone.images[0].thumb).toBe('/guides/shoreline/g1-1.png');
  });
});

describe('isCacheable', () => {
  test('정상 응답과 없는 페이지(missingtitle)는 캐시하고, 일시적인 API 오류는 캐시하지 않는다', () => {
    expect(isCacheable({ parse: { title: 'x', wikitext: '' } })).toBe(true);
    expect(isCacheable({ error: { code: 'missingtitle' } })).toBe(true);
    expect(isCacheable({ error: { code: 'ratelimited' } })).toBe(false);
    expect(isCacheable({ error: { code: 'maxlag' } })).toBe(false);
  });
});
