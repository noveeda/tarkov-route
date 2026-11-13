import type { Floor } from '../data/types.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';
import { SHORELINE_LANDMARKS } from './shoreline-resort.ts';

export type { LayerRule, MapConfig, MapLabel } from './route-maps.ts';

// 출처: tarkov-dev maps.json (Shoreline)
export const SHORELINE: MapConfig = {
  id: 'shoreline',
  svgUrl: '/data/shoreline/map.svg',
  bounds: [[504, -415], [-1056, 618]],
  rotation: 180,
  viewBox: { width: 1559.5717, height: 1032.4935 },
};

// 탈출구·맵 이동 조건 표. 출처: EFT Library(eftlibrary.com/map-of-tarkov/shoreline), 2026-11-10 확인.
// 어떤 탈출구가 있고 조건이 무엇인지는 이 표를 따른다. 위치는 tarkov.dev 원본 그대로다.
// 원본의 PMC 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다. 어긋나면 build:quests가 멈춘다
// (원본을 다시 받았을 때 이름이 바뀌거나 새 탈출구가 생긴 경우). EFT Library를 다시 확인하고 표를 고친다.

// 조건 없는 탈출구.
export const SHORELINE_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set([
  'Tunnel',
  'Lighthouse_pass',
  'Road to Customs',
  'Road_at_railbridge',
]);

// 지금 게임에 없거나 PMC가 쓸 수 없는 탈출구. 지점으로 만들지 않는다. 키는 탈출구 원본 name.
// Alpinist = Cliff Descent.
export const SHORELINE_EXIT_EXCLUDED: ReadonlySet<string> = new Set(['Alpinist', 'Rock Passage', 'CCP Temporary']);

// 쇼어라인 퀘스트 목록에서 뺄 퀘스트. 키는 tarkov.dev task normalizedName.
// vitamins-bear(Vitamins): 화학 용기 찾기 목표가 팩토리·쇼어라인 둘 다에 걸려 쇼어라인 루트에 들어왔다. 사용자 요청으로 뺀다(2026-11-11).
// 원본에 USEC 쪽 Vitamins는 없다(2026-11-11 확인). 표의 이름이 원본에서 사라지면 build:quests가 멈춘다.
export const SHORELINE_QUEST_EXCLUDED: ReadonlySet<string> = new Set(['vitamins-bear']);

// 조건부 탈출구의 조건. 여기 있는 탈출구는 원본(switches, transferItem)에서 만든 이유 대신 이 문구만 쓴다.
// RedRebel_alp = Climber's Trail, Shorl_V-Ex = Road to North V-Ex, shoreline_secret_heartbeat = Mountain Bunker.
export const SHORELINE_EXIT_REQUIREMENTS: Record<string, string> = {
  RedRebel_alp: 'Red Rebel 아이스 픽 + 파라코드 · 방탄조끼 미장착',
  Smugglers_Trail_coop: '협동 탈출 (스캐브 + PMC)',
  'Pier Boat': '확률 개방 (초록 신호탄 = 열림)',
  'Shorl_V-Ex': '1인당 20,000루블 (최대 5명, 스캐브 카르마에 따라 변동) · 1회용',
  shoreline_secret_heartbeat: 'Heartbeat 암호 쪽지 필요',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
export const SHORELINE_TRANSIT_CONDITIONS: Record<string, string> = {
  lighthouse: '레이드 시작 1분 후 · 등대로 가는 길 탈출구 앞',
  icebreaker: '레이드 시작 1분 후 · 1인당 Sudak-Tudak 선박 수리 키트 (최대 3명) · 스토리 Boreas 진행으로 해금',
  'the-labyrinth': '레이드 시작 1분 후 · 1인당 출입 아이템 · 서관 지하, Knossos LLC 시설 키 필요',
  terminal: '레이드 시작 1분 후, 21:00~06:00 · 항구 인터폰에 출입 아이템 제시 필요',
};

// 맵 이동 이름을 겹화살표 왼쪽에 둘 트랜짓 id. 나머지는 아래에 둔다.
// 쇄빙선(51)은 아래에 두면 Pier Boat 표지에 깔린다. 줌 −1, −0.5, 0에서 겹친 넓이로 비교했다(2026-11-10).
export const SHORELINE_TRANSIT_LABEL_LEFT: ReadonlySet<string> = new Set(['51']);

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
export const SHORELINE_PAINT_ORDER: LayerRule[] = [
  { ids: ['Base_Terrain'], cost: 10 },
  { ids: ['Forest'], cost: 15 },
  { ids: ['Rocks'], cost: 0 },
  { ids: ['Water'], cost: 0 },
  {
    ids: [
      'Roads',
      'Roads_Unpaved',
      'Roads_Small',
      'Roads_Medium',
      'Path',
      'Pavement',
      'Pavement_over_Rocks',
      'Docks',
      'Railroad',
    ],
    cost: 10,
  },
  { ids: ['Small_Buildings', 'Medium_Buildings', 'Large_Buildings', 'Terminal'], cost: 20 },
  { ids: ['Floors-Locked-1', 'Powerline_Towers', 'Mines'], cost: 0 },
  { ids: ['Fences', 'Limit'], cost: 0, strokeWidth: 1.5 },
];

// 지도 지명 라벨. 위치(게임 x, z)는 tarkov-dev maps.json(MIT)의 Shoreline labels, 한국어 이름은 커뮤니티 통칭.
// kind: major = 큰 지역, area = 일반 지역, sub = 리조트 안 건물.

export const SHORELINE_LABELS: MapLabel[] = [
  { x: -258.2, z: -71.2, text: '리조트', kind: 'major' },
  { x: -215.8, z: 178.4, text: '변전소', kind: 'area' },
  { x: -189.3, z: 420, text: '주유소', kind: 'area' },
  { x: -496, z: 257, text: '기상관측소', kind: 'area' },
  { x: -708.9, z: 93.91, text: '라디오 타워', kind: 'area' },
  { x: 326, z: -118.5, text: '늪지대', kind: 'area' },
  { x: 418.4, z: 118, text: '빌리지', kind: 'area' },
  { x: 288, z: 144, text: '오두막', kind: 'area' },
  { x: 128, z: 93, text: '코티지', kind: 'area' },
  { x: -355, z: 188, text: '탱크 다리', kind: 'area' },
  { x: -338.6, z: 525, text: '선착장', kind: 'area' },
  { x: 216, z: 424, text: '스캐브 섬', kind: 'area' },
  { x: -96, z: -6, text: '버스 정류장', kind: 'area' },
  { x: 52, z: 134, text: '공사장', kind: 'area' },
  { x: -153, z: -290, text: '벙커', kind: 'area' },
  { x: -625, z: 484, text: '크레인', kind: 'area' },
  { x: -622, z: -202, text: '스캐브 농장', kind: 'area' },
  { x: -171, z: -83, text: '서관', kind: 'sub' },
  { x: -329, z: -83, text: '동관', kind: 'sub' },
  { x: -252, z: -146, text: '본관', kind: 'sub' },
];

// tarkov-dev src/data/maps.json의 쇼어라인 Underground 레이어 bounds. 두 모서리 [x, z]로 정한 축 정렬 사각형이다.
const UNDERGROUND_BOUNDS: [[number, number], [number, number]][] = [
  [[-137, -68], [-237, -104]], // 리조트 서관
  [[-234, -134], [-268, -163]], // 관리동
];

function inUnderground(x: number, z: number): boolean {
  return UNDERGROUND_BOUNDS.some(([[x1, z1], [x2, z2]]) =>
    x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && z >= Math.min(z1, z2) && z <= Math.max(z1, z2));
}

// tarkov-dev maps.json의 쇼어라인 층 레이어 높이값과 범위.
export function shorelineFloorOf({ x, y, z }: { x: number; y: number; z: number }): Floor {
  if (y >= 2) return '3층';
  if (y >= -1) return '2층';
  if (y <= -5 && inUnderground(x, z)) return '지하';
  return '지상';
}

// 쇼어라인의 PMC 스폰은 한 장소에 5개씩 몰려 있다(무리 지름 최대 19m). 20m 안끼리 이어 한 지점으로 합친다.
export const SHORELINE_ROUTE_MAP: RouteMap = {
  id: 'shoreline',
  config: SHORELINE,
  rawSvg: 'data/raw/Shoreline.svg',
  paintOrder: SHORELINE_PAINT_ORDER,
  exitUnconditional: SHORELINE_EXIT_UNCONDITIONAL,
  exitExcluded: SHORELINE_EXIT_EXCLUDED,
  exitRequirements: SHORELINE_EXIT_REQUIREMENTS,
  exitIgnoredSwitches: new Set(),
  transitConditions: SHORELINE_TRANSIT_CONDITIONS,
  transitLabelLeft: SHORELINE_TRANSIT_LABEL_LEFT,
  questExcluded: SHORELINE_QUEST_EXCLUDED,
  labels: SHORELINE_LABELS,
  landmarks: SHORELINE_LANDMARKS,
  floorOf: shorelineFloorOf,
  spawnClusterMeters: 20,
  hasFloors: true,
};
