// 쇼어라인이 조용히 바뀌지 않게 막는 시험(커스텀 계획 Review Focus 1).
// 기준값은 맵 일반화 전 main(a87d0c4)의 생성물과 같음을 확인한 값이다(원장 작업 1·4·5 해시 비교).
// 일부러 쇼어라인을 바꿨다면: npm run build:data -- --map shoreline 뒤 생성물을 확인하고 아래 해시를 고친다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildCostGrid } from '../../scripts/build-cost-grid';
import { buildMapData, readBundle } from '../../scripts/build-quest-data';
import { loadQuestMaps, QUEST_LOCATIONS_PATH } from '../../scripts/quest-maps';
import type { FloorsMeta } from '../../src/engine/layered';
import { bakeApplied, parseWalls } from '../../src/engine/walls';
import { ROUTE_MAPS } from '../../src/maps/route-maps';
import { RESORT_WALLS_PATH } from '../../src/maps/shoreline-resort';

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

test('쇼어라인 설정(칠하기 순서, 탈출구·맵 이동 표, 지명, 랜드마크, 층 판정, 스폰 묶음 반경)은 기준 그대로', () => {
  expect(sha(JSON.stringify(canon(ROUTE_MAPS.shoreline)))).toBe('208af4c322bc7e77');
});

// 생성물 바이트 비교. 원본(data/raw)과 층 격자 범위(public/data/shoreline/floors.json)는 저장소에 없어서, 없으면 건너뛴다.
// 원본을 --refresh로 새로 받으면 쇼어라인이 그대로여도 해시가 달라질 수 있다. 그때는 main에서 같은 원본으로 만든 생성물과 비교해 고친다.
const RAW_SVG = 'data/raw/Shoreline.svg';
const RAW_JSON = 'data/raw/json';
const FLOORS = 'public/data/shoreline/floors.json';
describe.skipIf(!existsSync(RAW_SVG) || !existsSync(`${RAW_JSON}/maps.json`) || !existsSync(FLOORS))(
  '쇼어라인 생성물(실데이터)',
  () => {
    const route = ROUTE_MAPS.shoreline;

    test('cost-grid.bin이 기준과 바이트 단위로 같다', () => {
      const ground = buildCostGrid(readFileSync(RAW_SVG, 'utf8'), route.config.viewBox, route.paintOrder, 1);
      const grid = bakeApplied(ground, 0, 0, parseWalls(readFileSync(RESORT_WALLS_PATH, 'utf8')), '1');
      expect(sha(grid.costs)).toBe('1d497cb2b00a3cb5');
    }, 120_000);

    const resortBounds = () => {
      const floors = JSON.parse(readFileSync(FLOORS, 'utf8')) as FloorsMeta;
      const l = floors.layers.find((x) => x.file !== null)!;
      const cs = floors.cellSize;
      return { x0: l.originCol * cs, y0: l.originRow * cs, x1: (l.originCol + l.width) * cs, y1: (l.originRow + l.height) * cs };
    };

    test('tarkov.dev 기준(questMaps 없음) quests.json이 builtAt만 빼고 기준과 같다', () => {
      const { builtAt: _builtAt, ...data } = buildMapData(readBundle(RAW_JSON), { resortBounds: resortBounds(), map: route });
      expect(sha(JSON.stringify(data))).toBe('e8ed837f64ae5f9d');
    }, 60_000);

    // 위키 기준 수행 맵(설계 5.3-2)을 쓴 앱 생성물. 이 시험은 지금 체크아웃의 public/data/quest-locations.json(git 무시, build:locations가 위키에서 만든 파일)을 읽는다:
    // 파일이 없으면 건너뛰고, build:locations를 다시 돌려 위키 값이 바뀌면 코드가 그대로여도 해시가 바뀐다(그때는 문서 "앱 반영 영향"을 확인하고 고친다).
    // e8ed837f64ae5f9d → 2b6047b88bf9363e: 위키 기준 적용(2026-11-16). 퀘스트 79 → 77, 위치 정보 없음 목표 1(공세적 정찰), 지점·거리 행렬 그대로.
    // 2b6047b88bf9363e → 1aa62add87cf31e4: 손 표 적용(사용자 사실 2026-11-16). 공세적 정찰이 쇼어라인 트랜짓 43(미궁 트랜짓, 지하)을 후보로 가져 위치 정보 없음 → 루트 후보.
    // 이유별 목록은 docs/superpowers/specs/2026-11-16-quest-locations.md "앱 반영 영향".
    test.skipIf(!existsSync(QUEST_LOCATIONS_PATH))('위키 기준 quests.json이 builtAt만 빼고 기준과 같다', () => {
      const { builtAt: _builtAt, ...data } = buildMapData(readBundle(RAW_JSON), { resortBounds: resortBounds(), map: route, questMaps: loadQuestMaps() });
      expect(sha(JSON.stringify(data))).toBe('1aa62add87cf31e4');
    }, 60_000);
  },
);
