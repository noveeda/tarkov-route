export type MapConfig = {
  id: string;
  svgUrl: string;
  bounds: [[number, number], [number, number]];
  rotation: 180;
  viewBox: { width: number; height: number };
};

// cost: 0 = 통과 불가, 10 = 보통, 15 = 숲, 20 = 건물
export type LayerRule = { ids: string[]; cost: 0 | 10 | 15 | 20; strokeWidth?: number };

// 출처: tarkov-dev maps.json (Shoreline)
export const SHORELINE: MapConfig = {
  id: 'shoreline',
  svgUrl: '/data/shoreline/map.svg',
  bounds: [[504, -415], [-1056, 618]],
  rotation: 180,
  viewBox: { width: 1559.5717, height: 1032.4935 },
};

// 원본 데이터(switches, transferItem)에 드러나지 않는 탈출 조건. 키는 탈출구 원본 name.
// Alpinist = Cliff Descent, RedRebel_alp = Climber's Trail.
export const SHORELINE_EXIT_REQUIREMENTS: Record<string, string> = {
  Alpinist: '레드 레벨 + 파라코드 필요 · 방탄복 착용 불가',
  RedRebel_alp: '레드 레벨 + 파라코드 필요 · 방탄복 착용 불가',
  'Pier Boat': '확률 개방 (열리면 초록 연막)',
};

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
export type MapLabel = { x: number; z: number; text: string; kind: 'major' | 'area' | 'sub' };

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
