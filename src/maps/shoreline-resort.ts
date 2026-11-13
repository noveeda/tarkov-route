import type { FloorKey } from '../engine/layered.ts';
import type { LayerRule } from './route-maps.ts';

// 쇼어라인 리조트 층 구조. 출처: tarkov.dev Shoreline.svg의 층 레이어(2026-11-11 확인).
// 리조트만 층 격자를 만든다. 다른 건물은 지상 평면 그대로다.

export const FLOOR_LABEL: Record<FloorKey, string> = { U: '지하', 1: '1층', 2: '2층', 3: '3층' };

// 아래에서 위로. 계단 링크는 이 순서로 이웃한 층끼리 잇는다.
export const FLOOR_ORDER: FloorKey[] = ['U', '1', '2', '3'];

// 층 격자 묶음의 층 순서. 0번은 기존 지상 격자(1층)이고 rules가 없다.
// 지하·2층·3층: 바닥 = 10, 잠긴 방 = 0(열쇠 반영은 범위 밖), 계단 = 10, 나머지 = 0.
export const RESORT_LAYERS: Array<{ key: FloorKey; rules: LayerRule[] | null }> = [
  { key: '1', rules: null },
  { key: 'U', rules: [{ ids: ['Floors-U'], cost: 10 }, { ids: ['Stairs-U'], cost: 10 }] },
  {
    key: '2',
    rules: [
      { ids: ['Floors-2'], cost: 10 },
      { ids: ['Floors-Locked-2'], cost: 0 },
      { ids: ['Stairs-2'], cost: 10 },
    ],
  },
  {
    key: '3',
    rules: [
      { ids: ['Floors-3'], cost: 10 },
      { ids: ['Floors-Locked-3'], cost: 0 },
      { ids: ['Stairs-3'], cost: 10 },
    ],
  },
];

// 리조트 벽·문 파일(큐레이션 데이터, 커밋한다). ?edit=walls 편집 도구가 이 파일에 저장한다.
export const RESORT_WALLS_PATH = 'src/maps/shoreline-resort-walls.json';

// 미션이 몰린 랜드마크. 줌 0 미만에서 반경 안의 미션 마커가 3곳 이상이면 마커 하나로 합친다.
// 중심은 게임 좌표(x, z), 반경은 m. 중심은 지명 표(SHORELINE_LABELS) 위치, 리조트는 층 격자 범위의 중심이다.
export type Landmark = { name: string; x: number; z: number; radius: number };
export const SHORELINE_LANDMARKS: Landmark[] = [
  { name: '리조트', x: -252.5, z: -117.5, radius: 130 }, // 층 격자 범위가 가로 243 m라 양 끝 건물까지 들도록 130
  { name: '선착장', x: -338.6, z: 525, radius: 70 },
  { name: '코티지', x: 128, z: 93, radius: 60 },
  { name: '기상관측소', x: -496, z: 257, radius: 60 },
  { name: '주유소', x: -189.3, z: 420, radius: 50 },
  { name: '늪지대', x: 326, z: -118.5, radius: 60 },
];
export const RESORT_LANDMARK = '리조트';

// 지도 그림(Shoreline.svg)의 맨 위 그룹. 지상 그림은 GROUND만, 층 그림은 그 층 그룹만 남긴다(build:floors).
export const GROUND_SVG_GROUP = 'Ground_Level';
export const FLOOR_SVG_GROUPS: Record<FloorKey, string> = { U: 'Underground_Level', 1: 'First_Floor', 2: 'Second_Floor', 3: 'Third_Floor' };
// 지도 화면이 쓰는 그림 주소(build:floors가 만든다).
export const GROUND_SVG_URL = '/data/shoreline/map-ground.svg';
export const floorSvgUrl = (key: FloorKey) => `/data/shoreline/map-floor-${key}.svg`;

// 층마다 계단을 그린 레이어. 서관·동관 계단은 defs의 Stairs-Common-W/E를 <use>로 다시 쓴다.
export const RESORT_STAIR_LAYERS: Record<FloorKey, string> = { U: 'Stairs-U', 1: 'Stairs-1', 2: 'Stairs-2', 3: 'Stairs-3' };

// 리조트 범위 = 지하·2층·3층 바닥·계단이 칠해진 범위 + 이만큼의 여유(m).
export const RESORT_MARGIN = 10;

// 계단 링크 비용(사용자 결정, 2026-11-11). 평지 비용 10 칸의 2m 이동과 같다.
export const STAIR_LINK_COST = 2;

// 같은 계단의 층별 중심, 링크 양 끝의 평면 거리 상한(m). 넘으면 build가 멈춘다(<use> transform 오류 방지).
export const STAIR_MAX_OFFSET = 3;

// SVG 좌표 사각형 [x0, y0, x1, y1]. 칸 중심이 안에 들면 그 계단 칸이다.
export type StairBox = [number, number, number, number];

// 계단 표. boxes는 그 계단이 그려진 층마다 하나다. 모든 층의 계단 칸은 정확히 한 상자에 들어야 한다(build 검사).
// 서관·동관은 계단이 두 개씩이다(사용자, 2026-11-11): 외측 하나, 내측 하나(위쪽 두 도형 + 아래 도형 하나).
// 본관: 1층 서쪽·동쪽 계단은 지하로, 가운데 계단은 2층으로 이어진다. 지하 도형은 x 756을 기준으로 서쪽·동쪽에 나눈다.
const ALL_FLOORS = (box: StairBox): Partial<Record<FloorKey, StairBox>> => ({ U: box, 1: box, 2: box, 3: box });
const UPPER_FLOORS = (box: StairBox): Partial<Record<FloorKey, StairBox>> => ({ 1: box, 2: box, 3: box });

export type ResortStair = { id: string; label: string; boxes: Partial<Record<FloorKey, StairBox>> };

export const RESORT_STAIRS: ResortStair[] = [
  { id: 'W-outer', label: '서관 외측 계단', boxes: ALL_FLOORS([640, 318, 660, 338]) },
  { id: 'W-inner', label: '서관 내측 계단', boxes: ALL_FLOORS([700, 308, 720, 338]) },
  { id: 'E-inner', label: '동관 내측 계단', boxes: UPPER_FLOORS([792, 308, 812, 338]) },
  { id: 'E-outer', label: '동관 외측 계단', boxes: UPPER_FLOORS([855, 318, 872, 338]) },
  { id: 'A-west', label: '본관 서쪽 계단', boxes: { U: [736, 250, 756, 284], 1: [740, 262, 750, 274] } },
  { id: 'A-east', label: '본관 동쪽 계단', boxes: { U: [756, 250, 776, 284], 1: [762, 262, 772, 274] } },
  { id: 'A-center', label: '본관 가운데 계단', boxes: { 1: [750, 274, 762, 284], 2: [750, 274, 762, 284] } },
];

// 지하와 이어지는 계단(2026-11-11 EFT Library 리조트 지도 대조): 서관 외측·내측, 본관 양쪽.
// 동관에는 지하가 없다. 여기 없는 계단은 지하 상자가 있어도 지하 링크를 만들지 않는다.
export const RESORT_BASEMENT_STAIRS: ReadonlySet<string> = new Set(['W-outer', 'W-inner', 'A-west', 'A-east']);
