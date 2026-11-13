// tests/scripts/draft-resort-walls.test.ts — 방 도형 사이 틈 → 벽 초안 선분
import { exteriorFromSvg, exteriorRing, wallSegmentsFromMask } from '../../scripts/draft-resort-walls';
import { placeEntrance } from '../../src/app/wallEdit';
import { bakeWalls, supercoverCells, type Seg } from '../../src/engine/walls';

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

describe('외벽 = (외곽선 ∪ 1층 바닥) 바로 바깥 한 칸 고리', () => {
  // 12m × 12m, 0.25m 칸. 외곽선은 (2,2)–(7.7,7.7) 사각형: 오른쪽 변 x=7.7이 바닥 끝(7.5)과 같은 1m 칸(7)을 지난다.
  // 바닥: 외곽선 안 (2..7.5)², 그리고 y 4..5에서 x 9.5까지 외곽선 밖으로 나온 바닥.
  const CS = 0.25;
  const N = 48;
  const outline: Seg[] = [
    { a: { sx: 2, sy: 2 }, b: { sx: 7.7, sy: 2 } },
    { a: { sx: 7.7, sy: 2 }, b: { sx: 7.7, sy: 7.7 } },
    { a: { sx: 7.7, sy: 7.7 }, b: { sx: 2, sy: 7.7 } },
    { a: { sx: 2, sy: 7.7 }, b: { sx: 2, sy: 2 } },
  ];
  const floor = new Uint8Array(N * N);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const [x, y] = [(c + 0.5) * CS, (r + 0.5) * CS];
      const inRoom = x > 2 && x < 7.5 && y > 2 && y < 7.5;
      const sticksOut = x > 2 && x < 9.5 && y > 4 && y < 5;
      floor[r * N + c] = inRoom || sticksOut ? 1 : 0;
    }
  }
  const ext = exteriorRing(outline, floor, N, N, CS, 0, 0, 1);
  // 1m 칸 [col,row]에 바닥(0.25m 칸 하나라도)이 들었는지.
  const hasFloor = (col: number, row: number) => {
    for (let r = row * 4; r < row * 4 + 4; r++) for (let c = col * 4; c < col * 4 + 4; c++) if (floor[r * N + c]) return true;
    return false;
  };
  const grid = { width: 12, height: 12, cellSize: 1, costs: new Uint8Array(144).fill(10) };
  // 4방향으로 (0,0)에서 닿는 칸.
  const reach = (costs: Uint8Array) => {
    const seen = new Uint8Array(144);
    const stack = [0];
    seen[0] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const [c, r] = [i % 12, (i / 12) | 0];
      for (const [cc, rr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
        const j = rr * 12 + cc;
        if (cc >= 0 && rr >= 0 && cc < 12 && rr < 12 && !seen[j] && costs[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    return seen;
  };

  test('외벽은 바닥이 든 1m 칸(계단 포함)을 하나도 지나지 않는다', () => {
    expect(ext.length).toBeGreaterThan(0);
    const onFloor = ext.flatMap((s) => supercoverCells(s, 1)).filter(([c, r]) => hasFloor(c, r));
    expect(onFloor).toEqual([]);
  });
  test('외곽선 밖으로 나온 바닥까지 감싸 안과 밖을 막는다', () => {
    const closed = bakeWalls(grid, 0, 0, { walls: ext, doors: [] }).costs;
    const seen = reach(closed);
    for (let row = 0; row < 12; row++) for (let col = 0; col < 12; col++) if (hasFloor(col, row)) expect(seen[row * 12 + col]).toBe(0);
    // 고리는 바닥 바로 바깥 칸이다(바닥과 고리 사이에 빈 칸 줄이 없다).
    expect(closed[4 * 12 + 9]).toBe(10); // 나온 바닥 끝 칸
    expect(closed[4 * 12 + 10]).toBe(0); // 그 바로 바깥
  });
  test('외벽 위에 찍은 출입구로만 드나든다', () => {
    const entrance = placeEntrance(ext, { sx: 4.5, sy: 1.5 })!;
    expect(entrance).not.toBeNull();
    const open = bakeWalls(grid, 0, 0, { walls: [], doors: [], exterior: ext, entrances: [entrance] }).costs;
    expect(reach(open)[5 * 12 + 5]).toBe(1);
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
