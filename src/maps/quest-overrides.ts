import type { Floor } from '../data/types.ts';

// 사람이 준 사실로 정한 목표 위치(설계 5.3-2). tarkov.dev 좌표나 위키 기준 규칙보다 먼저 적용한다.
// 목표는 quest id + 목표 id로 가리키고, 그 맵(map = route id)을 만들 때만 적용한다.
// 위치는 게임 좌표, 그 맵의 트랜짓(tarkov.dev 트랜짓 id), 지도 지명 라벨 중 하나로 준다.
export type OverridePosition =
  | { kind: 'game'; x: number; y: number; z: number }
  | { kind: 'transit'; id: string }
  | { kind: 'label'; text: string };

export type ObjectiveOverride = {
  questId: string;
  objectiveId: string;
  map: string;
  position: OverridePosition;
  floor?: Floor; // 없으면 높이로 정한 층(트랜짓·게임 좌표). 라벨은 지상
  source: string;
  approximate?: boolean; // 정확한 지점을 몰라 근처로 둔 것 → 화면에 "근사 위치"
};

const USER_2026_11_16 = '사용자 2026-11-16';

export const QUEST_OBJECTIVE_OVERRIDES: ObjectiveOverride[] = [
  // 공세적 정찰: 쇼어라인 리조트 지하의 미궁 트랜짓에 도착하면 끝난다. tarkov.dev 목표는 미궁 맵 zone이라 쇼어라인 좌표가 없다.
  {
    questId: '67a0970744893b9f3f0d9b68',
    objectiveId: '67dbe0f532ff08bfa13237a8',
    map: 'shoreline',
    position: { kind: 'transit', id: '43' }, // "Transit to Labyrinth" (-195.13, -9.83, -82.93)
    floor: '지하',
    source: USER_2026_11_16,
  },
  // Hot Wheels 둘: 리저브 White Pawn 차고 건물 안 BTR 바퀴에 MS2000 마커. tarkov.dev zone(100.4, 27.7)은 White Pawn(-104, 93)에서 약 214 m 떨어져 있다.
  // 건물 안 정확한 지점은 모르므로 White Pawn 라벨 위치에 두고 근사 위치로 표시한다.
  ...[
    ['673f4e956f1b89c7bc0f56ef', '673f507029a1128d5c4d7498'],
    ['673f5a4976553f78350bdac1', '673f5a9537550b9d7fd30777'],
  ].map(([questId, objectiveId]): ObjectiveOverride => ({
    questId, objectiveId, map: 'reserve', position: { kind: 'label', text: 'White Pawn' }, floor: '지상', source: USER_2026_11_16, approximate: true,
  })),
];
