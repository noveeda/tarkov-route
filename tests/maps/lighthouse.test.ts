import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { walkableComponents } from '../../src/engine/components.ts';
import { gameToSvg } from '../../src/engine/coords.ts';
import { LIGHTHOUSE, LIGHTHOUSE_LABELS } from '../../src/maps/lighthouse.ts';
import { findMap } from '../../src/maps/registry.ts';
import { ROUTE_MAPS } from '../../src/maps/route-maps.ts';

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);

// Set·함수까지 순서가 정해진 JSON으로 바꾼다(shoreline-baseline.test.ts와 같은 방식).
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

test('등대가 루트 맵 표에 있다', () => {
  expect(ROUTE_MAPS.lighthouse).toBe(LIGHTHOUSE);
  expect(LIGHTHOUSE.hasFloors).toBe(false);
});

test('등대에는 tarkov.dev 층 레이어가 없어서 모두 지상이다', () => {
  expect(LIGHTHOUSE.floorOf({ x: 0, y: 50, z: 0 })).toBe('지상');
  expect(LIGHTHOUSE.floorOf({ x: -100, y: -5, z: -800 })).toBe('지상');
});

test('지명 라벨은 registry 등대 라벨 22개와 위치·이름이 같고 모두 지도 안에 놓인다', () => {
  const reg = findMap('lighthouse')!.labels;
  expect(LIGHTHOUSE_LABELS).toHaveLength(22);
  expect(LIGHTHOUSE.labels).toBe(LIGHTHOUSE_LABELS);
  expect(LIGHTHOUSE_LABELS.map((l) => [l.x, l.z])).toEqual(reg.map((l) => [l.position[0], l.position[1]]));
  expect(LIGHTHOUSE_LABELS.map((l) => l.text)).toEqual(reg.map((l) => l.text));
  for (const l of LIGHTHOUSE_LABELS) {
    const { sx, sy } = gameToSvg(LIGHTHOUSE.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(LIGHTHOUSE.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(LIGHTHOUSE.config.viewBox.height);
  }
});

test('등대 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 스폰 묶음 반경)은 기준 그대로', () => {
  // 일부러 바꿨다면 생성물을 확인하고 이 해시를 고친다.
  expect(sha(JSON.stringify(canon(LIGHTHOUSE)))).toBe('37c32d9918abcec2');
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_DIR = 'data/raw/json';
const RAW_SVG = 'data/raw/Lighthouse.svg';
describe.skipIf(!existsSync(`${RAW_DIR}/maps.json`) || !existsSync(RAW_SVG))('등대 실데이터', () => {
  const raw = readBundle(RAW_DIR);
  const svg = readFileSync(RAW_SVG, 'utf8');
  const vb = LIGHTHOUSE.config.viewBox;
  const grid = buildCostGrid(svg, vb, LIGHTHOUSE.paintOrder, 1);
  const comp = walkableComponents(grid);
  const data = buildMapData(raw, { map: LIGHTHOUSE });

  test('표의 탈출구·트랜짓 이름이 원본과 모두 맞는다', () => {
    expect(curatedTableMismatches(raw, LIGHTHOUSE)).toEqual([]);
  });

  // 사용자 판정(2026-11-14): Armored Train은 조건 없는 탈출구로 두고 안내 문구를 붙인다.
  test('조건 없는 탈출구는 Southern Road, Northern Checkpoint, Path to Shoreline, Armored Train(안내 문구)', () => {
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual([
      'Coastal_South_Road',
      'EXFIL_Train',
      'Nothern_Checkpoint',
      'Shorl_free',
    ]);
    expect(exits.find((p) => p.exitKey === 'EXFIL_Train')?.note).toBe('레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승');
    expect(exits.filter((p) => p.note).map((p) => p.exitKey)).toEqual(['EXFIL_Train']);
    expect(exits.find((p) => p.exitKey === 'Alpinist_light')?.conditionReason).toBe(
      'Red Rebel 얼음도끼(RR)와 Paracord 필요 · 방탄조끼 미착용',
    );
    expect(exits.find((p) => p.exitKey === 'lighthouse_secret_minefield')?.conditionReason).toContain('Minefield map');
  });

  test('맵 이동: 해안선·리저브·우드는 조건 없음, 쇄빙선은 Sudak-Tudak', () => {
    const byTarget = Object.fromEntries(data.transits.map((t) => [t.id, t.condition]));
    expect(data.transits).toHaveLength(4);
    expect(Object.values(byTarget).filter((c) => c === '조건 없음')).toHaveLength(3);
    expect(Object.values(byTarget).filter((c) => c?.includes('Sudak-Tudak'))).toHaveLength(1);
  });

  // 사용자 판정(2026-11-14): 섬 미션에는 Digital secure DSP radio transmitter 소지가 필요하다.
  test('Lightkeeper Island 미션 2개에만 DSP 송신기 소지품이 붙는다', () => {
    const carry = data.quests.flatMap((q) => q.objectives.filter((o) => o.carryItems).map((o) => [o.id, o.carryItems]));
    const dsp = [{ id: '62e910aaf957f2915e0a5e36', name: 'Digital secure DSP radio transmitter', count: 1 }];
    expect(carry.sort()).toEqual([
      ['62863b9ae5b4f5010e0d30c8', dsp],
      ['63ac19f9de609574d97adf78', dsp],
    ]);
  });

  test('가장 큰 연결 지역이 통과 칸의 90% 이상', () => {
    let passable = 0;
    let inLargest = 0;
    for (let i = 0; i < grid.costs.length; i++) {
      if (grid.costs[i] === 0) continue;
      passable++;
      if (comp.labels[i] === comp.largest) inLargest++;
    }
    expect(comp.largest).toBeGreaterThanOrEqual(0);
    expect(inLargest / passable).toBeGreaterThanOrEqual(0.9);
  });

  // 지점에서 30 m 안에 가장 큰 덩어리의 통과 칸이 있는가.
  const nearLargest = (sx: number, sy: number) => {
    const r = 30;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const c = Math.floor(sx) + dx;
        const y = Math.floor(sy) + dy;
        if (c < 0 || y < 0 || c >= grid.width || y >= grid.height) continue;
        const i = y * grid.width + c;
        if (grid.costs[i] !== 0 && comp.labels[i] === comp.largest) return true;
      }
    }
    return false;
  };

  test('PMC 스폰·탈출구 전부가 30 m 안에서 큰 연결 지역에 닿는다', () => {
    const points = data.pois.filter((p) => p.kind !== 'objective');
    expect(points.filter((p) => p.kind === 'spawn').length).toBeGreaterThan(0);
    const far = points.filter((p) => !nearLargest(p.sx, p.sy)).map((p) => `${p.id} ${p.kind} ${p.label}`);
    expect(far).toEqual([]);
  });

  // 루트 미션은 후보 지점 중 하나라도 닿으면 된다(영역 미션 진입점 일부는 바다 위에 생긴다: 인구과잉 3/16).
  // Lightkeeper Island 미션도 지뢰밭 사이 길(사용자 판정 2026-11-14)로 닿는다.
  test('루트 미션마다 후보 지점 하나 이상이 30 m 안에서 큰 연결 지역에 닿는다(섬 미션 포함)', () => {
    const unreachable = data.quests.flatMap((q) =>
      q.objectives
        .filter((o) => o.kind === 'route' && !o.candidates.some((id) => nearLargest(data.pois[id].sx, data.pois[id].sy)))
        .map((o) => o.id),
    );
    expect(unreachable).toEqual([]);
  });

  // 섬으로 가는 지뢰밭 사이 길(사용자 판정 2026-11-14)만 열고, 나머지 지뢰밭 칸은 모두 0.
  test('지뢰밭(mines) 칸은 섬 가는 길을 빼고 모두 0', () => {
    const mines = buildCostGrid(svg, vb, [{ ids: ['mines'], cost: 10 }], 1);
    let count = 0;
    const open: Array<[number, number]> = [];
    for (let i = 0; i < mines.costs.length; i++) {
      if (mines.costs[i] === 0) continue;
      count++;
      if (grid.costs[i] !== 0) open.push([i % grid.width, Math.floor(i / grid.width)]);
    }
    expect(count).toBeGreaterThan(1000);
    expect(open.length).toBeGreaterThan(100);
    // 열린 칸은 모두 섬 앞 지뢰밭(SVG x 190~330, y 1495~1535) 안의 길이고 폭은 좁다.
    expect(open.filter(([x, y]) => x < 190 || x > 330 || y < 1495 || y > 1535)).toEqual([]);
    expect(open.length).toBeLessThan(1000);
  });
});
