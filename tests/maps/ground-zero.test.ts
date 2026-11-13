import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { GROUND_ZERO, GROUND_ZERO_LABELS, groundZeroFloorOf } from '../../src/maps/ground-zero';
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

test('그라운드 제로는 루트 맵 표에 있다', () => {
  expect(ROUTE_MAPS['ground-zero']).toBe(GROUND_ZERO);
});

// 일부러 바꿨다면 생성물을 확인하고 해시를 고친다.
// 166722687a5ba0b5 → b813a05bc5dd18c4: undergroundSpawnNote 추가(통합 검토 I1, 화면 표시 전용, 생성물 그대로).
test('그라운드 제로 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  expect(sha(JSON.stringify(canon(GROUND_ZERO)))).toBe('b813a05bc5dd18c4');
});

test('층은 tarkov.dev 그라운드 제로 층 범위(높이·사각형)로 정한다. 위층부터 본다', () => {
  expect(groundZeroFloorOf({ x: 0, y: 30, z: 300 })).toBe('2층'); // 2층 28~32.3, 범위 사각형 없음
  expect(groundZeroFloorOf({ x: 95, y: 27, z: 220 })).toBe('2층'); // M Showroom 사각형 안 26~31
  expect(groundZeroFloorOf({ x: 0, y: 40, z: 300 })).toBe('3층'); // 3층 32.3 이상
  expect(groundZeroFloorOf({ x: 80, y: 15, z: 50 })).toBe('지하'); // Garage 사각형 안, 21 이하
  expect(groundZeroFloorOf({ x: 200, y: 18, z: 300 })).toBe('지상'); // Garage 사각형 밖
  expect(groundZeroFloorOf({ x: 80, y: 24, z: 50 })).toBe('지상'); // Garage 사각형 안이지만 21 위
  expect(GROUND_ZERO.floorOf).toBe(groundZeroFloorOf);
});

test('지명 라벨은 registry 그라운드 제로 라벨과 위치·이름이 같고 모두 지도 안에 놓인다', () => {
  const reg = findMap('ground-zero')!.labels;
  expect(GROUND_ZERO.labels).toBe(GROUND_ZERO_LABELS);
  expect(GROUND_ZERO_LABELS.map((l) => [l.x, l.z, l.text])).toEqual(reg.map((l) => [l.position[0], l.position[1], l.text]));
  for (const l of GROUND_ZERO_LABELS) {
    const { sx, sy } = gameToSvg(GROUND_ZERO.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(GROUND_ZERO.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(GROUND_ZERO.config.viewBox.height);
  }
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_SVG = 'data/raw/GroundZero.svg';
const RAW_DIR = 'data/raw/json';
describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_DIR}/maps.json`))('그라운드 제로 비용 격자·탈출구(실데이터)', () => {
  let grid: CostGrid;
  let comp: Components;
  const raw = readBundle(RAW_DIR);
  beforeAll(() => {
    grid = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), GROUND_ZERO.config.viewBox, GROUND_ZERO.paintOrder, 1);
    comp = walkableComponents(grid);
  }, 60_000);
  // 막힌 칸의 번호(-1)와 덩어리가 없을 때의 largest(-1)가 같으므로 통과 칸인지도 본다.
  const inLargest = (col: number, row: number) =>
    col >= 0 && row >= 0 && col < grid.width && row < grid.height && costAt(grid, col, row) > 0 &&
    comp.labels[row * grid.width + col] === comp.largest;
  const near = (sx: number, sy: number, meters: number) => {
    for (let dy = -meters; dy <= meters; dy++) {
      for (let dx = -meters; dx <= meters; dx++) {
        if (dx * dx + dy * dy <= meters * meters && inLargest(Math.floor(sx) + dx, Math.floor(sy) + dy)) return true;
      }
    }
    return false;
  };

  test('격자 크기는 평면 크기(348×488)', () => {
    expect([grid.width, grid.height]).toEqual([348, 488]);
  });

  // 지도 경계(Border)는 Ground 도형(the_ground)을 다시 그린 선이다. 경계 밖 도로(Tarmac)는 따로 떨어진 덩어리로 남아
  // 전체로 재면 86%라서, 경계 안(Ground 도형) 통과 칸으로 잰다(원장 판정).
  test('지도 경계 안에서 가장 큰 연결 지역이 통과 칸의 90% 이상', () => {
    const inside = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), GROUND_ZERO.config.viewBox, [{ ids: ['Ground'], cost: 10 }], 1);
    let open = 0;
    let largest = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (!inside.costs[i] || !grid.costs[i]) continue;
      open++;
      if (comp.labels[i] === comp.largest) largest++;
    }
    expect(open).toBeGreaterThan(0);
    expect(largest / open).toBeGreaterThanOrEqual(0.9);
  });

  // 위 비율 시험은 경계 안만 보므로, 경계·담장에 틈이 생겨 경계 밖 도로가 큰 덩어리에 붙어도 통과한다(검토 I-2).
  // 큰 덩어리가 경계 밖 칸을 하나도 갖지 않는지 따로 본다. 루트는 큰 덩어리로만 다닌다.
  test('가장 큰 연결 지역은 지도 경계(Ground 도형) 밖으로 나가지 않는다', () => {
    const svg = readFileSync(RAW_SVG, 'utf8');
    const inside = buildCostGrid(svg, GROUND_ZERO.config.viewBox, [{ ids: ['Ground'], cost: 10 }], 1);
    let outside = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (!inside.costs[i] && grid.costs[i] && comp.labels[i] === comp.largest) outside++;
    }
    expect(outside).toBe(0);
  });

  test('건물 덩어리(Buildings)는 막히고, 1층 실내(Floor-1)는 20', () => {
    const at = (x: number, z: number) => {
      const { sx, sy } = gameToSvg(GROUND_ZERO.config, x, z);
      return costAt(grid, Math.floor(sx), Math.floor(sy));
    };
    expect(at(14, 201)).toBe(0); // Empire 빌딩 안(들어갈 수 없음)
    expect(at(43, 150)).toBe(20); // Tarbank 1층 실내
    expect(at(79, 76)).toBe(10); // 가운데 큰길
    expect(at(-16.12, 335.06)).toBe(20); // Nakatani Basement Stairs 탈출구(1층 실내 복도)
  });

  test('PMC 스폰 전부와 루트 미션 지점 전부가 30m 안에서 큰 연결 지역에 닿는다', () => {
    const data = buildMapData(raw, { map: GROUND_ZERO });
    const spawns = data.pois.filter((p) => p.kind === 'spawn').flatMap((p) => p.memberPoints ?? [{ sx: p.sx, sy: p.sy }]);
    expect(spawns.length).toBe(100);
    const routeIds = new Set(data.quests.flatMap((q) => q.objectives.filter((o) => o.kind === 'route').flatMap((o) => o.candidates)));
    const objectives = data.pois.filter((p) => routeIds.has(p.id));
    expect(objectives.length).toBeGreaterThan(0);
    const far = [...spawns, ...objectives].filter((p) => !near(p.sx, p.sy, 30));
    expect(far).toEqual([]);
  });

  test('표의 탈출구·트랜짓 이름이 원본과 모두 맞는다', () => {
    expect(curatedTableMismatches(raw, GROUND_ZERO)).toEqual([]);
  });

  test('조건 없는 탈출구는 Emercom Checkpoint·Nakatani Basement Stairs 둘, 지도 밖 탈출구는 뺀다', () => {
    const data = buildMapData(raw, { map: GROUND_ZERO });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual(['Nakatani_stairs_free_exit', 'Unity_free_exit']);
    expect(exits.map((p) => p.exitKey)).not.toContain('UN Roadblock');
    expect(exits.map((p) => p.exitKey)).not.toContain('Exit_E10_coop');
    expect(exits.find((p) => p.exitKey === 'Sandbox_VExit')?.conditionReason).toContain('20,000루블');
    for (const p of exits) {
      expect(p.sx).toBeGreaterThanOrEqual(0);
      expect(p.sx).toBeLessThanOrEqual(GROUND_ZERO.config.viewBox.width);
      expect(p.sy).toBeGreaterThanOrEqual(0);
      expect(p.sy).toBeLessThanOrEqual(GROUND_ZERO.config.viewBox.height);
    }
    expect(data.transits.map((t) => t.condition)).toEqual(['레이드 시작 1분 후 · Mira Ave 탈출구 옆']);
  });
});
