// tests/app/view.test.ts
import type { Compare, MapData, Objective, Poi, Quest } from '../../src/data/types';
import type { QuestRoute } from '../../src/engine/questRoute';
import { reducer, type AppState } from '../../src/app/state';
import {
  areasToShow,
  buildIndex,
  candidateObjectives,
  carryText,
  conditionalOnlyExits,
  currentLegIndex,
  exitMarkerStyle,
  exitNoteText,
  exitPoisToShow,
  floorText,
  kitQuestLine,
  keepCard,
  kitSections,
  legStates,
  markerZ,
  mergeLandmarks,
  needsReplan,
  nextLegMeters,
  objectiveGroups,
  objectiveProgress,
  otherCandidates,
  planRequest,
  polylineMeters,
  questCompletion,
  questMetaText,
  spawnFloorNote,
  stopMarkers,
  stopNumber,
  stopPlaceText,
  transitLabel,
  transitTipLines,
  visibleMissionIds,
} from '../../src/app/view';

function obj(id: string, taskId: string, kind: Objective['kind'], over: Partial<Objective> = {}): Objective {
  return { id, taskId, type: 'visit', kind, description: id, optional: false, candidates: [], keys: [], ...over };
}

function quest(id: string, name: string, objectives: Objective[] = [], otherMapObjectives = 0): Quest {
  return { id, name, trader: 'Prapor', minPlayerLevel: 1, kappa: false, wikiLink: '', objectives, otherMapObjectives };
}

// 구간 길이: 스폰→1 = 3, 1→2 = 4, 2→탈출 = 5.
function route(over: Partial<QuestRoute> = {}): QuestRoute {
  return {
    spawnPoiId: 0,
    stops: [
      { objectiveId: 'a', taskId: 't1', poiId: 10, approx: false },
      { objectiveId: 'b', taskId: 't1', poiId: 11, approx: true },
    ],
    exitPoiId: 99,
    exitRestricted: false,
    exitRestrictionMissing: false,
    legs: [
      [{ sx: 0, sy: 0, floor: '1' }, { sx: 3, sy: 0, floor: '1' }],
      [{ sx: 3, sy: 0, floor: '1' }, { sx: 3, sy: 4, floor: '1' }],
      [{ sx: 3, sy: 4, floor: '1' }, { sx: 6, sy: 8, floor: '1' }],
    ],
    totalMeters: 12,
    onTheWay: [],
    offRaid: [],
    unreachable: [],
    ...over,
  };
}

function state(over: Partial<AppState> = {}): AppState {
  return {
    selectedTaskIds: [],
    spawnPoiId: null,
    doneObjectiveIds: [],
    skippedObjectiveIds: [],
    completedTaskIds: [],
    acceptedTaskIds: [],
    failedTaskIds: [],
    profile: {},
    route: null,
    pendingRequestId: null,
    search: '',
    plannedTaskIds: null,
    plannedDoneIds: null,
    ...over,
  };
}

describe('questMetaText', () => {
  const objs = [obj('o1', '1', 'route'), obj('o2', '1', 'offRaid'), obj('o3', '1', 'onTheWay')];

  it('shows trader, loyalty level, player level and mission count', () => {
    const q = { ...quest('1', 'A', objs), minPlayerLevel: 5, loyaltyLevel: 2 };
    expect(questMetaText(q)).toBe('Prapor LL2 · Lv5 · 미션 3개');
  });

  it('omits LL when the quest has no loyalty requirement', () => {
    expect(questMetaText(quest('1', 'A', objs))).toBe('Prapor · Lv1 · 미션 3개');
  });

  it('appends the reputation requirement with its comparison', () => {
    const q = (compare: Compare, value: number) => ({ ...quest('1', 'A', objs), reputation: { compare, value } });
    expect(questMetaText({ ...q('>=', 0.2), loyaltyLevel: 3 })).toBe('Prapor LL3 · Lv1 · 미션 3개 · 평판 ≥ 0.2');
    expect(questMetaText(q('<=', -1))).toBe('Prapor · Lv1 · 미션 3개 · 평판 ≤ -1');
    expect(questMetaText(q('<', -1))).toBe('Prapor · Lv1 · 미션 3개 · 평판 < -1');
    expect(questMetaText(q('>', 0))).toBe('Prapor · Lv1 · 미션 3개 · 평판 > 0');
  });
});

describe('labels', () => {
  it('pads stop numbers and marks approximate locations', () => {
    expect(stopNumber(0)).toBe('01');
    expect(stopNumber(11)).toBe('12');
    expect(floorText('3층', false)).toBe('3층');
    expect(floorText('지상', true)).toBe('지상 · 근사 위치');
  });
});

describe('replanning after restore', () => {
  const planned = { spawnPoiId: 3, plannedTaskIds: ['t1'], plannedDoneIds: ['a'] };

  it('needs a new request only when a planned spawn has neither a route nor a pending request', () => {
    expect(needsReplan(state(planned))).toBe(true);
    expect(needsReplan(state({ ...planned, pendingRequestId: 1 }))).toBe(false);
    expect(needsReplan(state({ ...planned, route: route() }))).toBe(false);
    expect(needsReplan(state())).toBe(false);
  });

  it('cannot re-plan a spawn without the snapshot it was planned from', () => {
    expect(needsReplan(state({ spawnPoiId: 3 }))).toBe(false);
    expect(needsReplan(state({ spawnPoiId: 3, plannedTaskIds: ['t1'] }))).toBe(false);
  });

  it('does not re-plan after recording a selected quest complete mid-raid', () => {
    const inRaid = state({ ...planned, selectedTaskIds: ['t1', 't2'], route: route() });
    const s = reducer(inRaid, { type: 'markTaskCompleted', taskId: 't1', objectiveIds: ['a', 'b'] });
    expect(needsReplan(s)).toBe(false);
    const last = reducer(s, { type: 'markTaskCompleted', taskId: 't2', objectiveIds: [] });
    expect(needsReplan(last)).toBe(false);
    expect(last.route).toBe(inRaid.route);
  });

  it('does not re-plan when objectives are marked done mid-raid', () => {
    const inRaid = state({ ...planned, selectedTaskIds: ['t1'], route: route() });
    const s = reducer(inRaid, { type: 'toggleObjectiveDone', objectiveId: 'b' });
    expect(needsReplan(s)).toBe(false);
    expect(s.route).toBe(inRaid.route);
  });

  it('plans from the snapshot taken at spawn, so the same route comes back after a reload', () => {
    expect(planRequest(7, 3, ['t1', 't2'], ['a'])).toEqual({
      type: 'plan',
      requestId: 7,
      spawnPoiId: 3,
      taskIds: ['t1', 't2'],
      doneObjectiveIds: ['a'],
    });
    // 레이드 중에 더 완료해도 복원 뒤 요청은 스폰 때 기준을 그대로 쓴다.
    const s = reducer(state({ ...planned, selectedTaskIds: ['t1'] }), { type: 'toggleObjectiveDone', objectiveId: 'b' });
    expect(planRequest(8, s.spawnPoiId!, s.plannedTaskIds!, s.plannedDoneIds!).doneObjectiveIds).toEqual(['a']);
  });
});

describe('legs', () => {
  it('marks legs before the next stop passed, the leg into it current, the rest remaining', () => {
    expect(legStates(route(), 0)).toEqual(['current', 'remaining', 'remaining']);
    expect(legStates(route(), 1)).toEqual(['passed', 'current', 'remaining']);
  });

  it('makes the exit leg current once every stop is done', () => {
    expect(currentLegIndex(route(), null)).toBe(2);
    expect(legStates(route(), null)).toEqual(['passed', 'passed', 'current']);
  });

  it('has no current leg when there is no exit leg', () => {
    const r = route({ exitPoiId: null, legs: route().legs.slice(0, 2) });
    expect(currentLegIndex(r, null)).toBeNull();
    expect(legStates(r, null)).toEqual(['passed', 'passed']);
    expect(nextLegMeters(r, null)).toBeNull();
  });

  it('measures the leg into the next stop', () => {
    expect(polylineMeters([{ sx: 0, sy: 0 }, { sx: 3, sy: 4 }, { sx: 3, sy: 6 }])).toBe(7);
    expect(nextLegMeters(route(), 0)).toBe(3);
    expect(nextLegMeters(route(), 1)).toBe(4);
    expect(nextLegMeters(route(), null)).toBe(5);
  });

  it('handles a route without legs (spawn could not be placed)', () => {
    const r = route({ stops: [], legs: [], exitPoiId: null });
    expect(legStates(r, null)).toEqual([]);
    expect(nextLegMeters(r, null)).toBeNull();
  });
});

describe('stopMarkers', () => {
  const stops = [
    { objectiveId: 'a', taskId: 't1', poiId: 10, approx: false },
    { objectiveId: 'b', taskId: 't1', poiId: 11, approx: false },
    { objectiveId: 'c', taskId: 't2', poiId: 10, approx: false },
    { objectiveId: 'd', taskId: 't2', poiId: 12, approx: false },
  ];
  const pois = new Map([
    [10, { sx: 5, sy: 5 }],
    [11, { sx: 20, sy: 5 }],
    [12, { sx: 40, sy: 5 }],
  ]);

  it('numbers stops from 1 and merges stops at the same point', () => {
    expect(stopMarkers(stops, 0, [], pois)).toEqual([
      { poiId: 10, indices: [0, 2], label: '1·3', state: 'next' },
      { poiId: 11, indices: [1], label: '2', state: 'todo' },
      { poiId: 12, indices: [3], label: '4', state: 'todo' },
    ]);
  });

  it('merges different points at the same position, and keeps unknown points apart', () => {
    const same = new Map([...pois, [12, { sx: 20.3, sy: 4.8 }]]);
    expect(stopMarkers(stops, 0, [], same).map((m) => m.label)).toEqual(['1·3', '2·4']);
    expect(stopMarkers(stops, 0, [], new Map()).map((m) => m.label)).toEqual(['1·3', '2', '4']);
  });

  it('marks a point done only when all its stops are done', () => {
    const m = stopMarkers(stops, 1, ['a'], pois);
    expect(m.map((x) => x.state)).toEqual(['todo', 'next', 'todo']);
    expect(stopMarkers(stops, 3, ['a', 'b', 'c'], pois).map((x) => x.state)).toEqual(['done', 'done', 'next']);
    expect(stopMarkers(stops, null, ['a', 'b', 'c', 'd'], pois).map((x) => x.state)).toEqual(['done', 'done', 'done']);
  });

  it('marks a point skipped when its stops are all done or skipped and some are skipped', () => {
    expect(stopMarkers(stops, 3, ['a'], pois, ['c', 'b']).map((x) => x.state)).toEqual(['skipped', 'skipped', 'next']);
    expect(stopMarkers(stops, 1, [], pois, ['a']).map((x) => x.state)).toEqual(['todo', 'next', 'todo']);
  });
});

describe('candidateObjectives', () => {
  it('lists route candidates of selected quests once', () => {
    const data = {
      quests: [
        quest('t1', 'A', [obj('a', 't1', 'route', { candidates: [5, 6] }), obj('b', 't1', 'onTheWay')]),
        quest('t2', 'B', [obj('c', 't2', 'route', { candidates: [6, 7] })]),
        quest('t3', 'C', [obj('d', 't3', 'route', { candidates: [8] })]),
      ],
      pois: [],
    } as unknown as MapData;
    // 같은 지점(6)이면 먼저 나온 미션.
    expect([...candidateObjectives(data, ['t1', 't2'], [])]).toEqual([[5, 'a'], [6, 'a'], [7, 'c']]);
    expect([...candidateObjectives(data, [], [])]).toEqual([]);
  });

  it('skips objectives already done, keeping spots another open objective still needs', () => {
    const data = {
      quests: [
        quest('t1', 'A', [obj('a', 't1', 'route', { candidates: [5, 6] })]),
        quest('t2', 'B', [obj('c', 't2', 'route', { candidates: [6, 7] })]),
      ],
      pois: [],
    } as unknown as MapData;
    expect([...candidateObjectives(data, ['t1', 't2'], ['a'])]).toEqual([[6, 'c'], [7, 'c']]);
    expect([...candidateObjectives(data, ['t1', 't2'], ['a', 'c'])]).toEqual([]);
  });
});

describe('otherCandidates', () => {
  it('lists the candidates each stop did not choose, once, skipping spots another stop chose', () => {
    const objectives = new Map([
      ['a', obj('a', 't1', 'route', { candidates: [10, 20, 21] })],
      ['b', obj('b', 't1', 'route', { candidates: [11] })],
      ['c', obj('c', 't2', 'route', { candidates: [30, 10, 31] })],
    ]);
    const r = route({
      stops: [
        { objectiveId: 'a', taskId: 't1', poiId: 10, approx: false },
        { objectiveId: 'b', taskId: 't1', poiId: 11, approx: false },
        { objectiveId: 'c', taskId: 't2', poiId: 31, approx: false },
      ],
    });
    expect(otherCandidates(r, objectives)).toEqual([
      { poiId: 20, objectiveId: 'a' },
      { poiId: 21, objectiveId: 'a' },
      { poiId: 30, objectiveId: 'c' },
    ]);
  });

  it('is empty when every stop had a single candidate or the objective is unknown', () => {
    const objectives = new Map([['a', obj('a', 't1', 'route', { candidates: [10] })]]);
    expect(otherCandidates(route(), objectives)).toEqual([]);
  });
});

describe('objectiveGroups', () => {
  it('groups objectives as route / on the way / off raid, dropping empty groups', () => {
    const q = quest('t1', 'A', [
      obj('w', 't1', 'onTheWay'),
      obj('r1', 't1', 'route'),
      obj('g', 't1', 'offRaid', { optional: true }),
      obj('r2', 't1', 'route'),
    ]);
    expect(objectiveGroups(q).map((g) => [g.title, g.objectives.map((o) => o.id)])).toEqual([
      ['루트', ['r1', 'r2']],
      ['가는 길에', ['w']],
      ['레이드 밖', ['g']],
    ]);
    expect(objectiveGroups(quest('t2', 'B', [obj('w', 't2', 'onTheWay')])).map((g) => g.title)).toEqual(['가는 길에']);
    expect(objectiveGroups(quest('t3', 'C'))).toEqual([]);
  });
});

describe('objectiveProgress', () => {
  it('counts done objectives among the route and on-the-way ones', () => {
    const q = quest('t1', 'A', [
      obj('r1', 't1', 'route'),
      obj('r2', 't1', 'route', { optional: true }),
      obj('w', 't1', 'onTheWay'),
      obj('g', 't1', 'offRaid'),
    ]);
    expect(objectiveProgress(q, [])).toEqual({ done: 0, total: 3 });
    expect(objectiveProgress(q, ['r2', 'g', 'other'])).toEqual({ done: 1, total: 3 });
    expect(objectiveProgress(q, ['r1', 'r2', 'w'])).toEqual({ done: 3, total: 3 });
    expect(objectiveProgress(quest('t2', 'B', [obj('g', 't2', 'offRaid')]), [])).toEqual({ done: 0, total: 0 });
  });
});

describe('conditionalOnlyExits', () => {
  const ex = (id: number, conditional: boolean, conditionReason?: string) =>
    ({ id, kind: 'exit', sx: 0, sy: 0, floor: '지상', label: `e${id}`, conditional, conditionReason }) as Poi;
  const spawn = { id: 0, kind: 'spawn', sx: 0, sy: 0, floor: '지상', label: 's' } as Poi;

  it('lists every exit with its condition when all exits are conditional and none was chosen', () => {
    const pois = [spawn, ex(1, true, '레버'), ex(2, true, '가방 미착용')];
    expect(conditionalOnlyExits(pois, null)).toEqual([
      { label: 'e1', condition: '레버' },
      { label: 'e2', condition: '가방 미착용' },
    ]);
  });

  it('is empty when the map has an unconditional exit, when an exit was chosen, or when there are no exits', () => {
    expect(conditionalOnlyExits([spawn, ex(1, true, '레버'), ex(2, false)], null)).toEqual([]);
    expect(conditionalOnlyExits([spawn, ex(1, true, '레버')], 1)).toEqual([]);
    expect(conditionalOnlyExits([spawn], null)).toEqual([]);
  });

  it('says "조건 확인 필요" when a conditional exit has no reason', () => {
    expect(conditionalOnlyExits([ex(1, true)], null)).toEqual([{ label: 'e1', condition: '조건 확인 필요' }]);
  });
});

describe('exitPoisToShow', () => {
  const p = (id: number, kind: Poi['kind']) => ({ id, kind, sx: 0, sy: 0, floor: '지상', label: `p${id}` }) as Poi;
  const pois = [p(0, 'spawn'), p(97, 'exit'), p(98, 'exit'), p(99, 'exit')];

  it('shows every exit before a route exists', () => {
    expect(exitPoisToShow(pois, null, false).map((x) => x.id)).toEqual([97, 98, 99]);
  });

  it('shows only the chosen exit once a route exists, unless all exits are asked for', () => {
    expect(exitPoisToShow(pois, route(), false).map((x) => x.id)).toEqual([99]);
    expect(exitPoisToShow(pois, route(), true).map((x) => x.id)).toEqual([97, 98, 99]);
    expect(exitPoisToShow(pois, route({ exitPoiId: null }), false)).toEqual([]);
  });
});

describe('exitMarkerStyle', () => {
  it('fills and enlarges the chosen exit above the others, even when it is conditional', () => {
    expect(exitMarkerStyle({ id: 5, conditional: false }, 5)).toEqual({ cls: 'pin-exit is-chosen', size: 24, z: markerZ('chosenExit', true) });
    expect(exitMarkerStyle({ id: 5, conditional: true }, 5)).toEqual({ cls: 'pin-exit is-chosen', size: 24, z: markerZ('chosenExit', true) });
  });

  it('greys conditional exits and leaves plain exits outlined', () => {
    expect(exitMarkerStyle({ id: 5, conditional: true }, null)).toEqual({ cls: 'pin-exit is-conditional', size: 20, z: 0 });
    expect(exitMarkerStyle({ id: 5, conditional: false }, 6)).toEqual({ cls: 'pin-exit', size: 20, z: 0 });
    expect(exitMarkerStyle({ id: 5 }, null)).toEqual({ cls: 'pin-exit', size: 20, z: 0 });
  });
});

describe('spawnFloorNote', () => {
  it('marks only underground spawns with 지하 (user ruling 2026-11-14)', () => {
    expect(spawnFloorNote({ floor: '지하' }, true)).toBe('지하');
    expect(spawnFloorNote({ floor: '지상' }, true)).toBeNull();
    expect(spawnFloorNote({ floor: '2층' }, true)).toBeNull();
  });
  it('is off on maps whose spawn floors the user has not confirmed (integration review I1)', () => {
    expect(spawnFloorNote({ floor: '지하' }, false)).toBeNull();
  });
});

describe('transit text', () => {
  it('picks 로 after no final consonant or ㄹ, 으로 after any other final consonant', () => {
    expect(transitTipLines({ target: '등대' })).toEqual(['등대로 이동']);
    expect(transitTipLines({ target: '터미널' })).toEqual(['터미널로 이동']);
    expect(transitTipLines({ target: '미궁', condition: '조건' })).toEqual(['미궁으로 이동', '조건']);
    expect(transitTipLines({ target: '쇄빙선' })).toEqual(['쇄빙선으로 이동']);
    expect(transitTipLines({ target: 'Labs' })).toEqual(['Labs로 이동']); // 한글이 아니면 "로"
  });

  it('labels the marker with the target map and a chevron', () => {
    expect(transitLabel({ target: '등대' })).toBe('등대 »');
  });
});

describe('questCompletion', () => {
  const q = quest('t1', 'A', [
    obj('r', 't1', 'route'),
    obj('w', 't1', 'onTheWay'),
    obj('g', 't1', 'offRaid'),
    obj('opt', 't1', 'route', { optional: true }),
  ]);

  it('waits until every required in-raid objective is done', () => {
    expect(questCompletion(q, [])).toEqual({ kind: 'pending' });
    expect(questCompletion(q, ['r'])).toEqual({ kind: 'pending' });
  });

  it('ignores off-raid and optional objectives', () => {
    expect(questCompletion(q, ['r', 'w'])).toEqual({ kind: 'ready' });
  });

  it('reports other-map objectives instead of allowing completion', () => {
    const other = { ...q, otherMapObjectives: 2 };
    expect(questCompletion(other, ['r'])).toEqual({ kind: 'pending' });
    expect(questCompletion(other, ['r', 'w'])).toEqual({ kind: 'otherMap', remaining: 2 });
  });
});

describe('kitQuestLine', () => {
  it('joins up to three quest names', () => {
    expect(kitQuestLine(['사냥꾼'])).toEqual({ text: '사냥꾼' });
    expect(kitQuestLine(['A', 'B', 'C'])).toEqual({ text: 'A · B · C' });
  });

  it('shortens more than three to the first three and a count, with the full list for the tooltip', () => {
    expect(kitQuestLine(['A', 'B', 'C', 'D', 'E'])).toEqual({
      text: 'A · B · C 외 2개',
      full: '퀘스트 5개\nA\nB\nC\nD\nE',
    });
  });
});

describe('kitSections', () => {
  const names: Record<string, string> = { t1: '사냥꾼', t2: '등대지기', t3: '셋', t4: '넷', t5: '다섯' };

  it('turns the kit into checklist rows with their quests and drops empty sections', () => {
    const sections = kitSections(
      {
        keys: [
          { names: ['Key A', 'Key B'], taskIds: ['t1', 't2'] },
          { names: ['Key C'], taskIds: ['t2'] },
        ],
        markers: [{ id: 'm', name: 'MS2000', count: 2, taskIds: ['t1', 't2', 't3', 't4'] }],
        plants: [{ items: [{ id: 'p', name: 'Plant' }], count: 3, taskIds: ['t1'] }],
        firItems: [
          { items: [{ id: 'f', name: 'Salewa' }], count: 1, taskIds: ['t1'] },
          {
            items: [{ id: 'd1', name: 'BEAR 군번줄 1' }, { id: 'd2', name: 'BEAR 군번줄 2' }, { id: 'd3', name: 'BEAR 군번줄 3' }],
            count: 20,
            taskIds: ['t1', 't2', 't3', 't4', 't5'],
          },
          { items: [{ id: 'g1', name: 'Gas' }, { id: 'g2', name: 'Gas 2' }], count: 1, taskIds: ['t1'] },
        ],
        shootRules: [{ taskId: 't1', text: '스캐브 5명' }],
        carry: [{ id: 'dsp', name: 'DSP', count: 1, taskIds: ['t1'] }],
      },
      (id) => names[id] ?? id,
    );
    expect(sections).toEqual([
      // 소지품은 없으면 갈 수 없는 곳이 있으므로 맨 위.
      { title: '소지품', rows: [{ id: 'carry:dsp', text: 'DSP', quests: '사냥꾼' }] },
      {
        title: '열쇠',
        rows: [
          { id: 'key:Key A|Key B', text: 'Key A 또는 Key B', quests: '사냥꾼 · 등대지기' },
          { id: 'key:Key C', text: 'Key C', quests: '등대지기' },
        ],
      },
      {
        title: '마커',
        // 퀘스트가 넷 이상이면 셋만 적고, 전체 목록은 마우스를 올리면 보이는 설명으로 넘긴다.
        rows: [
          {
            id: 'marker:m',
            text: 'MS2000 ×2',
            quests: '사냥꾼 · 등대지기 · 셋 외 1개',
            detail: '퀘스트 4개\n사냥꾼\n등대지기\n셋\n넷',
          },
        ],
      },
      { title: '설치 아이템', rows: [{ id: 'plant:p', text: 'Plant ×3', quests: '사냥꾼' }] },
      {
        title: 'FIR 획득',
        rows: [
          { id: 'fir:f', text: 'Salewa', quests: '사냥꾼' },
          // 대안 전체도 설명으로 넘긴다. 퀘스트 전체 목록이 함께 있으면 빈 줄로 나눈다.
          {
            id: 'fir:d1|d2|d3',
            text: 'BEAR 군번줄 1 외 2종 중 하나 ×20',
            quests: '사냥꾼 · 등대지기 · 셋 외 2개',
            detail: 'BEAR 군번줄 1\nBEAR 군번줄 2\nBEAR 군번줄 3\n\n퀘스트 5개\n사냥꾼\n등대지기\n셋\n넷\n다섯',
          },
          { id: 'fir:g1|g2', text: 'Gas 외 1종 중 하나', quests: '사냥꾼', detail: 'Gas\nGas 2' },
        ],
      },
      // 사격 조건도 퀘스트 이름을 문장 앞이 아니라 아래 줄에 적는다.
      { title: '사격 조건', rows: [{ id: 'shoot:t1:0', text: '스캐브 5명', quests: '사냥꾼' }] },
    ]);
  });
});

describe('buildIndex', () => {
  it('looks up quests, objectives and points by id', () => {
    const data = {
      quests: [quest('t1', 'A', [obj('a', 't1', 'route')])],
      pois: [{ id: 4, kind: 'exit', sx: 0, sy: 0, floor: '지상', label: 'X' }],
    } as unknown as MapData;
    const idx = buildIndex(data);
    expect(idx.quests.get('t1')?.name).toBe('A');
    expect(idx.objectives.get('a')?.taskId).toBe('t1');
    expect(idx.pois.get(4)?.label).toBe('X');
  });
});

describe('영역 미션', () => {
  const outline = [{ sx: 0, sy: 0 }, { sx: 50, sy: 0 }, { sx: 50, sy: 10 }];
  const area = obj('ar', 't1', 'route', { candidates: [5, 6], area: { outline } });
  const point = obj('pt', 't1', 'route', { candidates: [7] });
  const other = obj('oa', 't2', 'route', { candidates: [8], area: { outline: [{ sx: 1, sy: 1 }, { sx: 60, sy: 1 }, { sx: 60, sy: 9 }] } });
  const data = { quests: [quest('t1', 'A', [area, point]), quest('t2', 'B', [other])], pois: [] } as unknown as MapData;
  const p = { floor: '지상', approx: false } as const;

  it('영역 미션 정류장은 "영역 진입", 아니면 층 표시', () => {
    expect(stopPlaceText(area, { floor: '지상' }, true)).toBe('영역 진입');
    expect(stopPlaceText(point, { floor: '2층' }, p.approx)).toBe('2층');
    expect(stopPlaceText(undefined, { floor: '2층' }, true)).toBe('2층 · 근사 위치');
  });

  it('층 격자가 없는 맵(커스텀)은 지상이 아닌 정류장에 "건물 층은 대략"을 붙인다', () => {
    expect(stopPlaceText(point, { floor: '2층' }, false, true)).toBe('2층 · 건물 층은 대략');
    expect(stopPlaceText(point, { floor: '지하' }, true, true)).toBe('지하 · 건물 층은 대략 · 근사 위치');
    expect(stopPlaceText(point, { floor: '지상' }, false, true)).toBe('지상');
    expect(stopPlaceText(area, { floor: '2층' }, false, true)).toBe('영역 진입');
    expect(buildIndex(data, null, true).roughFloors).toBe(true);
    expect(buildIndex(data).roughFloors).toBe(false);
  });
  it('루트 전에는 선택한 퀘스트의 남은 영역, 루트 뒤에는 루트에 든 영역', () => {
    expect(areasToShow(data, null, ['t1'], []).map((a) => a.objectiveId)).toEqual(['ar']);
    expect(areasToShow(data, null, ['t1', 't2'], ['ar']).map((a) => a.objectiveId)).toEqual(['oa']);
    const r = route({ stops: [{ objectiveId: 'oa', taskId: 't2', poiId: 8, approx: false }, { objectiveId: 'pt', taskId: 't1', poiId: 7, approx: false }] });
    expect(areasToShow(data, r, ['t1', 't2'], [])).toEqual([{ objectiveId: 'oa', outline: other.area!.outline }]);
  });
});

describe('랜드마크 합치기', () => {
  const lm = [{ name: '리조트', sx: 100, sy: 100, radius: 10 }, { name: '선착장', sx: 300, sy: 300, radius: 10 }];
  const mark = (poiId: number, sx: number, sy: number, stopIndices?: number[]) => ({ poiId, objectiveId: `o${poiId}`, sx, sy, stopIndices });
  const marks = [mark(1, 100, 100), mark(2, 105, 100), mark(3, 100, 108), mark(4, 300, 300), mark(5, 302, 300), mark(6, 500, 500)];

  it('줌 0 미만에서 지점 3곳 이상인 랜드마크만 합친다', () => {
    const r = mergeLandmarks(marks, lm, -1);
    expect(r.merged.map((m) => [m.name, m.label, m.marks.map((x) => x.poiId)])).toEqual([['리조트', '리조트 ×3', [1, 2, 3]]]);
    expect(r.singles.map((m) => m.poiId)).toEqual([4, 5, 6]);
  });
  it('줌 0 이상에서는 개별 마커로 풀린다', () => {
    const r = mergeLandmarks(marks, lm, 0);
    expect(r.merged).toEqual([]);
    expect(r.singles).toHaveLength(6);
  });
  it('루트 뒤에는 정류장 번호 범위("리조트 4–9"), 정류장이 하나면 그 번호', () => {
    const withStops = [mark(1, 100, 100, [3]), mark(2, 101, 100, [8]), mark(3, 102, 100), mark(4, 300, 300, [1]), mark(5, 301, 300), mark(7, 302, 300)];
    const r = mergeLandmarks(withStops, lm, -0.5);
    expect(r.merged.map((m) => m.label)).toEqual(['리조트 4–9', '선착장 2']);
  });
});

describe('상황별 마커 순서', () => {
  it('루트 전: 스폰 > 미션 > 랜드마크 > 탈출구·맵 이동', () => {
    const z = (k: Parameters<typeof markerZ>[0]) => markerZ(k, false);
    expect(z('spawn')).toBeGreaterThan(z('mission'));
    expect(z('mission')).toBeGreaterThan(z('landmark'));
    expect(z('landmark')).toBeGreaterThan(z('exit'));
    expect(z('exit')).toBe(z('transit'));
  });
  it('루트 후: 다음 정류장 > 고른 탈출구 > 나머지 정류장 > 다른 후보 > 기타', () => {
    const z = (k: Parameters<typeof markerZ>[0]) => markerZ(k, true);
    expect(z('nextStop')).toBeGreaterThan(z('chosenExit'));
    expect(z('chosenExit')).toBeGreaterThan(z('stop'));
    expect(z('stop')).toBeGreaterThan(z('otherCandidate'));
    expect(z('otherCandidate')).toBeGreaterThan(z('spawn'));
    expect(z('otherCandidate')).toBeGreaterThan(z('exit'));
  });
  it('단계 차이는 위도 순서(픽셀 y, 최대 수천)보다 크다', () => {
    expect(markerZ('mission', false) - markerZ('landmark', false)).toBeGreaterThanOrEqual(10000);
  });
});

describe('카드 닫기', () => {
  const data = {
    quests: [quest('t1', 'A', [obj('a', 't1', 'route', { candidates: [5] }), obj('b', 't1', 'onTheWay')]), quest('t2', 'B', [obj('c', 't2', 'route', { candidates: [6] })])],
    pois: [],
  } as unknown as MapData;
  it('지도에 남은 미션: 루트 전에는 선택한 퀘스트의 남은 루트 미션, 루트 뒤에는 정류장', () => {
    expect([...visibleMissionIds(data, null, ['t1'], [])]).toEqual(['a']);
    expect([...visibleMissionIds(data, null, ['t1', 't2'], ['a'])]).toEqual(['c']);
    const r = route({ stops: [{ objectiveId: 'c', taskId: 't2', poiId: 6, approx: false }] });
    expect([...visibleMissionIds(data, r, ['t1', 't2'], [])]).toEqual(['c']);
  });
  it('고정 카드는 미션이 지도에서 빠졌을 때만 닫는다(마커 모양이 바뀌는 것으로는 닫지 않음)', () => {
    expect(keepCard({ objectiveId: 'a' }, new Set(['a']))).toBe(true);
    expect(keepCard({ objectiveId: 'a' }, new Set(['c']))).toBe(false);
  });
});

test('carryText: 소지품이 있는 미션 카드 문구', () => {
  expect(carryText(obj('a', 't', 'route'))).toBeNull();
  expect(carryText(undefined)).toBeNull();
  expect(carryText(obj('a', 't', 'route', { carryItems: [{ id: 'd', name: 'Digital secure DSP radio transmitter', count: 1 }] }))).toBe(
    'Digital secure DSP radio transmitter 소지 필요',
  );
  expect(carryText(obj('a', 't', 'route', { carryItems: [{ id: 'a', name: 'A', count: 1 }, { id: 'b', name: 'B', count: 2 }] }))).toBe(
    'A, B ×2 소지 필요',
  );
});

test('exitNoteText: 조건부는 탈출 조건, 조건 없는 탈출구는 안내 문구', () => {
  const exit = (over: Partial<Poi>): Poi => ({ id: 1, kind: 'exit', sx: 0, sy: 0, floor: '지상', label: 'X', ...over });
  expect(exitNoteText(exit({ conditional: true, conditionReason: '열쇠' }))).toBe('탈출 조건: 열쇠');
  expect(exitNoteText(exit({ note: '열차가 서 있을 때 탑승' }))).toBe('탈출 안내: 열차가 서 있을 때 탑승');
  expect(exitNoteText(exit({}))).toBeNull();
  expect(exitNoteText(undefined)).toBeNull();
});

describe('stopMarkers 체크포인트', () => {
  const stops = [
    { objectiveId: 'a', taskId: 't1', poiId: 10, approx: false },
    { objectiveId: 'b', taskId: 't1', poiId: 11, approx: false },
    { objectiveId: 'c', taskId: 't2', poiId: 12, approx: false },
  ];
  const pois = new Map([
    [10, { sx: 5, sy: 5 }],
    [11, { sx: 7, sy: 5 }],
    [12, { sx: 40, sy: 5 }],
  ]);
  const cps = [{ stops: [0, 1] }, { stops: [2] }];

  it('같은 체크포인트의 미션은 마커 하나, 번호는 체크포인트 번호', () => {
    expect(stopMarkers(stops, 0, [], pois, [], cps)).toEqual([
      { poiId: 10, indices: [0], label: '1', state: 'next' },
      { poiId: 12, indices: [1], label: '2', state: 'todo' },
    ]);
  });

  it('미션 하나만 완료해도 체크포인트는 끝나지 않는다. 모두 완료해야 done', () => {
    expect(stopMarkers(stops, 1, ['a'], pois, [], cps).map((m) => m.state)).toEqual(['next', 'todo']);
    expect(stopMarkers(stops, 2, ['a', 'b'], pois, [], cps).map((m) => m.state)).toEqual(['done', 'next']);
  });
});
