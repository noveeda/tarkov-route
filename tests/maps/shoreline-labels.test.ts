import { SHORELINE, SHORELINE_LABELS } from '../../src/maps/shoreline.ts';
import { gameToSvg } from '../../src/engine/coords.ts';

test('지명 라벨 20개는 모두 지도 그림 안에 놓인다', () => {
  expect(SHORELINE_LABELS).toHaveLength(20);
  for (const l of SHORELINE_LABELS) {
    const { sx, sy } = gameToSvg(SHORELINE, l.x, l.z);
    expect(sx).toBeGreaterThanOrEqual(0);
    expect(sx).toBeLessThanOrEqual(SHORELINE.viewBox.width);
    expect(sy).toBeGreaterThanOrEqual(0);
    expect(sy).toBeLessThanOrEqual(SHORELINE.viewBox.height);
  }
});

test('리조트 건물 라벨은 서관이 동관보다 지도 왼쪽(sx가 작음)에 온다', () => {
  const at = (t: string) => {
    const l = SHORELINE_LABELS.find((x) => x.text === t)!;
    return gameToSvg(SHORELINE, l.x, l.z);
  };
  expect(at('서관').sx).toBeLessThan(at('동관').sx);
});
