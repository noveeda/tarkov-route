import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid, buildGroundGrid } from '../../scripts/build-cost-grid';
import { innerEdgeSegments } from '../../scripts/draft-ground-walls';
import { parseWalls } from '../../src/engine/walls';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { findMap } from '../../src/maps/registry';
import { ROUTE_MAPS } from '../../src/maps/route-maps';
import { STREETS_LABELS, STREETS_OF_TARKOV, STREETS_WALLS_PATH, streetsFloorOf } from '../../src/maps/streets-of-tarkov';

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

// 스트리트 설정이 조용히 바뀌지 않게 막는다. 일부러 바꿨다면 생성물을 확인하고 해시를 고친다.
test('스트리트 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  expect(ROUTE_MAPS['streets-of-tarkov']).toBe(STREETS_OF_TARKOV);
  expect(sha(JSON.stringify(canon(STREETS_OF_TARKOV)))).toBe('5ac60c3e339f5123');
});

test('층은 tarkov.dev 스트리트 층 높이로 정한다', () => {
  expect(streetsFloorOf({ x: 0, y: 3, z: 0 })).toBe('지상');
  expect(streetsFloorOf({ x: 0, y: 11, z: 0 })).toBe('2층');
  expect(streetsFloorOf({ x: 0, y: 16.5, z: 0 })).toBe('3층');
  expect(streetsFloorOf({ x: 0, y: 22, z: 0 })).toBe('4층');
  expect(streetsFloorOf({ x: 0, y: -7, z: 0 })).toBe('지하');
});

test('지명 라벨은 registry 스트리트 라벨 46개 그대로(영어)이고 모두 지도 안에 놓인다', () => {
  const reg = findMap('streets-of-tarkov')!.labels;
  expect(STREETS_LABELS).toHaveLength(46);
  expect(STREETS_LABELS.map((l) => [l.x, l.z, l.text])).toEqual(reg.map((l) => [l.position[0], l.position[1], l.text]));
  for (const l of STREETS_LABELS) {
    const { sx, sy } = gameToSvg(STREETS_OF_TARKOV.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(STREETS_OF_TARKOV.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(STREETS_OF_TARKOV.config.viewBox.height);
  }
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_SVG = 'data/raw/StreetsOfTarkov.svg';
const RAW_DIR = 'data/raw/json';
describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_DIR}/maps.json`))('스트리트 실데이터', () => {
  const route = STREETS_OF_TARKOV;
  let grid: CostGrid;
  let comp: Components;
  let svg: string;
  beforeAll(() => {
    svg = readFileSync(RAW_SVG, 'utf8');
    grid = buildGroundGrid(svg, route);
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

  // 건물 외벽·출입구(사용자 결정 2026-11-14). 외벽은 지도에서 뽑은 그대로여야 한다(지도가 바뀌면 npm run draft:ground-walls).
  test('벽 파일의 외벽은 건물 덩어리 가장자리 고리와 같고, 출입구가 없으면 격자는 건물 통과 20 그대로', () => {
    const gw = route.groundWalls!;
    expect(gw.path).toBe(STREETS_WALLS_PATH);
    const fw = parseWalls(readFileSync(gw.path, 'utf8')).floors['1'];
    const mass = buildCostGrid(svg, route.config.viewBox, gw.massLayers, 1);
    expect(fw.exterior?.length).toBeGreaterThan(0);
    expect(fw.exterior).toEqual(innerEdgeSegments(mass));
    if (!fw.entrances?.length) expect(sha(grid.costs)).toBe(sha(buildCostGrid(svg, route.config.viewBox, route.paintOrder, 1).costs));
  });

  test('격자 크기는 평면 크기(603×827)', () => {
    expect([grid.width, grid.height]).toEqual([603, 827]);
  });

  test('비용은 10(평지)·20(건물 실내)·0(막힘)뿐이고 건물 실내가 있다', () => {
    const seen = new Set(grid.costs);
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 10, 20]);
  });

  // 경계(map_border) 밖에도 건물·도로 그림이 있어 섬이 된다(루트가 닿지 않으므로 무해). 그래서 경계 안(cement 바탕) 칸만 센다.
  test('경계 안에서 가장 큰 연결 지역이 통과 칸의 90% 이상', () => {
    const inside = buildCostGrid(svg, route.config.viewBox, [{ ids: ['cement'], cost: 10 }], 1);
    let open = 0;
    let largest = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (inside.costs[i] === 0) continue;
      if (grid.costs[i] > 0) open++;
      if (grid.costs[i] > 0 && comp.labels[i] === comp.largest) largest++;
    }
    expect(open).toBeGreaterThan(0);
    expect(largest / open).toBeGreaterThanOrEqual(0.9);
  });

  test('지뢰(mines, Mines-1) 칸은 모두 0', () => {
    const mask = buildCostGrid(svg, route.config.viewBox, [{ ids: ['mines', 'Mines-1'], cost: 10 }], 1);
    let painted = 0;
    const open: number[] = [];
    for (let i = 0; i < mask.costs.length; i++) {
      if (mask.costs[i] === 0) continue;
      painted++;
      if (grid.costs[i] !== 0) open.push(i);
    }
    expect(painted).toBeGreaterThan(0);
    expect(open).toEqual([]);
  });

  test('PMC 스폰 전부와 루트 미션 지점·탈출구 전부가 30m 안에서 큰 연결 지역에 닿는다', () => {
    const raw = readBundle(RAW_DIR);
    const map = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === route.id)!;
    const spawns = map.spawns.filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'));
    expect(spawns.length).toBe(196);
    const farSpawns = spawns.filter((s) => {
      const { sx, sy } = gameToSvg(route.config, s.position.x, s.position.z);
      return !near(sx, sy, 30);
    });
    expect(farSpawns.map((s) => s.position)).toEqual([]);
    const data = buildMapData(raw, { map: route });
    const reach = (id: number) => near(data.pois[id].sx, data.pois[id].sy, 30);
    expect(data.pois.filter((p) => p.kind !== 'objective' && !reach(p.id)).map((p) => `${p.kind} ${p.label}`)).toEqual([]);
    // 영역 미션은 경계 진입점이 여럿이라 하나가 경계 밖일 수 있다(Stylobate 사살 구역). 목표마다 후보 하나는 닿아야 한다.
    const stuck = data.quests.flatMap((q) =>
      q.objectives.filter((o) => o.kind === 'route' && !o.candidates.some(reach)).map((o) => `${q.name} · ${o.description}`));
    expect(stuck).toEqual([]);
    // 탈출구는 거리 행렬이 10 m 안에서만 옮긴다(build-distance-matrix SNAP_RADIUS_M). Sewer River는 경계선 너머 도로 끝에 있다.
    expect(data.pois.filter((p) => p.kind === 'exit' && !near(p.sx, p.sy, 10)).map((p) => p.label)).toEqual([]);
  });

  test('표의 탈출구·트랜짓 이름이 원본과 모두 맞는다', () => {
    expect(curatedTableMismatches(readBundle(RAW_DIR), route)).toEqual([]);
  });

  test('조건 없는 탈출구 6개, Scav Checkpoint(E6) 뺌, V-Ex 20,000루블, 맵 이동 3개', () => {
    const data = buildMapData(readBundle(RAW_DIR), { map: route });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual(['E1', 'E2', 'E3', 'E4', 'E5', 'E7']);
    expect(exits.map((p) => p.exitKey)).not.toContain('E6');
    expect(exits.find((p) => p.exitKey === 'E7_car')?.conditionReason).toContain('20,000루블');
    expect(data.transits.map((t) => t.target).sort()).toHaveLength(3);
    expect(data.transits.every((t) => t.condition?.startsWith('레이드 시작 1분 후'))).toBe(true);
  });
});
