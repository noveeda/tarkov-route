// tests/scripts/tt-proxy.test.ts — TarkovTracker API 중계(개발 서버 전용)
import { TT_API_ORIGIN, TT_USER_AGENT, ttBypass, ttProxy, ttRewrite } from '../../scripts/tt-proxy';

test('/tt-api 앞부분을 떼고 api.tarkovtracker.org로 보낸다', () => {
  expect(ttRewrite('/tt-api/progress')).toBe('/progress');
  expect(ttRewrite('/tt-api/progress/a/b')).toBe('/progress/a/b');
  expect(ttRewrite('/tt-api')).toBe('/');
  const p = ttProxy()['/tt-api'];
  expect(p.target).toBe(TT_API_ORIGIN);
  expect(p.changeOrigin).toBe(true);
});

test('User-Agent를 붙인다', () => {
  expect(ttProxy()['/tt-api'].headers).toEqual({ 'User-Agent': TT_USER_AGENT });
  expect(TT_USER_AGENT).toMatch(/^tarkov-route\/.+ \(personal quest-route tool\)$/);
});

test('읽기(GET)만 넘기고 쓰기(POST 등)는 막는다', () => {
  expect(ttBypass({ method: 'GET' })).toBeUndefined();
  expect(ttBypass({ method: 'POST' })).toBe(false);
  expect(ttBypass({ method: 'PUT' })).toBe(false);
  expect(ttProxy()['/tt-api'].bypass).toBe(ttBypass);
});
