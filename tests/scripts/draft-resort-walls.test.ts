// tests/scripts/draft-resort-walls.test.ts — 방 도형 사이 틈 → 벽 초안 선분
import { exteriorFromSvg, wallSegmentsFromMask } from '../../scripts/draft-resort-walls';

describe('건물 외곽선 → 외벽 선분', () => {
  const svg = (paths: string) => `<svg><g id="Ground_Level"><g id="Large_Buildings" data-name="Large Buildings">${paths}</g></g></svg>`;
  const s = (ax: number, ay: number, bx: number, by: number) => ({ a: { sx: ax, sy: ay }, b: { sx: bx, sy: by } });
  const box = { x0: 0, y0: 0, x1: 100, y1: 100 };

  test('상대 좌표 외곽선(m, 암시 l, h, v, z)과 안쪽 구멍의 모든 변', () => {
    const d = 'm10 10 20 .5h-5v4.5H10zm2 1h1v1h-1z';
    expect(exteriorFromSvg(svg(`<path d="${d}"></path>`), 'Large_Buildings', box)).toEqual([
      s(10, 10, 30, 10.5),
      s(30, 10.5, 25, 10.5),
      s(25, 10.5, 25, 15),
      s(25, 15, 10, 15),
      s(10, 15, 10, 10),
      s(12, 11, 13, 11),
      s(13, 11, 13, 12),
      s(13, 12, 12, 12),
      s(12, 12, 12, 11),
    ]);
  });
  test('범위 밖 건물은 뺀다', () => {
    const paths = '<path d="M10 10h5v5h-5z"></path><path d="M200 10h5v5h-5z"></path>';
    expect(exteriorFromSvg(svg(paths), 'Large_Buildings', box)).toHaveLength(4);
  });
  test('곡선 명령이 있으면 멈춘다(지금 지도에는 없다)', () => {
    expect(() => exteriorFromSvg(svg('<path d="M10 10c1 1 2 2 3 3z"></path>'), 'Large_Buildings', box)).toThrow(/c/);
  });
});

// 문자열 행 → 칠한 칸 마스크. '#' = 바닥(칠함), '.' = 빈 칸.
function mask(rows: string[]): { filled: Uint8Array; w: number; h: number } {
  const w = rows[0].length;
  const h = rows.length;
  const filled = new Uint8Array(w * h);
  rows.forEach((line, r) => {
    for (let c = 0; c < w; c++) filled[r * w + c] = line[c] === '#' ? 1 : 0;
  });
  return { filled, w, h };
}

const run = (rows: string[]) => {
  const m = mask(rows);
  return wallSegmentsFromMask(m.filled, m.w, m.h, 0.25, 100, 200);
};

test('두 방 사이 한 칸(0.25m) 틈 → 세로 벽 하나(틈 가운데, 틈 길이만큼)', () => {
  const rows = Array.from({ length: 8 }, () => '#####.#####');
  expect(run(rows)).toEqual([{ a: { sx: 101.38, sy: 200 }, b: { sx: 101.38, sy: 202 } }]);
});

test('가로 틈 → 가로 벽', () => {
  const rows = [...Array(4).fill('########'), '........', ...Array(4).fill('########')];
  expect(run(rows)).toEqual([{ a: { sx: 100, sy: 201.13 }, b: { sx: 102, sy: 201.13 } }]);
});

test('바깥(건물 밖)과의 경계와 1m 넘는 틈은 벽이 아니다', () => {
  expect(run(['####......####', '####......####', '####......####', '####......####'])).toEqual([]);
  expect(run(['..........', '..####....', '..####....', '..........'])).toEqual([]);
});

test('0.75m보다 짧은 틈은 버리고, 0.3m 이하로 끊긴 같은 선은 합친다', () => {
  // 세로 틈 길이 2칸(0.5m) → 버림
  expect(run(['##.##', '##.##', '#####', '#####'])).toEqual([]);
  // 같은 열의 틈이 한 칸 끊김(0.25m) → 한 선분
  const rows = ['###.###', '###.###', '###.###', '#######', '###.###', '###.###', '###.###'];
  expect(run(rows)).toEqual([{ a: { sx: 100.88, sy: 200 }, b: { sx: 100.88, sy: 201.75 } }]);
});

test('끊긴 길이가 문 폭(0.3m 넘음)이면 두 선분', () => {
  const rows = ['###.###', '###.###', '###.###', '###.###', '#######', '#######', '#######', '###.###', '###.###', '###.###', '###.###'];
  expect(run(rows)).toHaveLength(2);
});

test('계단과 바닥 사이 틈은 벽이 아니다(계단으로 올라서는 곳)', () => {
  const rows = Array.from({ length: 8 }, () => '#####.SSSSS');
  const m = mask(rows.map((r) => r.replace(/S/g, '#')));
  const stairs = mask(rows.map((r) => r.replace(/#/g, '.').replace(/S/g, '#'))).filled;
  expect(wallSegmentsFromMask(m.filled, m.w, m.h, 0.25, 100, 200, stairs)).toEqual([]);
  expect(wallSegmentsFromMask(m.filled, m.w, m.h, 0.25, 100, 200)).toHaveLength(1);
});
