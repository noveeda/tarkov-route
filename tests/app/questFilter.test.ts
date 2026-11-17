// tests/app/questFilter.test.ts
import {
  DEFAULT_FILTER,
  FILTER_KEY,
  loadFilter,
  profileHints,
  questRows,
  activeTaskIds,
  reasonChips,
  saveFilter,
  selectActive,
  stateCounts,
  type Rows,
} from '../../src/app/questFilter';
import { reducer, type AppState } from '../../src/app/state';
import type { TaskGraph, TaskNode } from '../../src/data/types';

const node = (id: string, extra: Partial<TaskNode> = {}): TaskNode => ({
  id, name: id, trader: '프라퍼', traderId: 'P', minPlayerLevel: 1, faction: 'Any', kappa: false, maps: [],
  requires: [], failedBy: [], loyalty: [], ...extra,
});
const g: TaskGraph = {
  builtAt: '',
  tasks: Object.fromEntries(
    [
      node('Done'),
      node('Acc'),
      node('Open'),
      node('Lock', { requires: [{ taskId: 'Open', status: ['complete'] }] }),
      node('Usec', { faction: 'USEC' }),
      node('Forced', { minPlayerLevel: 30 }),
    ].map((n) => [n.id, n]),
  ),
};
// 맵 퀘스트 목록 순서(데이터 순서)는 일부러 섞어 둔다.
const quests = ['Lock', 'Done', 'Open', 'Acc', 'Usec', 'Forced'].map((id) => ({ id, name: `퀘스트 ${id}` }));
const progress = {
  completedTaskIds: ['Done'],
  acceptedTaskIds: ['Acc', 'Forced'],
  profile: { level: 10, faction: 'BEAR' as const },
};
const ids = (r: Rows<{ id: string }>) => r.rows.map((x) => x.quest.id);

describe('questRows: 상태 필터', () => {
  test('기본(진행 중 + 수락 가능): 진행 중 → 수락 가능 순서', () => {
    expect(ids(questRows(quests, '', DEFAULT_FILTER, g, progress))).toEqual(['Acc', 'Forced', 'Open']);
  });

  test('모두 켜면 진행 중 → 수락 가능 → 잠김 → 완료. 같은 상태 안에서는 데이터 순서', () => {
    const r = questRows(quests, '', ['completed', 'locked', 'available', 'active'], g, progress);
    expect(ids(r)).toEqual(['Acc', 'Forced', 'Open', 'Lock', 'Done']);
    expect(r.rows.map((x) => x.status.state)).toEqual(['active', 'active', 'available', 'locked', 'completed']);
  });

  test('루트에 고른 퀘스트(pinned)는 필터에 없는 상태여도 보인다', () => {
    expect(ids(questRows(quests, '', DEFAULT_FILTER, g, progress, new Set(['Done', 'Lock'])))).toEqual(['Acc', 'Forced', 'Open', 'Lock', 'Done']);
    expect(ids(questRows(quests, '', ['locked'], g, progress, new Set(['Done'])))).toEqual(['Lock', 'Done']);
  });

  test('잠김만, 완료만', () => {
    expect(ids(questRows(quests, '', ['locked'], g, progress))).toEqual(['Lock']);
    expect(ids(questRows(quests, '', ['completed'], g, progress))).toEqual(['Done']);
    expect(ids(questRows(quests, '', [], g, progress))).toEqual([]);
  });

  test('진영을 입력하면 반대 진영 퀘스트는 목록과 개수에서 숨긴다', () => {
    const all = questRows(quests, '', ['active', 'available', 'locked', 'completed'], g, progress);
    expect(ids(all)).not.toContain('Usec');
    expect(all.counts).toEqual({ active: 2, available: 1, locked: 1, completed: 1 });
    // 진영 미입력이면 보인다
    const noFaction = questRows(quests, '', ['available'], g, { ...progress, profile: {} });
    expect(ids(noFaction)).toEqual(['Open', 'Usec']);
  });

  test('검색은 필터와 함께 적용되고, 개수는 검색 결과 기준', () => {
    const r = questRows(quests, 'o', ['active', 'available', 'locked', 'completed'], g, progress);
    expect(ids(r)).toEqual(['Forced', 'Open', 'Lock', 'Done']); // 이름에 o: Lock, Done, Open, Forced
    expect(r.counts).toEqual({ active: 1, available: 1, locked: 1, completed: 1 });
  });

  test('검색은 이름 부분 일치, 대소문자와 앞뒤 공백 무시', () => {
    const qs = [{ id: '1', name: 'Spa Tour' }, { id: '2', name: '구급차 확인' }, { id: '3', name: 'Spa Tour 2' }];
    expect(ids(questRows(qs, '  spa ', DEFAULT_FILTER, g, progress))).toEqual(['1', '3']);
    expect(ids(questRows(qs, '구급', DEFAULT_FILTER, g, progress))).toEqual(['2']);
  });

  test('받았지만 조건이 안 맞는 퀘스트는 진행 중이면서 잠김 이유를 남긴다', () => {
    const r = questRows(quests, '', ['active'], g, progress);
    const forced = r.rows.find((x) => x.quest.id === 'Forced')!;
    expect(forced.status.state).toBe('active');
    expect(forced.lockedReasons).toEqual([{ kind: 'level', need: 30 }]);
    expect(r.rows.find((x) => x.quest.id === 'Acc')!.lockedReasons).toEqual([]);
  });
});

test('stateCounts: 전체 맵 기준 개수(진영 숨김 제외)', () => {
  expect(stateCounts(Object.keys(g.tasks), g, progress)).toEqual({ active: 2, available: 1, locked: 1, completed: 1 });
});

test('실패 기록은 잠김으로 센다(목록·개수 모두)', () => {
  const p = { ...progress, failedTaskIds: ['Open'] };
  expect(stateCounts(Object.keys(g.tasks), g, p)).toEqual({ active: 2, available: 0, locked: 2, completed: 1 });
  const r = questRows(quests, '', ['locked'], g, p);
  expect(r.rows.find((x) => x.quest.id === 'Open')?.status.reasons).toEqual([{ kind: 'failed' }]);
});

test('reasonChips: 최대 3개, 나머지는 +n', () => {
  const r = [
    { kind: 'level', need: 5 },
    { kind: 'faction', need: 'BEAR' },
    { kind: 'loyalty', trader: '프라퍼', need: 2 },
    { kind: 'level', need: 6 },
    { kind: 'level', need: 7 },
  ] as const;
  expect(reasonChips([...r])).toEqual({ chips: ['레벨 5', 'BEAR 전용', '프라퍼 LL2'], more: 2 });
  expect(reasonChips([r[0]])).toEqual({ chips: ['레벨 5'], more: 0 });
});

test('profileHints: 입력하지 않은 값 안내', () => {
  expect(profileHints({})).toEqual(['레벨 미입력', '진영 미입력', '우호도 미입력']);
  expect(profileHints({ level: 3, faction: 'USEC', loyalty: { P: 1 } })).toEqual([]);
});

describe('필터 기억', () => {
  const mem = () => {
    const data = new Map<string, string>();
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  test('저장한 필터를 다시 읽는다', () => {
    const s = mem();
    saveFilter(s, ['locked', 'completed']);
    expect(JSON.parse(s.data.get(FILTER_KEY)!)).toEqual(['locked', 'completed']);
    expect(loadFilter(s)).toEqual(['locked', 'completed']);
  });
  test('없거나 깨졌거나 모르는 값이면 기본값, 빈 선택은 그대로 둔다', () => {
    const s = mem();
    expect(loadFilter(s)).toEqual(DEFAULT_FILTER);
    s.data.set(FILTER_KEY, '{');
    expect(loadFilter(s)).toEqual(DEFAULT_FILTER);
    s.data.set(FILTER_KEY, JSON.stringify(['active', 'nope']));
    expect(loadFilter(s)).toEqual(DEFAULT_FILTER);
    s.data.set(FILTER_KEY, '[]');
    expect(loadFilter(s)).toEqual([]);
    expect(loadFilter(null)).toEqual(DEFAULT_FILTER);
  });
});

describe('상태 바꾸기(리듀서)', () => {
  const base = (over: Partial<AppState> = {}): AppState => ({
    selectedTaskIds: [], spawnPoiId: null, doneObjectiveIds: [], skippedObjectiveIds: [], completedTaskIds: [], acceptedTaskIds: [], failedTaskIds: [], profile: {},
    route: null, pendingRequestId: null, search: '', plannedTaskIds: null, plannedDoneIds: null, ...over,
  });

  test('루트에 넣으려고 체크하면 진행 중이 된다. 체크를 풀어도 진행 중은 남는다', () => {
    const on = reducer(base(), { type: 'toggleTask', taskId: 'Lock' });
    expect(on.selectedTaskIds).toEqual(['Lock']);
    expect(on.acceptedTaskIds).toEqual(['Lock']);
    const off = reducer(on, { type: 'toggleTask', taskId: 'Lock' });
    expect(off.selectedTaskIds).toEqual([]);
    expect(off.acceptedTaskIds).toEqual(['Lock']);
    expect(reducer(on, { type: 'toggleTask', taskId: 'Lock' }).acceptedTaskIds).toEqual(['Lock']); // 두 번 넣지 않음
  });

  test('받음 / 받음 취소. 받음 취소하면 루트 선택에서도 뺀다', () => {
    const a = reducer(base(), { type: 'acceptTask', taskId: 'Open' });
    expect(a.acceptedTaskIds).toEqual(['Open']);
    expect(reducer(a, { type: 'acceptTask', taskId: 'Open' }).acceptedTaskIds).toEqual(['Open']);
    const sel = base({ acceptedTaskIds: ['Open'], selectedTaskIds: ['Open', 'X'], spawnPoiId: 3 });
    const u = reducer(sel, { type: 'unacceptTask', taskId: 'Open' });
    expect(u.acceptedTaskIds).toEqual([]);
    expect(u.selectedTaskIds).toEqual(['X']);
    expect(u.spawnPoiId).toBeNull(); // 선택이 바뀌었으므로 루트를 다시 짠다
    // 선택하지 않은 퀘스트면 루트를 건드리지 않는다
    expect(reducer(base({ acceptedTaskIds: ['Open'], spawnPoiId: 3 }), { type: 'unacceptTask', taskId: 'Open' }).spawnPoiId).toBe(3);
  });

  test('setCompleted: 여러 퀘스트를 완료로(진행 중에서 뺌) 또는 완료 취소', () => {
    const s = reducer(base({ acceptedTaskIds: ['A', 'B'], completedTaskIds: ['C'] }), {
      type: 'setCompleted', taskIds: ['A', 'C', 'D'], completed: true,
    });
    expect(s.completedTaskIds).toEqual(['C', 'A', 'D']);
    expect(s.acceptedTaskIds).toEqual(['B']);
    const u = reducer(s, { type: 'setCompleted', taskIds: ['C'], completed: false });
    expect(u.completedTaskIds).toEqual(['A', 'D']);
  });
});

describe('이 맵 진행 중 퀘스트 전부 선택', () => {
  test('activeTaskIds: 이 맵의 진행 중 퀘스트(데이터 순서, 목록의 진행 중과 같다)', () => {
    expect(activeTaskIds(quests, g, progress)).toEqual(['Acc', 'Forced']);
    expect(activeTaskIds(quests, g, { ...progress, acceptedTaskIds: ['Open'] })).toEqual(['Open']);
  });

  test('selectActive: 버튼 개수는 진행 중 전체, 더할 것은 아직 안 고른 것만', () => {
    expect(selectActive(['Forced', 'Acc'], new Set(['Acc', 'Open']))).toEqual({ count: 2, toAdd: ['Forced'] });
    expect(selectActive(['Acc'], new Set(['Acc']))).toEqual({ count: 1, toAdd: [] });
    expect(selectActive([], new Set())).toEqual({ count: 0, toAdd: [] });
  });
});
