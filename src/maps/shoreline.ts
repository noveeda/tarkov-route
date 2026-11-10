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
