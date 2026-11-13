// tests/app/guideCard.test.ts
import type { GuideData, GuideImage, MapData, Objective, Poi } from '../../src/data/types';
import type { QuestRoute } from '../../src/engine/questRoute';
import { cardContent, cardPlacement, fullImageUrl, imageCredit, wrapIndex } from '../../src/app/guideCard';
import { buildIndex } from '../../src/app/view';

const obj = (id: string, taskId: string, candidates: number[], kind: Objective['kind'] = 'route'): Objective => ({
  id, taskId, type: 'mark', kind, description: `${id} 미션`, optional: false, candidates, keys: [],
});
const poi = (id: number, floor: Poi['floor']): Poi => ({ id, kind: 'objective', sx: id, sy: id, floor, label: `p${id}` });

const data: MapData = {
  mapId: 'shoreline', builtAt: '', source: '', transits: [],
  pois: [poi(0, '지상'), poi(1, '2층'), poi(2, '지하'), poi(3, '지상')],
  quests: [
    {
      id: 'q1', name: '의료 개인 정보 보호 - 파트 1', trader: 't', minPlayerLevel: 1, kappa: false, wikiLink: '', otherMapObjectives: 0,
      objectives: [obj('a1', 'q1', [1]), obj('a2', 'q1', [2, 3]), obj('a3', 'q1', [], 'onTheWay')],
    },
    {
      id: 'q2', name: '가이드 없는 퀘스트', trader: 't', minPlayerLevel: 1, kappa: false, wikiLink: '', otherMapObjectives: 0,
      objectives: [obj('b1', 'q2', [3])],
    },
  ],
};
const index = buildIndex(data);

const wiki = (caption: string, isOverview = false): GuideImage => ({
  source: 'wiki', file: `${caption}.png`, thumb: `https://static.wikia.nocookie.net/${caption}`, width: 480, height: 270, caption, isOverview,
});
const guides: GuideData = {
  builtAt: '',
  quests: {
    q1: {
      taskId: 'q1', pageTitle: 'Health Care Privacy - Part 1', pageUrl: 'https://escapefromtarkov.fandom.com/wiki/HCP1',
      text: 'Two ambulances are at the tunnel.', images: [wiki('map', true), wiki('Ambulance 1'), wiki('Ambulance 2')],
    },
  },
  objectiveImages: { a1: { images: [1], exact: true }, a2: { images: [0, 1, 2], exact: false } },
};

const route = (stops: QuestRoute['stops']): QuestRoute => ({
  spawnPoiId: 0, stops, exitPoiId: null, exitRestricted: false, exitRestrictionMissing: false, legs: [], totalMeters: 0,
  onTheWay: [], offRaid: [], unreachable: [],
});

describe('cardContent', () => {
  test('정확 매칭: 그 미션의 사진만, 퀘스트 이름·미션 설명·층·위키 주소', () => {
    expect(cardContent('a1', guides, index, null)).toEqual({
      title: '의료 개인 정보 보호 - 파트 1',
      missionKo: 'a1 미션',
      floor: '2층',
      stopNo: null,
      images: [guides.quests.q1.images[1]],
      exact: true,
      text: 'Two ambulances are at the tunnel.',
      pageUrl: 'https://escapefromtarkov.fandom.com/wiki/HCP1',
      carry: null,
    });
  });

  test('대체: 퀘스트 전체 사진(지도 먼저)과 exact: false', () => {
    const c = cardContent('a2', guides, index, null);
    expect(c.images.map((i) => i.caption)).toEqual(['map', 'Ambulance 1', 'Ambulance 2']);
    expect(c.exact).toBe(false);
  });

  test('루트 정류장이면 번호(1부터)와 그 정류장 지점의 층(근사 위치 표시 포함)', () => {
    const r = route([
      { objectiveId: 'a1', taskId: 'q1', poiId: 1, approx: false },
      { objectiveId: 'a2', taskId: 'q1', poiId: 2, approx: true },
    ]);
    expect(cardContent('a2', guides, index, r)).toMatchObject({ stopNo: 2, floor: '지하 · 근사 위치' });
  });

  test('루트가 고르지 않은 다른 후보 지점이면 그 지점의 층, 번호 없음', () => {
    const r = route([{ objectiveId: 'a2', taskId: 'q1', poiId: 2, approx: false }]);
    expect(cardContent('a2', guides, index, r, 3)).toMatchObject({ stopNo: null, floor: '지상' });
  });

  test('가이드 없음: 사진·글 없이 pageUrl null', () => {
    for (const g of [guides, null]) {
      expect(cardContent('b1', g, index, null)).toEqual({
        title: '가이드 없는 퀘스트', missionKo: 'b1 미션', floor: '지상', stopNo: null, images: [], exact: true, text: '', pageUrl: null, carry: null,
      });
    }
  });

  test('걸어서 못 가는 곳의 미션이면 카드에 그 사유(noWalk)를 싣는다', () => {
    const walled = buildIndex({
      ...data,
      quests: data.quests.map((q) => ({
        ...q,
        objectives: q.objectives.map((o) => (o.id === 'b1' ? { ...o, noWalk: 'Train Depot: 걸어서 못 감(BTR로만 접근)' } : o)),
      })),
    });
    expect(cardContent('b1', null, walled, null).noWalk).toBe('Train Depot: 걸어서 못 감(BTR로만 접근)');
    expect(cardContent('a1', null, walled, null).noWalk).toBeUndefined();
  });

  test('위키 페이지 없이 직접 찍은 사진만 있으면 사진은 보이고 pageUrl은 null', () => {
    const local: GuideImage = { source: 'local', file: 'b1-1.png', thumb: '/guides/shoreline/b1-1.png', width: 0, height: 0, caption: '', isOverview: false };
    const g: GuideData = {
      builtAt: '',
      quests: { q2: { taskId: 'q2', pageTitle: '', pageUrl: '', text: '', images: [local] } },
      objectiveImages: { b1: { images: [0], exact: true } },
    };
    expect(cardContent('b1', g, index, null)).toMatchObject({ images: [local], exact: true, pageUrl: null });
  });
});

describe('imageCredit', () => {
  test('직접 찍은 사진은 촬영·게임 저작권, 위키 사진은 위키 출처', () => {
    expect(imageCredit({ ...wiki('x'), source: 'local' })).toBe('직접 촬영 · Escape from Tarkov © Battlestate Games');
    expect(imageCredit(wiki('x'))).toBe('출처: EFT Wiki (CC BY-NC-SA)');
  });
});

describe('cardPlacement', () => {
  const box = { w: 1000, h: 800 };
  const card = { w: 360, h: 400 };
  const inside = (p: { left: number; top: number }) =>
    p.left >= 0 && p.top >= 0 && p.left + card.w <= box.w && p.top + card.h <= box.h;

  test('마커 반대쪽: 오른쪽 절반이면 왼쪽, 위쪽 절반이면 아래쪽', () => {
    const p = cardPlacement({ x: 700, y: 200 }, box, card);
    expect(p.left + card.w).toBeLessThanOrEqual(700);
    expect(p.top).toBeGreaterThanOrEqual(200);
    const q = cardPlacement({ x: 300, y: 600 }, box, card);
    expect(q.left).toBeGreaterThanOrEqual(300);
    expect(q.top + card.h).toBeLessThanOrEqual(600);
  });

  test('네 귀퉁이 마커에서도 카드는 지도 칸 안에 있다', () => {
    for (const m of [{ x: 0, y: 0 }, { x: box.w, y: 0 }, { x: 0, y: box.h }, { x: box.w, y: box.h }]) {
      expect(inside(cardPlacement(m, box, card))).toBe(true);
    }
  });

  test('카드가 지도 칸보다 크면 왼쪽 위에 맞춘다', () => {
    expect(cardPlacement({ x: 500, y: 300 }, { w: 300, h: 200 }, card)).toEqual({ left: 0, top: 0 });
  });
});

describe('사진 크게 보기', () => {
  test('이전·다음은 끝에서 반대쪽 끝으로 돈다', () => {
    expect(wrapIndex(1, 3)).toBe(1);
    expect(wrapIndex(3, 3)).toBe(0); // 마지막에서 다음
    expect(wrapIndex(-1, 3)).toBe(2); // 처음에서 이전
    expect(wrapIndex(-4, 3)).toBe(2);
    expect(wrapIndex(0, 1)).toBe(0);
  });

  test('위키 사진은 축소 경로를 뺀 원본 주소, 직접 찍은 사진은 그대로', () => {
    const thumb = 'https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/6/6d/A_B.png/revision/latest/scale-to-width-down/480?cb=20181227013136';
    expect(fullImageUrl({ ...wiki('a'), thumb })).toBe(
      'https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/6/6d/A_B.png/revision/latest?cb=20181227013136',
    );
    // 원본이 480px보다 작아 축소 경로가 없는 주소
    const small = 'https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/1/1a/S.png/revision/latest?cb=1';
    expect(fullImageUrl({ ...wiki('s'), thumb: small })).toBe(small);
    const local: GuideImage = { ...wiki('l'), source: 'local', thumb: '/guides/shoreline/scale-to-width-down/480.png' };
    expect(fullImageUrl(local)).toBe('/guides/shoreline/scale-to-width-down/480.png');
  });
});

test('영역 미션 카드는 층 대신 "영역 안에서 수행"', () => {
  const areaData: MapData = {
    ...data,
    quests: [{ ...data.quests[1], objectives: [{ ...obj('b1', 'q2', [3]), area: { outline: [{ sx: 0, sy: 0 }, { sx: 50, sy: 0 }, { sx: 50, sy: 9 }] } }] }],
  };
  expect(cardContent('b1', null, buildIndex(areaData), null).floor).toBe('영역 안에서 수행');
});

// 사용자 판정(2026-11-14): 섬 미션 카드에 "Digital secure DSP radio transmitter 소지 필요".
test('cardContent: 소지품이 있는 미션이면 카드에 소지 필요 줄', () => {
  const carryData: MapData = {
    ...data,
    quests: [{ ...data.quests[1], objectives: [{ ...obj('c1', 'q2', [3]), carryItems: [{ id: 'd', name: 'Digital secure DSP radio transmitter', count: 1 }] }] }],
  };
  expect(cardContent('c1', null, buildIndex(carryData), null).carry).toBe('Digital secure DSP radio transmitter 소지 필요');
  expect(cardContent('a1', guides, index, null).carry).toBeNull();
});
