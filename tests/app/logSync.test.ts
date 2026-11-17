// tests/app/logSync.test.ts — 게임 로그 상태 → 우리 진행 기록 합치기
import type { LogQuestState } from '../../src/app/gameLog';
import {
  applyLogDiff,
  diffLogState,
  EMPTY_LOG_SETTINGS,
  hasLogChanges,
  loadLogSettings,
  logPreviewLines,
  logToastText,
  onlyTouched,
  saveLogSettings,
} from '../../src/app/logSync';
import type { Progress } from '../../src/app/state';
import type { TaskGraph, TaskNode } from '../../src/data/types';

const node = (id: string): TaskNode => ({
  id, name: id, trader: '프라퍼', traderId: 'P', minPlayerLevel: 1, faction: 'Any', kappa: false, maps: [],
  requires: [], failedBy: [], loyalty: [],
});
const graph: TaskGraph = { builtAt: '', tasks: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => [id, node(id)])) };

const ours: Progress = {
  doneObjectiveIds: ['o1'],
  completedTaskIds: ['a', 'b'],
  acceptedTaskIds: ['c', 'd'],
  failedTaskIds: ['e'],
  profile: { level: 10 },
};

describe('diffLogState / applyLogDiff', () => {
  const state: LogQuestState = new Map([
    ['a', 'completed'], // 그대로
    ['b', 'accepted'], // 완료 → 진행 중(와이프 뒤·재시작, E18)
    ['c', 'completed'], // 진행 중 → 완료
    ['e', 'accepted'], // 실패 → 진행 중(재시작)
    ['f', 'failed'], // 새 실패
    ['g', 'accepted'], // 새 진행 중
    ['daily1', 'completed'], // 그래프 밖(E12)
  ]);
  const diff = diffLogState(ours, state, graph);

  test('바뀌는 퀘스트만 고른다. 그래프 밖은 개수만, 완료에서 풀리는 수를 센다', () => {
    expect(diff.toAccepted.sort()).toEqual(['b', 'e', 'g']);
    expect(diff.toCompleted).toEqual(['c']);
    expect(diff.toFailed).toEqual(['f']);
    expect(diff.reopened).toBe(1);
    expect(diff.unknownIds).toBe(1);
  });

  test('합치기: 로그에 나온 퀘스트는 마지막 상태로, 우리에만 있는 기록(d 진행 중)은 그대로', () => {
    const next = applyLogDiff(ours, diff);
    expect(next.completedTaskIds.sort()).toEqual(['a', 'c']);
    expect(next.acceptedTaskIds.sort()).toEqual(['b', 'd', 'e', 'g']);
    expect(next.failedTaskIds.sort()).toEqual(['f']);
    expect(next.doneObjectiveIds).toEqual(['o1']);
    expect(next.profile).toEqual({ level: 10 });
  });

  test('실패 → 완료·진행 중에서 뺀다', () => {
    const d = diffLogState(ours, new Map([['a', 'failed'], ['d', 'failed']]), graph);
    const next = applyLogDiff(ours, d);
    expect(next.failedTaskIds.sort()).toEqual(['a', 'd', 'e']);
    expect(next.completedTaskIds).toEqual(['b']);
    expect(next.acceptedTaskIds).toEqual(['c']);
    expect(d.reopened).toBe(1);
  });

  test('바뀌는 것이 없으면 hasLogChanges false, 알림 문구 없음', () => {
    const d = diffLogState(ours, new Map([['a', 'completed'], ['c', 'accepted'], ['e', 'failed']]), graph);
    expect(hasLogChanges(d)).toBe(false);
    expect(logToastText(d)).toBeNull();
  });

  test('미리보기 문구와 작은 알림 문구(숫자만)', () => {
    expect(logPreviewLines(diff)).toEqual([
      '진행 중 +3',
      '완료 +1',
      '실패 +1',
      '완료에서 풀림 1 (재시작·와이프 뒤)',
      '우리 데이터에 없는 퀘스트 1개 (일일·주간 등, 무시)',
    ]);
    expect(logToastText(diff)).toBe('로그: 받음 +3, 완료 +1, 실패 +1');
  });
});

describe('onlyTouched', () => {
  test('자동 읽기는 새 이벤트가 건드린 퀘스트만 남긴다(사용자가 손으로 바꾼 다른 퀘스트는 그대로)', () => {
    const full: LogQuestState = new Map([['a', 'completed'], ['b', 'accepted'], ['c', 'failed']]);
    expect([...onlyTouched(full, ['c', 'zzz'])]).toEqual([['c', 'failed']]);
  });
});

describe('설정 저장', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  test('없거나 깨졌으면 기본값(자동 읽기 켬), 저장한 값을 다시 읽는다', () => {
    const s = mem();
    expect(loadLogSettings(s)).toEqual(EMPTY_LOG_SETTINGS);
    expect(EMPTY_LOG_SETTINGS.autoRead).toBe(true);
    s.setItem('tarkov-route.v1.gameLog', '{broken');
    expect(loadLogSettings(s)).toEqual(EMPTY_LOG_SETTINGS);
    saveLogSettings(s, { autoRead: false, profileKey: 'x'.repeat(24), since: 1000, folderName: 'Logs', lastReadAt: '2026-01-02T00:00:00.000Z' });
    expect(loadLogSettings(s)).toEqual({ autoRead: false, profileKey: 'x'.repeat(24), since: 1000, folderName: 'Logs', lastReadAt: '2026-01-02T00:00:00.000Z' });
  });
  test('loadLogSettings(null)은 기본값', () => {
    expect(loadLogSettings(null)).toEqual(EMPTY_LOG_SETTINGS);
  });
});
