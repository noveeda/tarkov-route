import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, fstatSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isAbsolute, join, sep, win32 } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { parseSessionName } from '../src/app/gameLog.ts';

// 게임 로그 자동 연결 통로(개발 서버 전용, 프로덕션 빌드에 들어가지 않는다). 캔버스: docs/canvases/game-log-sync.md
// 로그 위치를 찾아(.env EFT_LOGS_DIR → Steam 라이브러리 → BSG 런처 설치 위치 → 기본 경로) 두 종류 파일만 읽기 전용으로 넘긴다.
//   GET /game-log/status    찾았는지, 경로 마지막 두 단계, 세션 수
//   GET /game-log/sessions  세션 폴더 이름과 그 안 push-notifications·application 파일의 이름·크기
//   GET /game-log/file?session=…&name=…&offset=N  그 파일의 offset(바이트)부터 끝까지
// 모든 통로는 ?dir=<경로>(브라우저에 저장한 직접 입력 경로)를 받을 수 있다 — log_* 폴더가 있는 절대 경로일 때만 쓴다.
// 로그 내용을 서버 콘솔에 찍지 않는다.
export const GAME_LOG_ENDPOINT = '/game-log';

export type LogDirSource = 'env' | 'manual' | 'steam' | 'bsg' | 'default';
export type LogDirCandidate = { source: LogDirSource; dir: string };

const STEAM_DEFAULT = String.raw`C:\Program Files (x86)\Steam`;
const STEAM_LOGS = String.raw`steamapps\common\Escape from Tarkov\build\Logs`;
const BSG_DEFAULT = String.raw`C:\Battlestate Games\Escape from Tarkov\Logs`;
const BSG_UNINSTALL_KEY = String.raw`HKLM\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\EscapeFromTarkov`;

// libraryfolders.vdf의 "path" 값들(역슬래시 이스케이프 풂)
export function parseLibraryVdf(text: string): string[] {
  return [...text.matchAll(/"path"\s+"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
}

// `reg query <키> /v <이름>` 출력에서 값
export function parseRegValue(output: string, name: string): string | undefined {
  for (const line of output.split(/\r?\n/)) {
    const m = line.match(/^\s+(\S+)\s+REG_(?:EXPAND_)?SZ\s+(.*?)\s*$/);
    if (m && m[1].toLowerCase() === name.toLowerCase() && m[2]) return m[2];
  }
  return undefined;
}

export type DetectInput = { envDir?: string; steamRoots: string[]; libraryVdfs: string[]; bsgInstall?: string };

// 찾아볼 위치를 우선순위대로(같은 경로는 한 번)
export function logDirCandidates(i: DetectInput): LogDirCandidate[] {
  const out: LogDirCandidate[] = [];
  const seen = new Set<string>();
  const add = (source: LogDirSource, dir: string) => {
    const key = win32.normalize(dir).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ source, dir });
  };
  if (i.envDir) add('env', i.envDir);
  for (const lib of [...i.steamRoots, ...i.libraryVdfs.flatMap(parseLibraryVdf)]) add('steam', win32.join(lib, STEAM_LOGS));
  if (i.bsgInstall) {
    add('bsg', win32.join(i.bsgInstall, 'Logs'));
    add('bsg', win32.join(i.bsgInstall, 'build', 'Logs'));
  }
  add('default', BSG_DEFAULT);
  return out;
}

export function pickLogsDir(candidates: LogDirCandidate[], hasSessions: (dir: string) => boolean): LogDirCandidate | null {
  return candidates.find((c) => hasSessions(c.dir)) ?? null;
}

// 경로 마지막 두 단계만(화면 표시용)
export function shortDir(dir: string): string {
  return `…\\${dir.split(/[\\/]+/).filter(Boolean).slice(-2).join('\\')}`;
}

function sessionDirs(dir: string): { names: string[]; unknown: number } {
  const names: string[] = [];
  let unknown = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() && !e.isSymbolicLink()) continue;
    if (parseSessionName(e.name)) names.push(e.name);
    else unknown++;
  }
  return { names, unknown };
}

export function hasSessionFolders(dir: string): boolean {
  try {
    return isAbsolute(dir) && statSync(dir).isDirectory() && sessionDirs(dir).names.length > 0;
  } catch {
    return false;
  }
}

const LOG_FILE = /^[^\\/:*?"<>|]+ (?:application|push-notifications)_\d+\.log$/;
const isSessionName = (s: string) => !/[\\/:]/.test(s) && !s.includes('..') && parseSessionName(s) !== null;
const isLogFileName = (s: string) => !s.includes('..') && LOG_FILE.test(s);

// root 안 <세션>/<파일>의 실제 경로. 이름 형식이 틀리거나, 없거나, 실제 위치(연결 고리 풀어서)가 root 밖이면 null.
export function resolveLogFile(root: string, session: string, name: string): string | null {
  if (!isSessionName(session) || !isLogFileName(name)) return null;
  try {
    const realRoot = realpathSync(root);
    const p = join(root, session, name);
    const real = realpathSync(p);
    if (!real.toLowerCase().startsWith((realRoot + sep).toLowerCase())) return null;
    if (!statSync(real).isFile()) return null;
    return p;
  } catch {
    return null;
  }
}

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
function hostnameOf(host: string): string {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return '';
  }
}

// Host가 localhost이고, Origin이 있으면 그것도 localhost일 때만
export function isLocalRequest(headers: { host?: string; origin?: string }): boolean {
  if (!headers.host || !LOCAL.has(hostnameOf(headers.host))) return false;
  if (headers.origin === undefined) return true;
  try {
    return LOCAL.has(new URL(headers.origin).hostname);
  } catch {
    return false;
  }
}

function readFrom(path: string, offset: number): Buffer {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    if (offset >= size) return Buffer.alloc(0);
    const buf = Buffer.alloc(size - offset);
    let got = 0;
    while (got < buf.length) {
      const n = readSync(fd, buf, got, buf.length - got, offset + got);
      if (n === 0) break;
      got += n;
    }
    return buf.subarray(0, got);
  } finally {
    closeSync(fd);
  }
}

type Next = () => void;

export function createGameLogHandler(opts: { detect: () => LogDirCandidate | null }) {
  let detected: LogDirCandidate | null | undefined;
  // 찾은 위치는 기억하고, 못 찾았거나 사라졌으면 다시 찾는다.
  const root = (dir: string | null): LogDirCandidate | null => {
    if (dir !== null) return hasSessionFolders(dir) ? { source: 'manual', dir } : null;
    if (!detected || !hasSessionFolders(detected.dir)) detected = opts.detect();
    return detected;
  };

  return (req: IncomingMessage, res: ServerResponse, next: Next) => {
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify(body));
    };
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = url.pathname.replace(/\/+$/, '');
    if (!['/status', '/sessions', '/file'].includes(route)) return next();
    if (!isLocalRequest(req.headers as { host?: string; origin?: string })) return send(403, { error: 'localhost only' });
    if (req.method !== 'GET') return send(405, { error: 'GET only' });

    const r = root(url.searchParams.get('dir'));
    if (route === '/status') {
      if (!r) return send(200, { found: false });
      return send(200, { found: true, source: r.source, dir: shortDir(r.dir), sessions: sessionDirs(r.dir).names.length });
    }
    if (!r) return send(404, { found: false });
    try {
      if (route === '/sessions') {
        const { names, unknown } = sessionDirs(r.dir);
        const sessions = names.map((name) => ({
          name,
          files: readdirSync(join(r.dir, name))
            .filter(isLogFileName)
            .flatMap((f) => {
              const p = resolveLogFile(r.dir, name, f);
              return p ? [{ name: f, size: statSync(p).size }] : [];
            }),
        }));
        return send(200, { sessions, unknownFolders: unknown });
      }
      const offset = Number(url.searchParams.get('offset') ?? '0');
      if (!Number.isSafeInteger(offset) || offset < 0) return send(400, { error: 'offset' });
      const p = resolveLogFile(r.dir, url.searchParams.get('session') ?? '', url.searchParams.get('name') ?? '');
      if (!p) return send(400, { error: 'path' });
      res.statusCode = 200;
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(readFrom(p, offset));
    } catch {
      send(500, { error: 'read' });
    }
  };
}

function regQuery(key: string, name: string): string | undefined {
  try {
    return parseRegValue(execFileSync('reg', ['query', key, '/v', name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }), name);
  } catch {
    return undefined;
  }
}

// 이 PC에서 찾아볼 위치(레지스트리·vdf). Windows가 아니면 .env와 기본 경로만.
export function gatherDetectInput(envDir: string | undefined): DetectInput {
  if (process.platform !== 'win32') return { envDir, steamRoots: [], libraryVdfs: [] };
  const steamRoots = [regQuery(String.raw`HKCU\Software\Valve\Steam`, 'SteamPath'), regQuery(String.raw`HKLM\SOFTWARE\WOW6432Node\Valve\Steam`, 'InstallPath'), STEAM_DEFAULT].filter(
    (p): p is string => !!p,
  );
  const libraryVdfs = steamRoots.flatMap((r) => {
    const vdf = win32.join(r, 'steamapps', 'libraryfolders.vdf');
    try {
      return existsSync(vdf) ? [readFileSync(vdf, 'utf8')] : [];
    } catch {
      return [];
    }
  });
  return { envDir, steamRoots, libraryVdfs, bsgInstall: regQuery(BSG_UNINSTALL_KEY, 'InstallLocation') };
}

export function gameLogDevPlugin(): Plugin {
  let envDir: string | undefined;
  return {
    name: 'game-log-dev',
    apply: 'serve',
    configResolved(config) {
      envDir = loadEnv(config.mode, config.envDir || config.root, '').EFT_LOGS_DIR || undefined;
    },
    configureServer(server) {
      const handler = createGameLogHandler({ detect: () => pickLogsDir(logDirCandidates(gatherDetectInput(envDir)), hasSessionFolders) });
      server.middlewares.use(GAME_LOG_ENDPOINT, handler);
    },
  };
}
