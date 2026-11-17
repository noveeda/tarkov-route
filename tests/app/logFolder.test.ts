// tests/app/logFolder.test.ts — 로그 폴더 훑기·이어 읽기(가짜 폴더 핸들, 가짜 로그 줄)
import { EMPTY_LOG_DATA, isSupported, readLogs, resolveLogsDir, syncLogs, type DirLike, type FileLike } from '../../src/app/logFolder';

const hex = (c: string) => c.repeat(24);
const NL = '\r\n';
const head = (t: string, rest: string, cat = 'push-notifications') => `${t}|1.0.0.0.00000|Info|${cat}|${rest}`;
const quest = (id: string, type: number, t: string, task = hex('1')) =>
  [head(t, 'Got notification | ChatMessageReceived'), ...JSON.stringify({ type: 'new_message', message: { _id: id, type, dt: 1000 + Number(t.slice(-6, -4)), text: '가짜', templateId: `${task} description` } }, null, 2).split('\n')].join(NL) + NL;
const noise = (t: string) => head(t, 'LongPollingWebSocketRequest result') + NL;
const select = (t: string, p = hex('a')) => head(t, `CompleteSelectedProfile ProfileId:${p} AccountId:1`, 'application') + NL;

type Content = { text: string; fail?: boolean };
type Log = { slices: Array<[string, number]>; getFile: string[] };

function file(name: string, c: Content, log: Log) {
  return {
    kind: 'file' as const,
    name,
    async getFile(): Promise<FileLike> {
      log.getFile.push(name);
      if (c.fail) throw new DOMException('잠김', 'NotReadableError');
      const blob = new Blob([c.text]);
      return { size: blob.size, slice: (start: number) => (log.slices.push([name, start]), blob.slice(start)) };
    },
  };
}
function dir(name: string, children: Array<ReturnType<typeof file> | DirLike>): DirLike {
  return {
    kind: 'directory',
    name,
    async *values() {
      yield* children;
    },
  };
}
const S0 = 'log_2026.01.01_1-00-00_1.0.0.0.00000';
const S1 = 'log_2026.01.02_9-00-00_1.0.0.0.00000';
const S2 = 'log_2026.01.02_10-00-00_1.0.0.0.00000';
const fname = (s: string, kind: string) => `${s.slice(4)} ${kind}_000.log`;

function setup() {
  const log: Log = { slices: [], getFile: [] };
  const s1push: Content = { text: noise('2026-01-02 09:00:01.000') + quest('m1', 10, '2026-01-02 09:00:02.000') + quest('m2', 12, '2026-01-02 09:00:03.000') };
  const s1app: Content = { text: select('2026-01-02 09:00:00.000') };
  const s2push: Content = { text: quest('m3', 10, '2026-01-02 10:00:02.000', hex('2')) };
  const s2app: Content = { text: select('2026-01-02 10:00:00.000') };
  const sessions = [
    dir(S2, [file(fname(S2, 'push-notifications'), s2push, log), file(fname(S2, 'application'), s2app, log), file(fname(S2, 'output'), { text: 'x' }, log)]),
    dir(S1, [file(fname(S1, 'push-notifications'), s1push, log), file(fname(S1, 'application'), s1app, log)]),
  ];
  const root = dir('Logs', [...sessions, dir('arena_stuff', []), dir(S0, [])]);
  return { log, root, s1push, s2push, s2app };
}

describe('isSupported (E1)', () => {
  test('showDirectoryPicker가 없으면 false', () => {
    expect(isSupported({})).toBe(false);
    expect(isSupported({ showDirectoryPicker: () => undefined })).toBe(true);
  });
});

describe('resolveLogsDir (E2)', () => {
  test('log_* 폴더가 있으면 그 폴더, build를 고르면 안의 Logs, 둘 다 아니면 null', async () => {
    const logs = dir('Logs', [dir(S1, [])]);
    expect(await resolveLogsDir(logs)).toBe(logs);
    expect(await resolveLogsDir(dir('build', [dir('Logs', [dir(S1, [])]), dir('other', [])]))).toMatchObject({ name: 'Logs' });
    expect(await resolveLogsDir(dir('Desktop', [dir('stuff', [])]))).toBeNull();
  });
});

describe('readLogs', () => {
  test('세션을 시각순으로, application·push-notifications만 읽는다. 모르는 폴더(E4)는 센다, 알림 로그 없는 세션(E5)은 건너뛴다', async () => {
    const { log, root } = setup();
    const r = await readLogs(root, EMPTY_LOG_DATA);
    expect(r.data.sessions.map((s) => s.name)).toEqual([S0, S1, S2]);
    expect(r.data.sessions[1].events.map((e) => e.id)).toEqual(['m1', 'm2']);
    expect(r.newEventIds).toEqual(['m1', 'm2', 'm3']);
    expect(r.unknownFolders).toBe(1);
    expect(log.getFile.some((n) => n.includes('output'))).toBe(false);
    expect(r.failedFiles).toBe(0);
  });

  test('이어 읽기: 늘어난 부분만 읽고(앞부분 다시 안 읽음), 닫힌 세션은 다시 열지 않는다', async () => {
    const { log, root, s2push } = setup();
    const first = await readLogs(root, EMPTY_LOG_DATA);
    const s2size = new Blob([s2push.text]).size;
    s2push.text += quest('m4', 12, '2026-01-02 10:00:05.000', hex('2'));
    log.slices.length = 0;
    log.getFile.length = 0;
    const second = await readLogs(root, first.data);
    expect(second.newEventIds).toEqual(['m4']);
    expect(log.getFile.some((n) => n.startsWith(S1.slice(4)))).toBe(false); // S1은 닫힘
    const push2 = log.slices.find(([n]) => n === fname(S2, 'push-notifications'));
    expect(push2?.[1]).toBe(s2size);
    expect(second.data.sessions[2].events.map((e) => e.id)).toEqual(['m3', 'm4']);
  });

  test('E8: 덜 써진 마지막 레코드는 다음 읽기에서 이어 붙인다(한 번만 들어감)', async () => {
    const { root, s2push } = setup();
    const rec = quest('m4', 12, '2026-01-02 10:00:05.000', hex('2'));
    s2push.text += rec.slice(0, rec.length - 10);
    const first = await readLogs(root, EMPTY_LOG_DATA);
    expect(first.newEventIds).toEqual(['m1', 'm2', 'm3']);
    s2push.text += rec.slice(rec.length - 10) + noise('2026-01-02 10:00:06.000');
    const second = await readLogs(root, first.data);
    expect(second.newEventIds).toEqual(['m4']);
    expect(second.data.sessions[2].events.map((e) => e.id)).toEqual(['m3', 'm4']);
  });

  test('E9: 파일 읽기가 실패하면 위치를 옮기지 않고 다음에 다시 읽는다', async () => {
    const { root, s2push } = setup();
    s2push.fail = true;
    const first = await readLogs(root, EMPTY_LOG_DATA);
    expect(first.failedFiles).toBe(1);
    expect(first.newEventIds).toEqual(['m1', 'm2']);
    s2push.fail = false;
    const second = await readLogs(root, first.data);
    expect(second.failedFiles).toBe(0);
    expect(second.newEventIds).toEqual(['m3']);
  });

  test('E10: 파일이 기억한 위치보다 작아지면 처음부터 다시 읽는다(중복은 지움)', async () => {
    const { root, s2push } = setup();
    const first = await readLogs(root, EMPTY_LOG_DATA);
    s2push.text = quest('n', 10, '2026-01-02 10:00:09.000', hex('3')); // 한 글자 짧다
    const second = await readLogs(root, first.data);
    expect(second.newEventIds).toEqual(['n']);
    expect(second.data.sessions[2].events.map((e) => e.id)).toEqual(['m3', 'n']);
  });

  test('진행 표시: 읽을 세션 수만큼 부른다', async () => {
    const { root } = setup();
    const calls: Array<[number, number]> = [];
    await readLogs(root, EMPTY_LOG_DATA, (done, total) => calls.push([done, total]));
    expect(calls).toEqual([[1, 3], [2, 3], [3, 3]]);
  });
});

describe('syncLogs (E3)', () => {
  test('읽기 권한이 없으면 읽지 않고 데이터도 그대로', async () => {
    const { root, log } = setup();
    const handle = Object.assign(root, { queryPermission: async () => 'prompt' as const });
    const r = await syncLogs(handle, EMPTY_LOG_DATA);
    expect(r.status).toBe('permission');
    expect(r.data).toBe(EMPTY_LOG_DATA);
    expect(log.getFile).toEqual([]);
  });

  test('권한이 있으면 읽는다', async () => {
    const { root } = setup();
    const handle = Object.assign(root, { queryPermission: async () => 'granted' as const });
    const r = await syncLogs(handle, EMPTY_LOG_DATA);
    expect(r.status === 'ok' && r.newEventIds).toHaveLength(3);
  });
});
