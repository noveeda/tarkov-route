// tests/scripts/build-wiki-guides.test.ts
import { readFileSync } from 'node:fs';
import {
  buildGuideData,
  isOverviewCaption,
  parseGuideSection,
  parseImageInfo,
  wikiTextToPlain,
  type WikiApi,
} from '../../scripts/build-wiki-guides';
import type { Quest } from '../../src/data/types';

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
