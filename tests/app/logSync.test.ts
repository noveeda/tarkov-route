// tests/app/logSync.test.ts — 게임 로그 상태 → 우리 진행 기록 합치기
import type { LogQuestState } from '../../src/app/gameLog';
import {
  applyLogDiff,
  chooseConnection,
  connectionId,
  diffLogState,
  EMPTY_LOG_SETTINGS,
  hasLogChanges,
  loadLogSettings,
  logIssueLines,
  logPreviewLines,
  profileLabel,
  sinceText,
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

describe('화면 문구(숫자·앞 4자만)', () => {
  test('profileLabel: 프로필 id는 앞 4자, 모드, 마지막 기록 날짜, 이벤트 수', () => {
    const lastDt = Date.UTC(2026, 0, 2, 3) / 1000;
    const label = profileLabel({ key: 'abcd' + 'e'.repeat(20), mode: 'pve', events: 12, lastDt });
    expect(label).toMatch(/^abcd · PvE · 마지막 \d{4}-\d{2}-\d{2} · 이벤트 12$/);
    expect(label).not.toContain('abcde');
    expect(profileLabel({ key: 'x'.repeat(24), mode: '?', events: 0, lastDt: 0 })).toBe('xxxx · 모드 ? · 기록 없음');
  });

  test('sinceText: 고른 날짜·전체·와이프 추정·추정 없음', () => {
    expect(sinceText(undefined, undefined)).toBe('전체 기록 (와이프 흔적 없음)');
    expect(sinceText(0, 1000)).toBe('전체 기록');
    expect(sinceText(undefined, Date.UTC(2026, 0, 2, 3) / 1000)).toMatch(/^\d{4}-\d{2}-\d{2} 이후 \(와이프 추정\)$/);
    expect(sinceText(Date.UTC(2026, 0, 2, 3) / 1000, 5)).toMatch(/^\d{4}-\d{2}-\d{2} 이후$/);
  });

  test('logIssueLines: 오류 분류 표 E4·E6·E7·E9·E11 문구, 0이면 안 보임', () => {
    expect(logIssueLines({ unattributed: 0, skipped: 0, badTemplate: 0, unknownFolders: 0, failedFiles: 0 })).toEqual([]);
    expect(logIssueLines({ unattributed: 3, skipped: 2, badTemplate: 1, unknownFolders: 4, failedFiles: 5 })).toEqual([
      '프로필 판정 불가 이벤트 3개 (반영 안 함)',
      '읽지 못한 알림 2개',
      '형식이 다른 퀘스트 알림 1개',
      '모르는 폴더 4개 (건너뜀)',
      '읽기 재시도 중 (파일 5개)',
    ]);
  });
});

describe('chooseConnection (자동 연결 / 대체 화면)', () => {
  const base = { server: null, folderName: undefined, off: false, pickSupported: true } as const;
  test('서버 확인 전에는 찾는 중', () => {
    expect(chooseConnection(base)).toEqual({ kind: 'checking' });
  });
  test('서버가 찾았으면 자동 연결(원천 A) — 저장한 폴더가 있어도 A가 먼저', () => {
    const server = { kind: 'found', dir: '…/build/Logs', sessions: 3 } as const;
    expect(chooseConnection({ ...base, server })).toEqual({ kind: 'server', dir: '…/build/Logs', sessions: 3 });
    expect(chooseConnection({ ...base, server, folderName: 'Logs' })).toMatchObject({ kind: 'server' });
  });
  test('서버가 못 찾으면: 저장한 폴더(원천 B)가 있으면 그것, 없으면 대체 화면(경로 입력 + 폴더 직접 고르기)', () => {
    const server = { kind: 'notFound' } as const;
    expect(chooseConnection({ ...base, server, folderName: 'Logs' })).toEqual({ kind: 'folder', name: 'Logs' });
    expect(chooseConnection({ ...base, server })).toEqual({ kind: 'missing', canInput: true, canPick: true });
  });
  test('통로가 없으면(프로덕션·서버 꺼짐) 경로 입력은 숨기고 폴더 고르기만, 그것도 없으면 둘 다 없음', () => {
    const server = { kind: 'unavailable' } as const;
    expect(chooseConnection({ ...base, server })).toEqual({ kind: 'missing', canInput: false, canPick: true });
    expect(chooseConnection({ ...base, server, pickSupported: false })).toEqual({ kind: 'missing', canInput: false, canPick: false });
  });
  test('사용자가 끊었으면 자동으로 다시 붙지 않는다', () => {
    expect(chooseConnection({ ...base, off: true, server: { kind: 'found', dir: 'x', sessions: 1 } })).toEqual({ kind: 'off' });
  });
  test('connectionId: 원천과 위치가 바뀌면 읽은 기록을 새로 시작한다', () => {
    expect(connectionId({ kind: 'server', dir: '…/build/Logs', sessions: 1 }, 'C:/x/Logs')).toBe('server:C:/x/Logs');
    expect(connectionId({ kind: 'server', dir: '…/build/Logs', sessions: 1 }, undefined)).toBe('server:auto');
    expect(connectionId({ kind: 'folder', name: 'Logs' }, undefined)).toBe('folder:Logs');
    expect(connectionId({ kind: 'checking' }, undefined)).toBeUndefined();
  });
});

describe('LogSettings 자동 연결 항목', () => {
  test('logsDir·off·connectedTo를 저장·복원한다', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveLogSettings(s, { autoRead: true, logsDir: 'D:/Logs', off: true, connectedTo: 'server:auto' });
    expect(loadLogSettings(s)).toEqual({ autoRead: true, logsDir: 'D:/Logs', off: true, connectedTo: 'server:auto' });
  });
});
