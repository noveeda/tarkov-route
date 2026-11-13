import { planeSize } from '../engine/coords.ts';
import { findMap } from './registry.ts';
import type { LayerRule, MapConfig, MapLabel, RouteMap } from './route-maps.ts';

// 등대. tarkov.dev 등대 지도에는 층 레이어가 없어 지상 한 층으로 계산한다.

const ENTRY = findMap('lighthouse')!;

// 좌표 변환 값은 지도 표(registry-data.ts, tarkov.dev 원본)를 그대로 쓴다.
// Lighthouse.svg의 viewBox(1059.38×1722.95)는 평면(bounds, 1060×1723)과 거의 같다. 커스텀처럼 평면 크기로 두고 늘여 칠한다.
export const LIGHTHOUSE_CONFIG: MapConfig = {
  id: 'lighthouse',
  svgUrl: ENTRY.svgUrl!,
  bounds: ENTRY.bounds,
  rotation: ENTRY.rotation,
  transform: ENTRY.transform,
  viewBox: planeSize(ENTRY),
};

// 섬 가는 길(평면 좌표 m): 도로 끝(동쪽) → 섬 땅(서쪽).
export const LIGHTKEEPER_PATH = 'M 325 1522 L 260 1516 L 195 1508';

// 뒤에 오는 규칙이 앞의 규칙을 덮어쓴다. 어떤 규칙에도 칠해지지 않은 칸은 0(통과 불가).
// 레이어는 Lighthouse.svg의 Ground_Level 안. 숲 레이어(trees)가 없어서 바탕 땅(land, islands)을 숲(15)으로 본다(우드와 같은 판정).
// 물(water 바다, lakes 호수)은 막힘, 바위산(mountains)은 막힘, 지뢰밭(mines, .danger)은 막힘.
// railroad(선로 점선)는 지형이 아니라서 칠하지 않는다.
export const LIGHTHOUSE_PAINT_ORDER: LayerRule[] = [
  { ids: ['land'], cost: 15 },
  { ids: ['lakes'], cost: 0 },
  { ids: ['islands'], cost: 15 },
  { ids: ['dirt_road', 'roads', 'cement', 'pier'], cost: 10 },
  { ids: ['mountains'], cost: 0 },
  { ids: ['buildings'], cost: 20 },
  { ids: ['mines'], cost: 0 },
  // 사용자 판정(2026-11-14): Lightkeeper Island로 가는 지뢰밭 사이 길을 연다(섬에는 DSP 송신기를 지녀야 감).
  // SVG에 길이 없어서, 남쪽 해안 도로 끝에서 섬 땅까지 지뢰밭을 가로지르는 폭 4 m 길을 평면 좌표로 그렸다(위치는 대략).
  { ids: [], cost: 10, strokeWidth: 4, paths: [LIGHTKEEPER_PATH] },
  { ids: ['fences', 'limit'], cost: 0, strokeWidth: 1.5 },
];

// 탈출구·맵 이동 조건 표. 키는 탈출구 원본 name(이름은 tarkov.dev 영어).
// 위치는 tarkov.dev 원본 그대로다. 원본의 PMC·공용 탈출구·트랜짓은 모두 아래 표 중 하나에 있어야 한다(build:quests가 확인).
// 조건 문구는 사용자 판정(2026-11-14)을 따른다. Passage by the Lake와 쇄빙선 조건은 원본(tarkov.dev) 그대로다.

// 조건 없는 탈출구. Coastal_South_Road = Southern Road, Nothern_Checkpoint = Northern Checkpoint, Shorl_free = Path to Shoreline,
// EXFIL_Train = Armored Train(사용자 판정 2026-11-14: 조건 없는 탈출구로 두고 안내 문구를 붙인다).
export const LIGHTHOUSE_EXIT_UNCONDITIONAL: ReadonlySet<string> = new Set([
  'Coastal_South_Road',
  'EXFIL_Train',
  'Nothern_Checkpoint',
  'Shorl_free',
]);

export const LIGHTHOUSE_EXIT_EXCLUDED: ReadonlySet<string> = new Set();

// 조건 없는 탈출구의 안내 문구(사용자 판정 2026-11-14).
export const LIGHTHOUSE_EXIT_NOTES: Record<string, string> = {
  EXFIL_Train: '레이드 남은 시간 20~15분에 도착 · 열차가 서 있을 때 탑승',
};

// 조건부 탈출구. Alpinist_light = Mountain Pass, lighthouse_secret_minefield = Passage by the Lake,
// tunnel_shared = Side Tunnel (Co-Op).
export const LIGHTHOUSE_EXIT_REQUIREMENTS: Record<string, string> = {
  Alpinist_light: 'Red Rebel 얼음도끼(RR)와 Paracord 필요 · 방탄조끼 미착용',
  lighthouse_secret_minefield: 'Minefield map (Lighthouse) 1장 필요 (원본 tarkov.dev)',
  tunnel_shared: '협동 탈출 (스캐브 + PMC)',
};

// 맵 이동(트랜짓) 조건. 키는 이동할 맵의 tarkov.dev normalizedName.
// 해안선·리저브·우드는 조건 없음(사용자 판정 2026-11-14). icebreaker 조건은 원본(tarkov.dev maps_en tr_lighthouse_icebreaker_cond) 그대로다.
export const LIGHTHOUSE_TRANSIT_CONDITIONS: Record<string, string> = {
  shoreline: '조건 없음',
  reserve: '조건 없음',
  woods: '조건 없음',
  icebreaker: '"Sudak-Tudak" 공구 세트 1개 필요 (원본 tarkov.dev)',
};

// 섬 미션(일급 비밀: 레이더기지 사령관실 찾기, 군용 HDD 입수)은 Digital secure DSP radio transmitter를 지녀야 섬에 갈 수 있다(사용자 판정 2026-11-14).
const DSP_TRANSMITTER = '62e910aaf957f2915e0a5e36';
export const LIGHTHOUSE_OBJECTIVE_CARRY: Record<string, string[]> = {
  '63ac19f9de609574d97adf78': [DSP_TRANSMITTER],
  '62863b9ae5b4f5010e0d30c8': [DSP_TRANSMITTER],
};

// 지도 지명 라벨. 위치(게임 x, z)와 이름은 registry 등대 labels(tarkov-dev maps.json, MIT) 그대로다.
// 지명은 tarkov.dev 영어 그대로(사용자 결정). registry에 글씨 크기가 없어서 모두 area.
export const LIGHTHOUSE_LABELS: MapLabel[] = ENTRY.labels.map((l) => ({
  x: l.position[0],
  z: l.position[1],
  text: l.text,
  kind: 'area',
}));

export const LIGHTHOUSE: RouteMap = {
  id: 'lighthouse',
  config: LIGHTHOUSE_CONFIG,
  rawSvg: 'data/raw/Lighthouse.svg',
  paintOrder: LIGHTHOUSE_PAINT_ORDER,
  exitUnconditional: LIGHTHOUSE_EXIT_UNCONDITIONAL,
  exitExcluded: LIGHTHOUSE_EXIT_EXCLUDED,
  exitRequirements: LIGHTHOUSE_EXIT_REQUIREMENTS,
  exitNotes: LIGHTHOUSE_EXIT_NOTES,
  exitIgnoredSwitches: new Set(),
  transitConditions: LIGHTHOUSE_TRANSIT_CONDITIONS,
  transitLabelLeft: new Set(),
  questExcluded: new Set(),
  objectiveCarry: LIGHTHOUSE_OBJECTIVE_CARRY,
  labels: LIGHTHOUSE_LABELS,
  landmarks: [],
  floorOf: () => '지상',
  spawnClusterMeters: 15,
  hasFloors: false,
};
