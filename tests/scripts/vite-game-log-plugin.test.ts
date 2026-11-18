// tests/scripts/vite-game-log-plugin.test.ts — 로그 위치 자동 탐지(순수 함수)와 읽기 전용 통로(임시 폴더의 가짜 로그)
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createGameLogHandler,
  isLocalRequest,
  logDirCandidates,
  parseLibraryVdf,
  parseRegValue,
  pickLogsDir,
  resolveLogFile,
  shortDir,
  type LogDirCandidate,
} from '../../scripts/vite-game-log-plugin';

const VDF = String.raw`"libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
		"label"		""
		"apps"
		{
			"228980"		"1"
		}
	}
	"1"
	{
		"path"		"D:\\SteamLibrary"
		"label"		""
	}
}`;

describe('parseLibraryVdf', () => {
  test('라이브러리 path 값을 순서대로, 역슬래시 이스케이프를 풀어 돌려준다', () => {
    expect(parseLibraryVdf(VDF)).toEqual([String.raw`C:\Program Files (x86)\Steam`, String.raw`D:\SteamLibrary`]);
    expect(parseLibraryVdf('엉뚱한 글')).toEqual([]);
  });
});

describe('parseRegValue', () => {
  test('reg query 출력에서 값 하나를 꺼낸다(공백 있는 경로 포함)', () => {
    const out = String.raw`
HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\EscapeFromTarkov
    InstallLocation    REG_SZ    E:\Battlestate Games\EFT (live)
`;
    expect(parseRegValue(out, 'InstallLocation')).toBe(String.raw`E:\Battlestate Games\EFT (live)`);
    expect(parseRegValue(out, 'SteamPath')).toBeUndefined();
    expect(parseRegValue('', 'InstallLocation')).toBeUndefined();
  });
});

describe('logDirCandidates (우선순위)', () => {
  const STEAM_LOGS = String.raw`steamapps\common\Escape from Tarkov\build\Logs`;
  test('.env → Steam 라이브러리(vdf 순서, 중복 제거) → BSG 런처 설치 위치 → 기본 경로', () => {
    const c = logDirCandidates({
      envDir: String.raw`X:\MyLogs`,
      steamRoots: [String.raw`C:\Program Files (x86)\Steam`, String.raw`c:/program files (x86)/steam`],
      libraryVdfs: [VDF],
      bsgInstall: String.raw`E:\EFT`,
    });
    expect(c).toEqual([
      { source: 'env', dir: String.raw`X:\MyLogs` },
      { source: 'steam', dir: 'C:\\Program Files (x86)\\Steam\\' + STEAM_LOGS },
      { source: 'steam', dir: 'D:\\SteamLibrary\\' + STEAM_LOGS },
      { source: 'bsg', dir: String.raw`E:\EFT\Logs` },
      { source: 'bsg', dir: String.raw`E:\EFT\build\Logs` },
      { source: 'default', dir: String.raw`C:\Battlestate Games\Escape from Tarkov\Logs` },
    ]);
  });
  test('아무것도 없으면 기본 경로만', () => {
    expect(logDirCandidates({ steamRoots: [], libraryVdfs: [] })).toEqual([{ source: 'default', dir: String.raw`C:\Battlestate Games\Escape from Tarkov\Logs` }]);
  });
});

describe('pickLogsDir', () => {
  test('log_* 폴더가 있는 첫 위치를 쓴다', () => {
    const c: LogDirCandidate[] = [
      { source: 'env', dir: 'a' },
      { source: 'steam', dir: 'b' },
      { source: 'default', dir: 'c' },
    ];
    expect(pickLogsDir(c, (d) => d !== 'a')).toEqual({ source: 'steam', dir: 'b' });
    expect(pickLogsDir(c, () => false)).toBeNull();
  });
});

describe('shortDir', () => {
  test('경로 마지막 두 단계만', () => {
    expect(shortDir(String.raw`C:\Program Files (x86)\Steam\steamapps\common\Escape from Tarkov\build\Logs`)).toBe(String.raw`…\build\Logs`);
    expect(shortDir('/home/u/Logs/')).toBe(String.raw`…\u\Logs`);
  });
});

describe('isLocalRequest', () => {
  test('Host가 localhost일 때만, 다른 사이트(Origin)에서 온 요청은 거부', () => {
    expect(isLocalRequest({ host: 'localhost:5187' })).toBe(true);
    expect(isLocalRequest({ host: '127.0.0.1:5187' })).toBe(true);
    expect(isLocalRequest({ host: '[::1]:5187' })).toBe(true);
    expect(isLocalRequest({ host: 'evil.example:5187' })).toBe(false);
    expect(isLocalRequest({})).toBe(false);
    expect(isLocalRequest({ host: 'localhost:5187', origin: 'http://localhost:5187' })).toBe(true);
    expect(isLocalRequest({ host: 'localhost:5187', origin: 'https://evil.example' })).toBe(false);
  });
});

// 임시 폴더에 가짜 로그: Logs/<세션>/{push-notifications, application, output}, Logs 밖에 secret.txt
const S1 = 'log_2026.01.02_9-00-00_1.0.0.0.00000';
const PUSH = `${S1.slice(4)} push-notifications_000.log`;
const APP = `${S1.slice(4)} application_000.log`;
let tmp: string;
let logs: string;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'glp-'));
  logs = join(tmp, 'Logs');
  mkdirSync(join(logs, S1), { recursive: true });
  writeFileSync(join(logs, S1, PUSH), 'abcdef가나\n');
  writeFileSync(join(logs, S1, APP), 'app\n');
  writeFileSync(join(logs, S1, `${S1.slice(4)} output_000.log`), 'x');
  mkdirSync(join(logs, 'not-a-session'));
  writeFileSync(join(tmp, 'secret.txt'), 'secret');
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe('resolveLogFile (경로 밖 접근 거부)', () => {
  test('세션 이름 형식·두 종류 파일 이름만, 그 안의 실제 파일만', () => {
    expect(resolveLogFile(logs, S1, PUSH)).toBe(join(logs, S1, PUSH));
    expect(resolveLogFile(logs, S1, APP)).toBe(join(logs, S1, APP));
    expect(resolveLogFile(logs, S1, `${S1.slice(4)} output_000.log`)).toBeNull();
    expect(resolveLogFile(logs, '..', 'secret.txt')).toBeNull();
    expect(resolveLogFile(logs, S1, `..\\..\\${PUSH}`)).toBeNull();
    expect(resolveLogFile(logs, S1, `../${PUSH}`)).toBeNull();
    expect(resolveLogFile(logs, join(tmp, S1), PUSH)).toBeNull(); // 절대 경로
    expect(resolveLogFile(logs, `${S1}\\..\\${S1}`, PUSH)).toBeNull();
    expect(resolveLogFile(logs, 'not-a-session', PUSH)).toBeNull();
    expect(resolveLogFile(logs, S1, `missing push-notifications_000.log`)).toBeNull();
  });

  test('연결 고리(junction)로 Logs 밖을 가리키는 세션 폴더는 거부', () => {
    const outside = join(tmp, 'outside');
    const S2 = 'log_2026.01.03_9-00-00_1.0.0.0.00000';
    mkdirSync(outside);
    writeFileSync(join(outside, `${S2.slice(4)} push-notifications_000.log`), 'x\n');
    symlinkSync(outside, join(logs, S2), 'junction');
    expect(resolveLogFile(logs, S2, `${S2.slice(4)} push-notifications_000.log`)).toBeNull();
  });
});

type Res = { statusCode: number; headers: Record<string, string>; body: Buffer };
function call(handler: ReturnType<typeof createGameLogHandler>, url: string, headers: Record<string, string> = { host: 'localhost:5187' }, method = 'GET') {
  return new Promise<Res>((resolve) => {
    const res = {
      statusCode: 200,
      headers: {} as Record<string, string>,
      setHeader(k: string, v: string) {
        this.headers[k.toLowerCase()] = v;
      },
      end(b?: string | Buffer) {
        resolve({ statusCode: this.statusCode, headers: this.headers, body: Buffer.from(b ?? '') });
      },
    };
    handler({ method, url, headers } as never, res as never, () => resolve({ statusCode: 404, headers: {}, body: Buffer.from('next') }));
  });
}
const json = (r: Res) => JSON.parse(r.body.toString('utf8'));

describe('createGameLogHandler (읽기 전용 통로)', () => {
  const handler = () => createGameLogHandler({ detect: () => ({ source: 'steam', dir: logs }) });

  test('GET /status: 찾았는지, 경로 마지막 두 단계, 세션 수', async () => {
    const r = await call(handler(), '/status');
    expect(r.statusCode).toBe(200);
    expect(json(r)).toEqual({ found: true, source: 'steam', dir: `…\\${tmp.split(/[\\/]/).pop()}\\Logs`, sessions: 1 });
  });

  test('못 찾으면 found:false', async () => {
    const r = await call(createGameLogHandler({ detect: () => null }), '/status');
    expect(json(r)).toEqual({ found: false });
  });

  test('GET /sessions: 세션 이름과 두 종류 파일의 이름·크기만, 모르는 폴더는 개수만', async () => {
    const r = await call(handler(), '/sessions');
    expect(json(r)).toEqual({
      sessions: [{ name: S1, files: expect.arrayContaining([{ name: PUSH, size: 13 }, { name: APP, size: 4 }]) }],
      unknownFolders: 1,
    });
    expect(json(r).sessions[0].files).toHaveLength(2);
  });

  test('GET /file: offset부터 끝까지(바이트), 범위를 넘으면 빈 본문', async () => {
    const q = (o: number) => `/file?session=${encodeURIComponent(S1)}&name=${encodeURIComponent(PUSH)}&offset=${o}`;
    expect((await call(handler(), q(0))).body.toString('utf8')).toBe('abcdef가나\n');
    expect((await call(handler(), q(6))).body.toString('utf8')).toBe('가나\n');
    expect((await call(handler(), q(99))).body.length).toBe(0);
    expect((await call(handler(), q(-1))).statusCode).toBe(400);
    expect((await call(handler(), `/file?session=${S1}&name=${encodeURIComponent(PUSH)}&offset=x`)).statusCode).toBe(400);
  });

  test('밖으로 나가는 경로·다른 파일 이름은 400', async () => {
    for (const [s, n] of [
      ['..', 'secret.txt'],
      [S1, '../../secret.txt'],
      [S1, `${S1.slice(4)} output_000.log`],
      [join(tmp, S1), PUSH],
    ]) {
      const r = await call(handler(), `/file?session=${encodeURIComponent(s)}&name=${encodeURIComponent(n)}&offset=0`);
      expect(r.statusCode).toBe(400);
      expect(r.body.toString('utf8')).not.toContain('secret');
    }
  });

  test('localhost가 아니면 403, GET 외는 405, 모르는 통로는 404', async () => {
    expect((await call(handler(), '/status', { host: 'evil.example' })).statusCode).toBe(403);
    expect((await call(handler(), '/status', { host: 'localhost', origin: 'https://evil.example' })).statusCode).toBe(403);
    expect((await call(handler(), '/status', undefined, 'POST')).statusCode).toBe(405);
    expect((await call(handler(), '/nope')).statusCode).toBe(404);
  });

  test('브라우저가 넘긴 경로(dir)는 log_* 폴더가 있는 절대 경로일 때만 쓴다', async () => {
    const none = createGameLogHandler({ detect: () => null });
    expect(json(await call(none, `/status?dir=${encodeURIComponent(logs)}`))).toMatchObject({ found: true, source: 'manual', sessions: 1 });
    expect(json(await call(none, `/status?dir=${encodeURIComponent(tmp)}`))).toEqual({ found: false });
    expect(json(await call(none, `/status?dir=Logs`))).toEqual({ found: false });
    const f = await call(none, `/file?dir=${encodeURIComponent(logs)}&session=${encodeURIComponent(S1)}&name=${encodeURIComponent(APP)}&offset=0`);
    expect(f.body.toString('utf8')).toBe('app\n');
    // dir로 Logs 밖 파일을 가리켜도 같은 검사
    const bad = await call(none, `/file?dir=${encodeURIComponent(tmp)}&session=Logs&name=secret.txt&offset=0`);
    expect(bad.statusCode).toBe(404);
  });
});
