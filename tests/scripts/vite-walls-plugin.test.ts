// tests/scripts/vite-walls-plugin.test.ts — ?edit=walls 저장 플러그인(개발 서버 전용)
import { normalizeWallsBody, wallsDevPlugin } from '../../scripts/vite-walls-plugin';
import { emptyWalls, serializeWalls } from '../../src/engine/walls';
import { groundWallsEndpoint } from '../../src/maps/route-maps';

test('개발 서버에서만 쓰인다(프로덕션 빌드에는 들어가지 않음)', () => {
  expect(wallsDevPlugin().apply).toBe('serve');
});
test('저장 본문은 검사한 뒤 파일 형식(한 줄에 선분 하나)으로 바꾼다', () => {
  const w = emptyWalls();
  w.floors['3'].walls = [{ a: { sx: 1.234, sy: 2 }, b: { sx: 3, sy: 4 } }];
  const text = normalizeWallsBody(JSON.stringify(w));
  expect(text).toBe(serializeWalls({ ...w, floors: { ...w.floors, 3: { ...w.floors['3'], walls: [{ a: { sx: 1.23, sy: 2 }, b: { sx: 3, sy: 4 } }] } } }));
  expect(() => normalizeWallsBody('{"version":1,"floors":{"2":{"status":"done"}}}')).toThrow(/status/);
});
test('지상 벽 파일(스트리트)은 맵별 주소로 붙고, 리조트는 원래 주소 그대로', () => {
  const used: string[] = [];
  const server = { middlewares: { use: (path: string) => used.push(path) } };
  const hook = (p: ReturnType<typeof wallsDevPlugin>) => (p.configureServer as (s: unknown) => void)(server);
  hook(wallsDevPlugin());
  hook(wallsDevPlugin('src/maps/streets-of-tarkov-walls.json', groundWallsEndpoint('streets-of-tarkov')));
  expect(used).toEqual(['/__resort-walls', '/__ground-walls/streets-of-tarkov']);
});
