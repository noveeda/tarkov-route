import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, curatedTableMismatches, entriesOnZones, mergeAreaZones, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg, planeSize } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { INTERCHANGE, INTERCHANGE_LABELS, interchangeFloorOf } from '../../src/maps/interchange';
import { findMap } from '../../src/maps/registry';
import { ROUTE_MAPS } from '../../src/maps/route-maps';

const ENTRY = findMap('interchange')!;

test('인터체인지가 루트 맵 표에 있고 평면 크기로 그린다', () => {
  expect(ROUTE_MAPS.interchange).toBe(INTERCHANGE);
  expect(INTERCHANGE.config.viewBox).toEqual(planeSize(ENTRY));
  expect(INTERCHANGE.hasFloors).toBe(false);
});

test('층은 tarkov.dev 인터체인지 층 범위(높이·사각형)로 정한다', () => {
  expect(interchangeFloorOf({ x: 0, y: 30, z: -100 })).toBe('2층'); // 몰, 2nd Floor 25~34
  expect(interchangeFloorOf({ x: 0, y: 40, z: -100 })).toBe('3층'); // 몰, 3rd Floor 34 이상
  expect(interchangeFloorOf({ x: 0, y: 22, z: -100 })).toBe('지상'); // 몰 1층(지상 레이어)
  expect(interchangeFloorOf({ x: 300, y: 30, z: 0 })).toBe('지상'); // 몰 사각형 밖
  expect(INTERCHANGE.floorOf).toBe(interchangeFloorOf);
});

test('지명 라벨은 registry의 실외·주차장 라벨과 몰 큰 매장 3개이고 모두 지도 안에 놓인다', () => {
  const reg = ENTRY.labels.filter((l) => (l.top ?? 0) <= 24 || ['IDEA', 'Goshan', 'OLI'].includes(l.text));
  expect(reg).toHaveLength(17);
  expect(INTERCHANGE.labels).toBe(INTERCHANGE_LABELS);
  expect(INTERCHANGE_LABELS.map((l) => [l.text, l.x, l.z])).toEqual(reg.map((l) => [l.text, l.position[0], l.position[1]]));
  for (const l of INTERCHANGE_LABELS) {
    const { sx, sy } = gameToSvg(INTERCHANGE.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(INTERCHANGE.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(INTERCHANGE.config.viewBox.height);
  }
});

// 인터체인지 설정이 조용히 바뀌지 않게 막는다(쇼어라인 기준 시험과 같은 방식).
// 일부러 바꿨다면 생성물을 확인하고 아래 해시를 고친다.
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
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
test('인터체인지 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  expect(sha(JSON.stringify(canon(ROUTE_MAPS.interchange)))).toBe('fe72f4e9e0ad67e8');
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_SVG = 'data/raw/Interchange.svg';
const RAW_DIR = 'data/raw/json';
describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_DIR}/maps.json`))('인터체인지 비용 격자·탈출구(실데이터)', () => {
  let grid: CostGrid;
  let comp: Components;
  const raw = readBundle(RAW_DIR);
  beforeAll(() => {
    grid = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), INTERCHANGE.config.viewBox, INTERCHANGE.paintOrder, 1);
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

  test('격자 크기는 평면 크기(1031×868)', () => {
    expect([grid.width, grid.height]).toEqual([1031, 868]);
  });

  test('가장 큰 연결 지역이 통과 칸의 90% 이상', () => {
    let open = 0;
    let largest = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (grid.costs[i] > 0) open++;
      if (grid.costs[i] > 0 && comp.labels[i] === comp.largest) largest++;
    }
    expect(open).toBeGreaterThan(0);
    expect(largest / open).toBeGreaterThanOrEqual(0.9);
  });

  test('PMC 스폰 130개는 모두 30m 안에서 큰 연결 지역에 닿는다', () => {
    const map = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === 'interchange')!;
    const spawns = map.spawns.filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'));
    expect(spawns).toHaveLength(130);
    const far = spawns.filter((s) => {
      const { sx, sy } = gameToSvg(INTERCHANGE.config, s.position.x, s.position.z);
      return !near(sx, sy, 30);
    });
    expect(far.map((s) => s.position)).toEqual([]);
  });

  // 영역 미션(넓은 zone)의 진입점은 경계 둘레에서 뽑으므로 위험 구역·경계 밖에 떨어질 수 있다. 그런 진입점은 목표마다 하나 이상만 닿으면 된다.
  test('루트 미션 지점은 모두 30m 안에서 큰 연결 지역에 닿는다(지도 밖 점, 영역 진입점 제외). 영역 미션은 진입점 하나 이상이 닿는다', () => {
    const data = buildMapData(raw, { map: INTERCHANGE });
    const { width, height } = INTERCHANGE.config.viewBox;
    const objectives = data.quests.flatMap((q) => q.objectives).filter((o) => o.kind === 'route');
    const entry = new Set(objectives.filter((o) => o.area).flatMap((o) => o.candidates));
    const points = data.pois.filter((p) => p.kind === 'objective' && !entry.has(p.id) && p.sx >= 0 && p.sy >= 0 && p.sx <= width && p.sy <= height);
    expect(points.length).toBeGreaterThan(0);
    expect(points.filter((p) => !near(p.sx, p.sy, 30)).map((p) => `${p.id} ${p.label}`)).toEqual([]);
    const areas = objectives.filter((o) => o.area);
    expect(areas.length).toBeGreaterThan(0);
    const stuck = areas.filter((o) => !o.candidates.some((id) => near(data.pois[id].sx, data.pois[id].sy, 30)));
    expect(stuck.map((o) => o.description)).toEqual([]);
  });

  test('가장자리 위험 구역(Danger) 칸은 모두 막힘', () => {
    const danger = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), INTERCHANGE.config.viewBox, [{ ids: ['Danger'], cost: 10 }], 1);
    let cells = 0;
    let open = 0;
    for (let i = 0; i < danger.costs.length; i++) {
      if (danger.costs[i] === 0) continue;
      cells++;
      if (grid.costs[i] > 0) open++;
    }
    expect(cells).toBeGreaterThan(1000);
    expect(open).toBe(0);
  });

  // 사용자 판정 2026-11-14: 서쪽 Rocks는 올라갈 수 있다 → 평지 10.
  test('서쪽 Rocks 칸은 물·가장자리 Danger 띠가 아니면 모두 통과(10)', () => {
    const rocks = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), INTERCHANGE.config.viewBox, [{ ids: ['Rocks'], cost: 10 }], 1);
    const water = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), INTERCHANGE.config.viewBox, [{ ids: ['Water', 'Danger'], cost: 10 }], 1);
    let cells = 0;
    let bad = 0;
    for (let i = 0; i < rocks.costs.length; i++) {
      if (rocks.costs[i] === 0 || water.costs[i] > 0) continue;
      cells++;
      if (grid.costs[i] === 0) bad++;
    }
    expect(cells).toBeGreaterThan(1000);
    expect(bad / cells).toBeLessThan(0.01); // 담장 선이 겹친 칸만 막힘
  });

  // 검토 I1: 합친 몰 사각형 둘레의 진입점 중 원래 zone 밖(주차장)에 놓인 점은 쓰지 않는다.
  test('「도발」 몰 사격 영역의 진입점은 모두 원래 zone 경계 1m 안', () => {
    const data = buildMapData(raw, { map: INTERCHANGE });
    const id = '639a76e3e4aa7349085cb6e3';
    const obj = data.quests.flatMap((q) => q.objectives).find((o) => o.id === id)!;
    const rawObj = Object.values(raw.tasks.data.tasks).flatMap((t) => t.objectives).find((o) => o.id === id)!;
    const mapId = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === 'interchange')!.id;
    const zones = (rawObj.zones ?? []).filter((z, i, all) => z.map === mapId && z.outline && all.findIndex((y) => y.id === z.id) === i);
    expect(zones).toHaveLength(3);
    const boxes = zones.map((z) => {
      const pts = z.outline!.map((p) => gameToSvg(INTERCHANGE.config, p.x, p.z));
      const xs = pts.map((p) => p.sx);
      const ys = pts.map((p) => p.sy);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    const dist = (x: number, y: number) =>
      Math.min(...boxes.map((b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1))));
    expect(obj.candidates.length).toBeGreaterThanOrEqual(8);
    const off = obj.candidates.filter((c) => dist(data.pois[c].sx, data.pois[c].sy) > 1.2);
    expect(off.map((c) => `#${c} ${data.pois[c].sx},${data.pois[c].sy}`)).toEqual([]);
  });

  test('표의 탈출구·트랜짓 이름이 원본과 모두 맞는다', () => {
    expect(curatedTableMismatches(raw, INTERCHANGE)).toEqual([]);
  });

  test('조건 없는 탈출구는 Emercom Checkpoint와 Railway Exfil 둘', () => {
    const data = buildMapData(raw, { map: INTERCHANGE });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual([
      'ex_interchange_pmc_emercom',
      'ex_interchange_pmc_railway',
    ]);
    expect(exits.find((p) => p.exitKey === 'ex_interchange_pmc_auto')?.conditionReason).toContain('20,000루블');
    expect(exits.find((p) => p.exitKey === 'Hole Exfill')).toBeUndefined(); // 사용자 판정 2026-11-14: 없어진 탈출구
    expect(exits.find((p) => p.exitKey === 'ex_interchange_coop_basement')?.conditionReason).toContain('Goshan에서 지하 주차장 계단으로 내려감');
    expect(data.transits.every((t) => t.condition?.startsWith('레이드 시작 1분 후'))).toBe(true);
  });
});

// 공용 코드(build-quest-data): 영역 zone이 여러 개 붙어 있으면 하나로 합친다(인터체인지 몰 안 사격 미션 = 몰을 덮는 사각형 3개).
describe('붙어 있는 영역 zone 합치기', () => {
  const rect = (id: string, x0: number, z0: number, x1: number, z1: number) => ({
    id,
    map: 'm',
    position: { x: (x0 + x1) / 2, y: 33, z: (z0 + z1) / 2 },
    outline: [
      { x: x0, y: 30, z: z0 },
      { x: x1, y: 30, z: z0 },
      { x: x1, y: 30, z: z1 },
      { x: x0, y: 30, z: z1 },
    ],
  });
  test('zone 하나는 그대로', () => {
    const one = [rect('a', 0, 0, 50, 50)];
    expect(mergeAreaZones(one)).toBe(one);
  });
  test('맞닿거나 10m 안에 있는 zone들은 모두를 감싸는 사각형 하나', () => {
    const merged = mergeAreaZones([rect('a', 0, 0, 100, 60), rect('b', -20, 65, 120, 200), rect('c', 0, 205, 100, 260)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('a+b+c');
    expect(merged[0].outline!.map((p) => [p.x, p.z])).toEqual([[-20, 0], [120, 0], [120, 260], [-20, 260]]);
    expect(merged[0].position).toEqual({ x: 50, y: 33, z: 130 });
  });
  test('진입점은 원래 zone 어느 하나의 경계 1m 안에 있는 것만 남긴다', () => {
    const zones = [rect('a', 0, 0, 100, 60), rect('b', -20, 65, 120, 200)];
    const pts = [
      { x: 50, z: 0 }, // a 위쪽 변
      { x: -20, z: 100 }, // b 왼쪽 변
      { x: -20, z: 0 }, // 합친 사각형 모서리: a에서 20m 밖
      { x: 100.5, z: 30 }, // a 오른쪽 변 0.5m 밖
    ];
    expect(entriesOnZones(pts, zones)).toEqual([{ x: 50, z: 0 }, { x: -20, z: 100 }, { x: 100.5, z: 30 }]);
  });
  test('떨어진 zone이 있으면 합치지 않는다', () => {
    const zones = [rect('a', 0, 0, 50, 50), rect('b', 200, 200, 260, 260)];
    expect(mergeAreaZones(zones)).toBe(zones);
  });
});
