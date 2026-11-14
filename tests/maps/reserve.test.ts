// 리저브 맵 설정·비용 격자·탈출구 표(계획 2026-11-13-map-batch 작업 1).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents, type Components } from '../../src/engine/components';
import { gameToSvg } from '../../src/engine/coords';
import { costAt, type CostGrid } from '../../src/engine/grid';
import { findMap } from '../../src/maps/registry';
import { RESERVE, RESERVE_LABELS, reserveFloorOf } from '../../src/maps/reserve';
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

test('ROUTE_MAPS에 reserve가 있다', () => {
  expect(ROUTE_MAPS.reserve).toBe(RESERVE);
});

// 일부러 리저브 설정을 바꿨다면 생성물을 확인하고 아래 해시를 고친다.
// 71efd9f587ab1c45 → 6dd63594b89b9702: 벙커 범위 윗끝을 -8.5로 눌러 지상 스폰 2(벙커 입구)가 지상이 됨 + undergroundSpawnNote 추가.
// 생성물은 지점 2개의 층만 지하 → 지상(스폰 2, Bunker hermetic door 탈출구). 나머지 그대로.
test('리저브 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  expect(sha(JSON.stringify(canon(RESERVE)))).toBe('6dd63594b89b9702');
});

test('평면은 svgBounds(592×546)이고 그림 범위(svgBounds)를 좌표 변환에 넘긴다', () => {
  expect(RESERVE.config.viewBox).toEqual({ width: 592, height: 546 });
  expect(RESERVE.config.svgBounds).toEqual(findMap('reserve')!.svgBounds);
});

test('층은 tarkov.dev 리저브 층 범위(높이·사각형)로 정한다. 위층부터, 벙커는 지하', () => {
  expect(reserveFloorOf({ x: -120, y: 7, z: 60 })).toBe('4층'); // White Pawn, 5층 5~9.5(4층으로 표시)
  expect(reserveFloorOf({ x: -120, y: 3, z: 60 })).toBe('4층'); // White Pawn, 4층 2.23~5
  expect(reserveFloorOf({ x: -120, y: 0, z: 60 })).toBe('3층'); // 3층 -0.64~2.23
  expect(reserveFloorOf({ x: -120, y: -2, z: 60 })).toBe('2층'); // 2층 -3.5~-0.64
  expect(reserveFloorOf({ x: 60, y: -10, z: -150 })).toBe('지하'); // 벙커 -7.27 이하
  expect(reserveFloorOf({ x: 200, y: -5, z: 200 })).toBe('지상');
  expect(RESERVE.floorOf).toBe(reserveFloorOf);
});

// 스폰 층 확인(2026-11-14). 벙커 범위 중 윗끝이 낮은 지상 바닥(-5~-7.3)에 걸친 것은 지상 스폰까지 지하로 잡는다.
// 리저브 스폰 높이는 -9.5 ~ -7.3 사이가 비어 있다(지상 -7.3 이상, 지하 -9.5 이하). 그래서 낮은 지대의 벙커 범위는 -8.5 아래만 지하로 본다.
test('낮은 지대의 벙커 범위는 -8.5 아래만 지하다. 지상 스폰이 지하로 잡히지 않는다', () => {
  expect(reserveFloorOf({ x: 64, y: -6.9, z: -172 })).toBe('지상'); // 스폰 2, 벙커 입구 사각형(-7.27~-3.2) 안 지상
  expect(reserveFloorOf({ x: 68, y: -7.3, z: -168 })).toBe('지상'); // 같은 무리, 벙커 -7.27 이하 범위에 걸치던 지상
  expect(reserveFloorOf({ x: 149, y: -5.9, z: 41 })).toBe('지상'); // 북동 사각형(-11~-4.6) 안 지상 바닥
  expect(reserveFloorOf({ x: 146, y: -10.8, z: 38 })).toBe('지하'); // 스폰 11, 같은 자리 상자·잡템이 -10 높이
  expect(reserveFloorOf({ x: -115, y: -10.4, z: 76 })).toBe('지하'); // 스폰 14, 같은 자리 상자 -10 높이
  expect(reserveFloorOf({ x: 60, y: -10, z: -150 })).toBe('지하');
});

test('북쪽 언덕(지상 19~23)의 벙커 범위는 그대로다. 높이 12.6 스폰은 지하, 19 이상은 지상', () => {
  expect(reserveFloorOf({ x: -28, y: 12.6, z: 183 })).toBe('지하'); // 스폰 15, 주변 잠긴 문 19.7~23.4, 상자 19~23
  expect(reserveFloorOf({ x: -28, y: 19, z: 183 })).toBe('지상');
  expect(reserveFloorOf({ x: -76, y: 21.3, z: 193 })).toBe('지상'); // 스폰 16
});

test('지명 라벨은 registry 리저브 라벨과 위치·이름이 같고 모두 지도 안에 놓인다', () => {
  const reg = findMap('reserve')!.labels;
  expect(RESERVE.labels).toBe(RESERVE_LABELS);
  expect(RESERVE_LABELS.map((l) => [l.x, l.z, l.text])).toEqual(reg.map((l) => [l.position[0], l.position[1], l.text]));
  for (const l of RESERVE_LABELS) {
    const { sx, sy } = gameToSvg(RESERVE.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(RESERVE.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(RESERVE.config.viewBox.height);
  }
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_DIR = 'data/raw/json';
const RAW_SVG = 'data/raw/Reserve.svg';
describe.skipIf(!existsSync(`${RAW_DIR}/maps.json`))('리저브 탈출구·맵 이동 표(실데이터)', () => {
  const raw = readBundle(RAW_DIR);

  test('표의 탈출구·트랜짓 이름이 원본 PMC 탈출구와 모두 맞는다', () => {
    expect(curatedTableMismatches(raw, RESERVE)).toEqual([]);
  });

  test('PMC가 쓰는 탈출구 7개는 모두 조건부다(EFT Library). 조건 없는 탈출구로 루트를 끝내지 않는다', () => {
    const data = buildMapData(raw, { map: RESERVE });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.map((p) => p.exitKey).sort()).toEqual([
      'Alpinist',
      'EXFIL_Bunker',
      'EXFIL_Bunker_D2',
      'EXFIL_ScavCooperation',
      'EXFIL_Train',
      'EXFIL_vent',
      'reserve_secret_minefield',
    ]);
    expect(exits.filter((p) => !p.conditional)).toEqual([]);
    for (const p of exits) expect(p.conditionReason).toBeTruthy();
    expect(data.transits).toHaveLength(3);
    expect(data.transits.every((t) => t.condition?.startsWith('레이드 시작 1분 후'))).toBe(true);
  });
});

describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_DIR}/maps.json`))('리저브 비용 격자(실데이터)', () => {
  let grid: CostGrid;
  let comp: Components;
  const raw = readBundle(RAW_DIR);
  const rawMap = Object.values(raw.maps.data.maps).find((m) => m.normalizedName === 'reserve')!;
  beforeAll(() => {
    grid = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), RESERVE.config.viewBox, RESERVE.paintOrder, 1);
    comp = walkableComponents(grid);
  }, 60_000);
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

  test('격자 크기는 평면 크기(592×546)', () => {
    expect([grid.width, grid.height]).toEqual([592, 546]);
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

  test('가장 큰 연결 지역은 모두 Terrains(지도 경계) 안이다 — 경계 밖 도로·철길과 이어지지 않는다', () => {
    const terrain = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), RESERVE.config.viewBox, [{ ids: ['Terrains'], cost: 10 }], 1);
    let outside = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (grid.costs[i] > 0 && comp.labels[i] === comp.largest && terrain.costs[i] === 0) outside++;
    }
    expect(outside).toBe(0);
  }, 60_000);

  test('PMC 스폰은 모두 30m 안에서 큰 연결 지역에 닿는다', () => {
    const spawns = rawMap.spawns.filter((s) => (s.sides.includes('pmc') || s.sides.includes('all')) && s.categories.includes('player'));
    expect(spawns.length).toBe(79);
    const far = spawns.filter((s) => {
      const { sx, sy } = gameToSvg(RESERVE.config, s.position.x, s.position.z);
      return !near(sx, sy, 30);
    });
    expect(far.map((s) => s.position)).toEqual([]);
  });

  test('루트 미션 지점은 모두 30m 안에서 큰 연결 지역에 닿는다', () => {
    const data = buildMapData(raw, { map: RESERVE });
    const routeIds = new Set(
      data.quests.flatMap((q) => q.objectives).filter((o) => o.kind === 'route').flatMap((o) => o.candidates),
    );
    const pts = data.pois.filter((p) => p.kind === 'objective' && routeIds.has(p.id));
    expect(pts.length).toBeGreaterThan(0);
    expect(pts.filter((p) => !near(p.sx, p.sy, 30)).map((p) => `${p.id} ${p.label}`)).toEqual([]);
  });

  test('지뢰밭(hazards minefield) 안의 칸은 모두 막힘(0)', () => {
    // hazards는 빌드 스크립트 원본 타입에 없어서(공용 파일을 고치지 않으려고) 여기서만 타입을 붙인다.
    type Hazard = { hazardType: string; outline: Array<{ x: number; z: number }> };
    const hazards = (rawMap as unknown as { hazards: Hazard[] }).hazards;
    const fields = hazards.filter((h) => h.hazardType === 'minefield');
    expect(fields.length).toBeGreaterThan(0);
    for (const h of fields) {
      const poly = h.outline.map((p) => gameToSvg(RESERVE.config, p.x, p.z));
      const inside = (x: number, y: number) => {
        let c = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[i];
          const b = poly[j];
          if (a.sy > y !== b.sy > y && x < ((b.sx - a.sx) * (y - a.sy)) / (b.sy - a.sy) + a.sx) c = !c;
        }
        return c;
      };
      // 지뢰밭 남쪽 변은 Terrains 경계와 거의 겹친다. 래스터화로 경계 칸이 1m 안쪽에 걸리는 것은 허용한다.
      const edgeDist = (x: number, y: number) => {
        let best = Infinity;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[j];
          const b = poly[i];
          const dx = b.sx - a.sx;
          const dy = b.sy - a.sy;
          const t = Math.max(0, Math.min(1, ((x - a.sx) * dx + (y - a.sy) * dy) / (dx * dx + dy * dy)));
          best = Math.min(best, Math.hypot(x - a.sx - t * dx, y - a.sy - t * dy));
        }
        return best;
      };
      const open: string[] = [];
      for (let row = 0; row < grid.height; row++) {
        for (let col = 0; col < grid.width; col++) {
          const x = col + 0.5;
          const y = row + 0.5;
          if (inside(x, y) && edgeDist(x, y) > 1 && costAt(grid, col, row) > 0) open.push(`${col},${row}`);
        }
      }
      expect(open).toEqual([]);
    }
  });
});
