import type { ProxyOptions } from 'vite';

// TarkovTracker API 중계(개발 서버 전용). API의 CORS가 tarkovtracker.org만 허용해서 브라우저가 직접 부를 수 없다.
// /tt-api/progress → https://api.tarkovtracker.org/progress. Authorization·If-None-Match는 그대로 넘어가고
// 응답의 ETag·Retry-After·X-RateLimit-* 헤더도 그대로 돌아온다(http-proxy 기본 동작).
// 요청 헤더를 로그에 찍지 않는다(토큰이 들어 있다).
export const TT_PROXY_PREFIX = '/tt-api';
export const TT_API_ORIGIN = 'https://api.tarkovtracker.org';
// 서버가 User-Agent를 요구한다. 중계가 브라우저 값 대신 이 도구를 밝히는 값을 붙인다.
export const TT_USER_AGENT = 'tarkov-route/0.0 (personal quest-route tool)';

export function ttRewrite(path: string): string {
  return path.startsWith(TT_PROXY_PREFIX) ? path.slice(TT_PROXY_PREFIX.length) || '/' : path;
}

export function ttBypass(req: { method?: string }): false | undefined {
  return req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? undefined : false;
}

export function ttProxy(): Record<string, ProxyOptions> {
  return {
    [TT_PROXY_PREFIX]: {
      target: TT_API_ORIGIN,
      changeOrigin: true,
      rewrite: ttRewrite,
      headers: { 'User-Agent': TT_USER_AGENT },
      // 이 사이트는 가져오기만 한다(쓰기는 사용자 결정으로 제외). GET 외의 요청은 넘기지 않는다(404).
      bypass: ttBypass,
      configure(proxy) {
        // 브라우저의 Origin(localhost)은 넘기지 않는다. 서버 쪽 CORS 판정과 상관없는 서버 간 요청으로 보낸다.
        proxy.on('proxyReq', (req) => {
          req.removeHeader('origin');
          req.removeHeader('referer');
          req.removeHeader('cookie');
        });
        // 오류는 상태만 남긴다(헤더·토큰 없이).
        proxy.on('error', (err, _req, res) => {
          console.warn(`[tt-api] 중계 실패: ${err.message}`);
          if ('writeHead' in res && !res.headersSent) {
            res.writeHead(502, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'proxy' }));
          }
        });
      },
    },
  };
}
