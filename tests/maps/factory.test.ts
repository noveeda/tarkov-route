// 팩토리 맵 설정과 비용 격자(맵 묶음 계획 작업 1).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { FACTORY, FACTORY_LABELS, factoryFloorOf } from '../../src/maps/factory';
import { findMap } from '../../src/maps/registry';
import { ROUTE_MAPS } from '../../src/maps/route-maps';

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);

// Set·Map·함수까지 순서가 정해진 JSON으로 바꾼다(shoreline-baseline.test.ts와 같은 방식).
function canon(v: unknown): unknown {
  if (v instanceof Set || v instanceof Map) return [...v].map(canon);
  if (typeof v === 'function') return v.toString();
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, canon(x)]),
    );
  }
  return v;
}

test('팩토리는 루트를 짤 수 있는 맵이다', () => {
  expect(ROUTE_MAPS.factory).toBe(FACTORY);
});

test('팩토리 설정(칠하기 순서, 칸 크기, 탈출구·맵 이동 표, 지명, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  // 일부러 바꿨다면 생성물을 확인하고 이 해시를 고친다.
  // 64b3ff28378e58ae → 3e545033fd2dcb5e: undergroundSpawnNote 추가(스폰 층 확인 뒤 지하 표기를 켬, 화면 표시 전용, 생성물 그대로).
  // 3e545033fd2dcb5e → 97c8d8dbbfd3f8e6: 층 판정의 2층 아래 경계 3 → 3.5(Gate 3 탈출구 3.17을 지상으로, 사용자 판정 2026-11-14). 바뀐 지점은 Gate 3 하나.
  expect(sha(JSON.stringify(canon(FACTORY)))).toBe('97c8d8dbbfd3f8e6');
});

test('층은 tarkov.dev 팩토리 층 높이로 정한다(사각형 없음)', () => {
  expect(factoryFloorOf({ x: 0, y: 1, z: 0 })).toBe('지상');
  expect(factoryFloorOf({ x: 0, y: 3.17, z: 0 })).toBe('지상'); // Gate 3 탈출구(사용자 판정 2026-11-14: 지상). registry 2층은 3부터지만 데이터상 2층 실내는 3.67부터
  expect(factoryFloorOf({ x: 0, y: 3.4, z: 0 })).toBe('지상');
  expect(factoryFloorOf({ x: 0, y: 3.71, z: 0 })).toBe('2층'); // 실험실 일지(2층 실험실 바닥)
  expect(factoryFloorOf({ x: 0, y: 4, z: 0 })).toBe('2층'); // 2층 3.5~6
  expect(factoryFloorOf({ x: 0, y: 8, z: 0 })).toBe('3층'); // 3층 6 이상
  expect(factoryFloorOf({ x: 0, y: -3, z: 0 })).toBe('지하'); // Tunnels -1 이하
  expect(FACTORY.floorOf).toBe(factoryFloorOf);
});

test('지명 라벨은 지상에서 보이는 registry 라벨(영어)만이고 모두 지도 안에 놓인다', () => {
  const ground = findMap('factory')!.labels.filter((l) => (l.bottom ?? -Infinity) <= 1 && 1 <= (l.top ?? Infinity));
  expect(FACTORY_LABELS.map((l) => [l.x, l.z, l.text])).toEqual(ground.map((l) => [l.position[0], l.position[1], l.text]));
  expect(FACTORY_LABELS.map((l) => l.text)).not.toContain('Main Office'); // 3층
  expect(FACTORY_LABELS.map((l) => l.text)).not.toContain('Pit'); // 지하
  for (const l of FACTORY_LABELS) {
    const { sx, sy } = gameToSvg(FACTORY.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(FACTORY.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(FACTORY.config.viewBox.height);
  }
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_DIR = 'data/raw/json';
const RAW_SVG = 'data/raw/Factory.svg';
describe.skipIf(!existsSync(`${RAW_DIR}/maps.json`))('팩토리 탈출구·맵 이동 표(실데이터)', () => {
  const raw = readBundle(RAW_DIR);

  test('표의 탈출구·트랜짓 이름이 원본과 모두 맞는다', () => {
    expect(curatedTableMismatches(raw, FACTORY)).toEqual([]);
  });

  test('조건 없는 탈출구는 Gate 3·Gate 0·Courtyard Gate, Gate 2는 뺀다', () => {
    const data = buildMapData(raw, { map: FACTORY });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual(['Gate 0', 'Gate 3', 'Gate_o']);
    expect(exits.map((p) => p.exitKey)).not.toContain('Gate 2');
    expect(exits.find((p) => p.exitKey === 'Gate m')?.conditionReason).toContain('Factory emergency exit key');
    expect(data.transits.map((t) => t.condition?.startsWith('레이드 시작 1분 후'))).toEqual([true, true, true]);
  });
});

describe.skipIf(!existsSync(`${RAW_DIR}/maps.json`) || !existsSync(RAW_SVG))('팩토리 비용 격자(실데이터)', () => {
  let grid: CostGrid;
  let comp: Components;
  const raw = existsSync(`${RAW_DIR}/maps.json`) ? readBundle(RAW_DIR) : undefined;
  beforeAll(() => {
    grid = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), FACTORY.config.viewBox, FACTORY.paintOrder, FACTORY.cellSize!, FACTORY.supersample);
    comp = walkableComponents(grid);
  }, 60_000);
  const cs = () => grid.cellSize;
  const inLargest = (col: number, row: number) =>
    col >= 0 && row >= 0 && col < grid.width && row < grid.height && costAt(grid, col, row) > 0 &&
    comp.labels[row * grid.width + col] === comp.largest;
  // SVG 점(m)에서 meters 안에 큰 덩어리 칸이 있는가
  const near = (sx: number, sy: number, meters: number) => {
    const r = Math.ceil(meters / cs());
    const c0 = Math.floor(sx / cs());
    const r0 = Math.floor(sy / cs());
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r && inLargest(c0 + dx, r0 + dy)) return true;
    }
    return false;
  };

  test('격자는 0.25 m 칸, 평면 크기(131.9×142.5 m)', () => {
    expect([grid.width, grid.height, grid.cellSize]).toEqual([528, 570, 0.25]);
  });

  test('가장 큰 연결 지역이 통과 칸의 99% 이상(마당까지 이어짐)', () => {
    let open = 0;
    let largest = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (grid.costs[i] > 0) open++;
      if (grid.costs[i] > 0 && comp.labels[i] === comp.largest) largest++;
    }
    expect(open).toBeGreaterThan(0);
    expect(largest / open).toBeGreaterThanOrEqual(0.99);
  });

  // 칸 사이 걸음 수(8방향, 통과 칸만)로 잰 거리(m). 닿지 못하면 Infinity.
  const walk = (from: [number, number], to: [number, number]) => {
    const w = grid.width;
    const start = Math.floor(from[1] / cs()) * w + Math.floor(from[0] / cs());
    const goal = Math.floor(to[1] / cs()) * w + Math.floor(to[0] / cs());
    const dist = new Float64Array(grid.costs.length).fill(Infinity);
    dist[start] = 0;
    // 대각선 √2를 다루려고 작은 다익스트라 대신 거리 갱신을 반복하는 큐(칸 수가 적어 충분히 빠르다)
    let frontier = [start];
    while (frontier.length > 0) {
      const next: number[] = [];
      for (const i of frontier) {
        const c = i % w;
        const r = (i - c) / w;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nc = c + dx;
          const nr = r + dy;
          if (nc < 0 || nr < 0 || nc >= w || nr >= grid.height || costAt(grid, nc, nr) === 0) continue;
          const j = nr * w + nc;
          const d = dist[i] + (dx && dy ? Math.SQRT2 : 1) * cs();
          if (d < dist[j] - 1e-9) { dist[j] = d; next.push(j); }
        }
      }
      frontier = next;
    }
    return dist[goal];
  };
  // 원본 SVG 좌표 → 평면(m). 원본 viewBox(130.82×141.23)를 평면에 늘인다.
  const plane = (x: number, y: number): [number, number] => [(x * 131.9) / 130.81831, (y * 142.5) / 141.23242];

  test('방 사이 벽(바닥 그림의 좁은 틈)이 격자에 남는다: 마당 동쪽 벽 너머 방은 곧장 못 가고 돌아간다', () => {
    // 원본 (21, 64)는 마당, (25, 64)는 벽(x≈23) 너머 사무실. 직선 4 m. 1 m 칸이면 틈이 사라져 4 m 남짓으로 붙는다.
    // 벽은 막혀 있고 2.7 m 위 창문(y≈61.3)으로 돌아가 6.5 m 남짓.
    expect(walk(plane(21, 64), plane(25, 64))).toBeGreaterThan(6);
  });

  // 사용자 판정(2026-11-14): 계단통(마당 계단 ↔ 아래 방 계단)은 실제로 막혀 있다. 마당은 Tagilla 사무실(S8 방) 1층 창문으로만 드나든다.
  test('마당 ↔ 아래 방은 계단통으로 건너지 못하고 돌아간다', () => {
    // 원본 (8, 66)은 마당, (8, 71)은 마당 아래 방. 사이 벽(y≈69.3). 계단통이 열려 있으면 5~20 m.
    expect(walk(plane(8, 66), plane(8, 71))).toBeGreaterThan(40);
  });

  test('마당 ↔ 사무실(S8 방)은 서쪽 벽(x≈23)의 창문(y≈61.3, 폭 1 m)으로 곧장 건넌다', () => {
    // 원본 (21, 61.3)은 마당, (25, 61.3)은 사무실. 직선 4 m.
    expect(walk(plane(21, 61.3), plane(25, 61.3))).toBeLessThan(5);
  });

  // 바닥 그림의 0.15~0.25 m 틈으로만 그린 벽. 칸 경계에 걸치면 0.25 m 칸에서도 사라졌다(검토 I1). 평면 m, 벽 양쪽 0.8 m.
  test.each([
    ['사무실 남쪽 벽(창문으로 들어간 방)', [30.3, 65.5], [30.3, 67.1]],
    ['스폰 5 방 서쪽 벽', [97.5, 42.8], [99.1, 42.8]],
    ['큰 홀 동쪽 벽', [103.6, 84], [105.2, 84]],
  ] as const)('얇은 벽이 남는다: %s', (_name, a, b) => {
    const d = walk([a[0], a[1]], [b[0], b[1]]);
    expect(d).toBeGreaterThan(3);
    expect(d).toBeLessThan(60); // 두 점 모두 바닥이고 이어져 있다
  });

  test('PMC 스폰 85개는 모두 30 m 안에서 큰 연결 지역에 닿는다', () => {
    const map = Object.values(raw!.maps.data.maps).find((m) => m.normalizedName === 'factory')!;
    const spawns = map.spawns.filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'));
    expect(spawns.length).toBe(85);
    const far = spawns.filter((s) => {
      const { sx, sy } = gameToSvg(FACTORY.config, s.position.x, s.position.z);
      return !near(sx, sy, 30);
    });
    expect(far.map((s) => s.position)).toEqual([]);
  });

  // 영역 미션은 후보가 영역 경계 진입점이라 일부가 바닥 밖에 놓인다. 미션마다 후보 하나 이상, 탈출구는 모두 닿아야 한다.
  test('루트 미션은 미션마다 후보 하나 이상, 탈출구는 모두 30 m 안에서 큰 연결 지역에 닿는다', () => {
    const data = buildMapData(raw!, { map: FACTORY });
    const route = data.quests.flatMap((q) => q.objectives).filter((o) => o.kind === 'route');
    expect(route.length).toBeGreaterThan(0);
    const reach = (id: number) => near(data.pois[id].sx, data.pois[id].sy, 30);
    expect(route.filter((o) => !o.candidates.some(reach)).map((o) => o.description)).toEqual([]);
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !reach(p.id)).map((p) => p.label)).toEqual([]);
  });
});
