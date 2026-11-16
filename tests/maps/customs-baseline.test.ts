// 커스텀이 조용히 바뀌지 않게 막는 시험(우드 계획 Review Focus 5). 쇼어라인 기준 시험과 같은 방식이다.
// 기준값은 우드를 더하기 전 main(55e54ee)의 생성물(public/data/customs)과 같음을 확인한 값이다.
// 일부러 커스텀을 바꿨다면: npm run build:data -- --map customs 뒤 생성물을 확인하고 아래 해시를 고친다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, readBundle } from '../../scripts/build-quest-data';
import { loadQuestMaps, QUEST_LOCATIONS_PATH } from '../../scripts/quest-maps';
import { ROUTE_MAPS } from '../../src/maps/route-maps';

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);

// Set·Map·함수까지 순서가 정해진 JSON으로 바꾼다. 함수(층 판정)는 소스 문자열로 본다.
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

test('커스텀 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  expect(sha(JSON.stringify(canon(ROUTE_MAPS.customs)))).toBe('3f7b733e8767ea0e');
});

// 생성물 바이트 비교. 원본(data/raw)은 저장소에 없어서, 없으면 건너뛴다.
// 원본을 --refresh로 새로 받으면 커스텀이 그대로여도 해시가 달라질 수 있다. 그때는 main에서 같은 원본으로 만든 생성물과 비교해 고친다.
const RAW_SVG = 'data/raw/Customs.svg';
const RAW_JSON = 'data/raw/json';
describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_JSON}/maps.json`))('커스텀 생성물(실데이터)', () => {
  const route = ROUTE_MAPS.customs;

  test('cost-grid.bin이 기준과 바이트 단위로 같다', () => {
    const grid = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), route.config.viewBox, route.paintOrder, 1);
    expect(sha(grid.costs)).toBe('9b7a8ee05448c6cd');
  }, 120_000);

  test('tarkov.dev 기준(questMaps 없음) quests.json이 builtAt만 빼고 기준과 같다', () => {
    const { builtAt: _builtAt, ...data } = buildMapData(readBundle(RAW_JSON), { map: route });
    expect(sha(JSON.stringify(data))).toBe('c0e46986fb70d5b5');
  }, 60_000);

  // 위키 기준 수행 맵(설계 5.3-2)을 쓴 앱 생성물. 이 시험은 지금 체크아웃의 public/data/quest-locations.json(git 무시, build:locations가 위키에서 만든 파일)을 읽는다:
  // 파일이 없으면 건너뛰고, build:locations를 다시 돌려 위키 값이 바뀌면 코드가 그대로여도 해시가 바뀐다(그때는 문서 "앱 반영 영향"을 확인하고 고친다).
  // c0e46986fb70d5b5 → 2541a81fe076edc0: 위키 기준 적용(2026-11-16). 퀘스트 81 → 76, 루트 후보에서 빠진 목표 1(Hot Wheels, 위키 리저브).
  // 이유별 목록은 docs/superpowers/specs/2026-11-16-quest-locations.md "앱 반영 영향".
  test.skipIf(!existsSync(QUEST_LOCATIONS_PATH))('위키 기준 quests.json이 builtAt만 빼고 기준과 같다', () => {
    const { builtAt: _builtAt, ...data } = buildMapData(readBundle(RAW_JSON), { map: route, questMaps: loadQuestMaps() });
    expect(sha(JSON.stringify(data))).toBe('2541a81fe076edc0');
  }, 60_000);
});
