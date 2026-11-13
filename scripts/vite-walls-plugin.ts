import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { emptyWalls, parseWalls, serializeWalls } from '../src/engine/walls.ts';
import { RESORT_WALLS_PATH } from '../src/maps/shoreline-resort.ts';

// ?edit=walls 벽·문 편집 도구의 저장 통로. 개발 서버(vite)에서만 붙고 프로덕션 빌드에는 들어가지 않는다.
// GET /__resort-walls: 지금 파일. POST /__resort-walls: 본문(JSON)을 검사해 src/maps/shoreline-resort-walls.json에 쓴다.
// 지상 외벽·출입구(스트리트)는 같은 플러그인을 맵별 주소(groundWallsEndpoint)와 그 맵의 벽 파일로 하나 더 붙인다(vite.config.ts).
export const WALLS_ENDPOINT = '/__resort-walls';

// 형식을 검사하고(틀리면 throw) 파일 형식(한 줄에 선분 하나)으로 바꾼다.
export function normalizeWallsBody(body: string): string {
  return serializeWalls(parseWalls(body));
}

export function wallsDevPlugin(path = RESORT_WALLS_PATH, endpoint = WALLS_ENDPOINT): Plugin {
  return {
    name: endpoint === WALLS_ENDPOINT ? 'resort-walls-dev' : `walls-dev:${endpoint}`,
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(endpoint, (req, res) => {
        const reply = (status: number, body: string) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(body);
        };
        if (req.method === 'GET') {
          reply(200, existsSync(path) ? readFileSync(path, 'utf8') : serializeWalls(emptyWalls()));
          return;
        }
        if (req.method !== 'POST') {
          reply(405, JSON.stringify({ ok: false, message: 'GET 또는 POST만 됩니다' }));
          return;
        }
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (chunk: string) => (body += chunk));
        req.on('end', () => {
          try {
            writeFileSync(path, normalizeWallsBody(body));
            reply(200, JSON.stringify({ ok: true }));
          } catch (err) {
            reply(400, JSON.stringify({ ok: false, message: err instanceof Error ? err.message : String(err) }));
          }
        });
      });
    },
    // 저장할 때마다 화면이 새로 고쳐지면 편집 상태(고른 층 등)가 날아가므로 이 파일의 HMR은 막는다.
    handleHotUpdate(ctx) {
      if (ctx.file.replace(/\\/g, '/').endsWith(path)) return [];
    },
  };
}
