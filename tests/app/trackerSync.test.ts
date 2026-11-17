// tests/app/trackerSync.test.ts — TarkovTracker 진행 상황 차이·합치기·따르기
import type { Progress } from '../../src/app/state';
import { applyFollow, applyMerge, diffProgress, hasChanges, previewLines } from '../../src/app/trackerSync';
import type { TaskGraph, TaskNode } from '../../src/data/types';

const node = (id: string): TaskNode => ({
  id, name: id, trader: '프라퍼', traderId: 'P', minPlayerLevel: 1, faction: 'Any', kappa: false, maps: [],
  requires: [], failedBy: [], loyalty: [],
});
const graph: TaskGraph = { builtAt: '', tasks: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => [id, node(id)])) };

const ours: Progress = {
  doneObjectiveIds: ['o1'],
  completedTaskIds: ['a', 'b'],
  acceptedTaskIds: ['c', 'd', 'e'],
  failedTaskIds: [],
  profile: { level: 10, loyalty: { P: 2 } },
};
const theirs = { completed: ['b', 'c', 'pvpOnly'], failed: ['d', 'a', 'zoneOnly'], level: 23, faction: 'BEAR' as const };
const oursSets = (p: Progress) => ({ completed: new Set(p.completedTaskIds), failed: new Set(p.failedTaskIds), profile: p.profile });

describe('diffProgress', () => {
  const diff = diffProgress(oursSets(ours), theirs, graph);

  test('더할 완료, 우리에만 완료, 더할 실패(우리가 완료로 둔 것 제외), 모르는 id 개수', () => {
    expect(diff.addCompleted).toEqual(['c']);
    expect(diff.onlyOurs).toEqual(['a']);
    expect(diff.followUncompletes).toBe(1);
    expect(diff.addFailed).toEqual(['d']);
    expect(diff.unknownIds).toBe(2);
  });

  test('레벨·진영 바뀜(같으면 없음)', () => {
    expect(diff.level).toEqual({ from: 10, to: 23 });
    expect(diff.faction).toEqual({ from: undefined, to: 'BEAR' });
    const same = diffProgress({ ...oursSets(ours), profile: { level: 23, faction: 'BEAR' } }, theirs, graph);
    expect(same.level).toBeUndefined();
    expect(same.faction).toBeUndefined();
  });

  test('미리보기 문구(숫자만)', () => {
    expect(previewLines(diff)).toEqual([
      '완료 +1 (TarkovTracker에만 있음)',
      '우리에만 완료 1 (합치기는 그대로 둠)',
      '실패 +1',
      '레벨 10 → 23',
      '진영 미입력 → BEAR',
      '우리 데이터에 없는 퀘스트 2개 (무시)',
    ]);
    expect(hasChanges(diff)).toBe(true);
    const none = diffProgress(oursSets(ours), { completed: ['a', 'b'], failed: [] }, graph);
    expect(hasChanges(none)).toBe(false);
  });
});

describe('applyMerge', () => {
  const merged = applyMerge(ours, diffProgress(oursSets(ours), theirs, graph));

  test('우리만 완료한 것을 지우지 않는다(Review Focus 1)', () => {
    expect(merged.completedTaskIds).toEqual(['a', 'b', 'c']);
  });

  test('실패는 failed로만 들어가고 완료로 바꾸지 않는다', () => {
    expect(merged.failedTaskIds).toEqual(['d']);
    expect(merged.completedTaskIds).not.toContain('d');
  });

  test('진행 중에서 완료·실패된 것이 빠진다, 레벨·진영 덮어씀, 우호도·완료 목표는 그대로', () => {
    expect(merged.acceptedTaskIds).toEqual(['e']);
    expect(merged.profile).toEqual({ level: 23, faction: 'BEAR', loyalty: { P: 2 } });
    expect(merged.doneObjectiveIds).toEqual(['o1']);
  });

  test('우리 실패를 TarkovTracker가 완료로 두면 완료가 먼저', () => {
    const p = { ...ours, failedTaskIds: ['c'] };
    expect(applyMerge(p, diffProgress(oursSets(p), theirs, graph)).failedTaskIds).toEqual(['d']);
  });

  test('모르는 id는 들어가지 않는다', () => {
    expect([...merged.completedTaskIds, ...merged.failedTaskIds]).not.toContain('pvpOnly');
  });
});

describe('applyFollow', () => {
  test('완료·실패를 TarkovTracker와 같게(우리 그래프에 있는 것만)', () => {
    const f = applyFollow(ours, theirs, graph);
    expect(f.completedTaskIds).toEqual(['b', 'c']);
    expect(f.failedTaskIds).toEqual(['d', 'a']);
    expect(f.acceptedTaskIds).toEqual(['e']);
    expect(f.profile).toEqual({ level: 23, faction: 'BEAR', loyalty: { P: 2 } });
    expect(f.doneObjectiveIds).toEqual(['o1']);
  });
});

test('따르기로 풀리는 수는 applyFollow 결과와 같다(그래프에 없는 우리 완료 포함)', () => {
  const p: Progress = { ...ours, completedTaskIds: ['a', 'b', 'gone'] };
  const d = diffProgress(oursSets(p), theirs, graph);
  const after = new Set(applyFollow(p, theirs, graph).completedTaskIds);
  expect(d.followUncompletes).toBe(p.completedTaskIds.filter((id) => !after.has(id)).length);
  expect(d.followUncompletes).toBe(2);
});
