// tests/app/availability.test.ts
import { prerequisitesToComplete, questState, reasonText, type Profile } from '../../src/app/availability';
import type { TaskGraph, TaskNode } from '../../src/data/types';

const node = (id: string, extra: Partial<TaskNode> = {}): TaskNode => ({
  id, name: `퀘스트 ${id}`, trader: '프라퍼', traderId: 'P', minPlayerLevel: 1, faction: 'Any', kappa: false, maps: [],
  requires: [], failedBy: [], loyalty: [], ...extra,
});
const graph = (...nodes: TaskNode[]): TaskGraph => ({ builtAt: '', tasks: Object.fromEntries(nodes.map((n) => [n.id, n])) });
const set = (...ids: string[]) => new Set(ids);
const none = set();
const noProfile: Profile = {};

describe('questState', () => {
  const g = graph(
    node('A'),
    node('B', { requires: [{ taskId: 'A', status: ['complete'] }] }),
    node('C', { requires: [{ taskId: 'A', status: ['active'] }] }),
    node('D', { requires: [{ taskId: 'A', status: ['complete', 'failed'] }, { taskId: 'X', status: ['complete', 'failed'] }] }),
    node('X'),
    node('F', { requires: [{ taskId: 'A', status: ['failed'] }] }),
    node('L', { minPlayerLevel: 15, loyalty: [{ traderId: 'S', trader: '스키어', level: 2 }] }),
    node('U', { faction: 'USEC' }),
  );

  test('선행 complete를 끝내면 수락 가능, 아니면 잠김(이유: 선행 퀘스트)', () => {
    expect(questState('B', g, set('A'), none, noProfile)).toEqual({ state: 'available', reasons: [] });
    expect(questState('B', g, none, none, noProfile)).toEqual({
      state: 'locked',
      reasons: [{ kind: 'quest', taskId: 'A', name: '퀘스트 A', need: 'complete' }],
    });
  });

  test('선행 active: 선행이 진행 중이거나 끝났으면 충족, 아니면 "선행 퀘스트를 받으면 열림"', () => {
    expect(questState('C', g, none, set('A'), noProfile).state).toBe('available');
    expect(questState('C', g, set('A'), none, noProfile).state).toBe('available');
    const locked = questState('C', g, none, none, noProfile);
    expect(locked.state).toBe('locked');
    expect(locked.reasons).toEqual([{ kind: 'quest', taskId: 'A', name: '퀘스트 A', need: 'active' }]);
    expect(reasonText(locked.reasons[0])).toContain('선행 퀘스트를 받으면 열림');
  });

  test('받은 퀘스트는 조건이 안 맞아도 진행 중, 끝낸 퀘스트는 받은 표시보다 완료가 우선', () => {
    expect(questState('B', g, none, set('B'), noProfile)).toEqual({ state: 'active', reasons: [] });
    expect(questState('B', g, set('B'), set('B'), noProfile)).toEqual({ state: 'completed', reasons: [] });
  });

  test('분기(complete|failed): 선행 하나를 끝낸 것으로 그 조건은 충족', () => {
    // D는 A·X 둘 다 complete|failed를 요구한다. A만 끝내면 X 조건만 남는다.
    expect(questState('D', g, set('A'), none, noProfile).reasons.map((r) => r.kind === 'quest' && r.taskId)).toEqual(['X']);
    expect(questState('D', g, set('A', 'X'), none, noProfile).state).toBe('available');
  });

  test('분기 실데이터 모양: 다른 쪽(W)을 끝내 선행(Y)이 실패하면 complete|failed·failed 조건 모두 충족', () => {
    // 위험한 길 ← 보급 계획(complete|failed), 보급 계획은 일종의 방해 공작을 끝내면 실패한다.
    const b = graph(
      node('W'),
      node('Y', { failedBy: ['W'] }),
      node('G', { requires: [{ taskId: 'Y', status: ['complete', 'failed'] }] }),
      node('H', { requires: [{ taskId: 'Y', status: ['failed'] }] }),
    );
    expect(questState('G', b, none, none, noProfile).state).toBe('locked');
    expect(questState('H', b, none, none, noProfile).state).toBe('locked');
    expect(questState('G', b, set('W'), none, noProfile).state).toBe('available');
    expect(questState('H', b, set('W'), none, noProfile).state).toBe('available');
    // Y를 끝냈으면 실패가 아니다: G는 complete로 열리고 H는 잠긴다.
    expect(questState('G', b, set('W', 'Y'), none, noProfile).state).toBe('available');
    expect(questState('H', b, set('W', 'Y'), none, noProfile).state).toBe('locked');
  });

  test('실패 기록(failed): 그 퀘스트는 완료 아님·수락 불가, 그 실패를 요구하는 분기는 열림', () => {
    // A가 실패: F(failed 요구)·D의 A 조건(complete|failed)은 충족, B(complete 요구)는 잠김.
    const failed = set('A');
    expect(questState('A', g, none, none, noProfile, failed)).toEqual({ state: 'locked', reasons: [{ kind: 'failed' }] });
    expect(reasonText({ kind: 'failed' })).toBe('실패한 퀘스트');
    // 받아 둔(진행 중) 표시가 남아 있어도 실패가 먼저다.
    expect(questState('A', g, none, set('A'), noProfile, failed).state).toBe('locked');
    expect(questState('F', g, none, none, noProfile, failed).state).toBe('available');
    expect(questState('D', g, set('X'), none, noProfile, failed).state).toBe('available');
    expect(questState('B', g, none, none, noProfile, failed).state).toBe('locked');
    // 완료 기록이 있으면 완료가 먼저이고 실패로 보지 않는다.
    expect(questState('A', g, set('A'), none, noProfile, failed).state).toBe('completed');
    expect(questState('F', g, set('A'), none, noProfile, failed).state).toBe('locked');
  });

  test('failed만 요구하면 잠김, 이유 "선행 퀘스트 실패 시 열림"', () => {
    const s = questState('F', g, set('A'), none, noProfile);
    expect(s.state).toBe('locked');
    expect(s.reasons).toEqual([{ kind: 'quest', taskId: 'A', name: '퀘스트 A', need: 'failed' }]);
    expect(reasonText(s.reasons[0])).toContain('선행 퀘스트 실패 시 열림');
  });

  test('레벨·우호도는 입력했을 때만 판정한다', () => {
    expect(questState('L', g, none, none, noProfile).state).toBe('available');
    expect(questState('L', g, none, none, { level: 14, loyalty: { S: 1 } }).reasons).toEqual([
      { kind: 'level', need: 15 },
      { kind: 'loyalty', trader: '스키어', need: 2 },
    ]);
    expect(questState('L', g, none, none, { level: 15, loyalty: { S: 2 } }).state).toBe('available');
    expect(questState('L', g, none, none, { level: 20, loyalty: { P: 1 } }).state).toBe('available'); // 스키어 미입력
  });

  test('진영은 입력했을 때만 반대 진영 퀘스트를 잠근다', () => {
    expect(questState('U', g, none, none, noProfile).state).toBe('available');
    expect(questState('U', g, none, none, { faction: 'USEC' }).state).toBe('available');
    expect(questState('U', g, none, none, { faction: 'BEAR' }).reasons).toEqual([{ kind: 'faction', need: 'USEC' }]);
  });

  test('그래프에 없는 퀘스트는 수락 가능으로 본다', () => {
    expect(questState('?', g, none, none, noProfile)).toEqual({ state: 'available', reasons: [] });
  });

  test('순환 선행이 있어도 멈추지 않는다', () => {
    const c = graph(
      node('P', { requires: [{ taskId: 'Q', status: ['complete'] }] }),
      node('Q', { requires: [{ taskId: 'P', status: ['complete'] }] }),
    );
    expect(questState('P', c, none, none, noProfile).state).toBe('locked');
    expect(prerequisitesToComplete('P', c)).toEqual(['Q']);
  });
});

describe('prerequisitesToComplete', () => {
  test('complete 조건으로 이어진 선행만 따라간다. failed·분기(complete|failed)·active 조건은 따라가지 않는다', () => {
    const g = graph(
      node('A'),
      node('B', { requires: [{ taskId: 'A', status: ['complete'] }] }),
      node('Br', { requires: [{ taskId: 'A', status: ['complete'] }] }), // 분기의 다른 쪽
      node('Act'),
      node('Fail'),
      node('Fork'),
      node('C', {
        requires: [
          { taskId: 'B', status: ['complete'] },
          { taskId: 'Act', status: ['active', 'complete'] },
          { taskId: 'Fail', status: ['failed'] },
          { taskId: 'Fork', status: ['complete', 'failed'] },
        ],
      }),
    );
    expect(prerequisitesToComplete('C', g).sort()).toEqual(['A', 'B']);
    expect(prerequisitesToComplete('A', g)).toEqual([]);
    expect(prerequisitesToComplete('?', g)).toEqual([]);
  });
});

test('reasonText', () => {
  expect(reasonText({ kind: 'quest', taskId: 'A', name: '숨겨진 화물', need: 'complete' })).toBe('선행: 숨겨진 화물');
  expect(reasonText({ kind: 'level', need: 15 })).toBe('레벨 15');
  expect(reasonText({ kind: 'loyalty', trader: '프라퍼', need: 2 })).toBe('프라퍼 LL2');
  expect(reasonText({ kind: 'faction', need: 'BEAR' })).toBe('BEAR 전용');
});
