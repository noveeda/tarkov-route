import { existsSync } from 'node:fs';
import { buildMapData, curatedTableMismatches, readBundle } from '../../scripts/build-quest-data';
import { gameToSvg } from '../../src/engine/coords.ts';
import { CUSTOMS, CUSTOMS_LABELS, customsFloorOf } from '../../src/maps/customs.ts';
import { findMap } from '../../src/maps/registry.ts';

test('층은 tarkov.dev 커스텀 층 범위(높이·사각형)로 정한다. 위층부터 본다', () => {
  expect(customsFloorOf({ x: 200, y: 4, z: 150 })).toBe('2층'); // 기숙사, 2층 2.7~6.5
  expect(customsFloorOf({ x: 200, y: 8, z: 150 })).toBe('3층'); // 기숙사, 3층 5.7 이상
  expect(customsFloorOf({ x: 260, y: 20, z: -40 })).toBe('4층'); // 4층 11.2~54.7
  expect(customsFloorOf({ x: 110, y: -3, z: -50 })).toBe('지하'); // 지하 범위 안, 0.5 이하
  expect(customsFloorOf({ x: 0, y: 10, z: 0 })).toBe('지상'); // 어느 층 범위에도 없음
  expect(CUSTOMS.floorOf).toBe(customsFloorOf);
});

test('지명 라벨은 registry 커스텀 라벨 24개와 위치가 같고 모두 지도 안에 놓인다', () => {
  const reg = findMap('customs')!.labels;
  expect(CUSTOMS_LABELS).toHaveLength(24);
  expect(CUSTOMS.labels).toBe(CUSTOMS_LABELS);
  expect(CUSTOMS_LABELS.map((l) => [l.x, l.z])).toEqual(reg.map((l) => [l.position[0], l.position[1]]));
  for (const l of CUSTOMS_LABELS) {
    const { sx, sy } = gameToSvg(CUSTOMS.config, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(CUSTOMS.config.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(CUSTOMS.config.viewBox.height);
  }
  // 사용자 판정(2026-11-13): 커스텀 지명은 모두 tarkov.dev 원래 이름(영어)으로 둔다.
  expect(CUSTOMS_LABELS.map((l) => l.text)).toEqual(reg.map((l) => l.text));
});

test('탈출구·맵 이동 조건 문구의 커스텀 지명도 영어다', () => {
  const texts = [...Object.values(CUSTOMS.exitRequirements), ...Object.values(CUSTOMS.transitConditions)].join(' | ');
  expect(texts).not.toMatch(/창고|구주유소|신주유소|기숙사|빅레드|트레일러/);
});

// 실데이터(data/raw는 저장소에 없다. 없으면 건너뛴다).
const RAW_DIR = 'data/raw/json';
describe.skipIf(!existsSync(`${RAW_DIR}/maps.json`))('커스텀 탈출구·맵 이동 표(실데이터)', () => {
  const raw = readBundle(RAW_DIR);

  test('표의 탈출구·트랜짓 이름이 원본과 모두 맞는다', () => {
    expect(curatedTableMismatches(raw, CUSTOMS)).toEqual([]);
  });

  test('모든 탈출구에 붙은 원본 스위치(창고 4 레버)는 조건으로 보지 않는다. 조건 없는 탈출구 3개', () => {
    const data = buildMapData(raw, { map: CUSTOMS });
    const exits = data.pois.filter((p) => p.kind === 'exit');
    expect(exits.filter((p) => !p.conditional).map((p) => p.exitKey).sort()).toEqual([
      'ex_customs_pmc_crossroads',
      'ex_customs_pmc_trailerpark',
      'ex_customs_pmc_zb1011',
    ]);
    expect(exits.map((p) => p.exitKey)).not.toContain('RUAF Roadblock');
    expect(exits.find((p) => p.exitKey === 'ex_customs_pmc_auto')?.conditionReason).toContain('20,000루블');
    for (const p of exits.filter((x) => x.conditional)) expect(p.conditionReason).not.toContain('스위치 필요');
    expect(data.transits.every((t) => t.condition?.startsWith('레이드 시작 1분 후'))).toBe(true);
  });
});
