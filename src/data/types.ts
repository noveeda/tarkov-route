// quests.json(MapData)의 형식. 빌드 스크립트와 앱이 함께 쓴다.

export type Floor = '지상' | '2층' | '3층' | '4층' | '지하'; // 4층은 커스텀(층 격자 없음)에만 있다
export type PoiKind = 'spawn' | 'objective' | 'exit';
export type Poi = {
  id: number; kind: PoiKind; sx: number; sy: number; floor: Floor; label: string; conditional?: boolean; exitKey?: string;
  conditionReason?: string;      // 조건부 탈출구의 이유(여러 개면 " · "로 이음). 조건 없는 탈출구에는 없음
  note?: string;                 // 조건 없는 탈출구의 안내 문구(등대 Armored Train 도착 시각 등). 없으면 없음
  // 스폰만: 20m 안끼리 묶은 게임 스폰 무리. sx/sy는 멤버의 중심이고, memberPoints는 멤버 각각의 SVG 위치다.
  members?: number; memberPoints?: Array<{ sx: number; sy: number }>;
};
export type ObjectiveKind = 'route' | 'onTheWay' | 'offRaid';
export type ItemRef = { id: string; name: string; count: number };
export type FindItemRef = ItemRef & { fir: boolean };
export type Objective = {
  id: string; taskId: string; type: string; kind: ObjectiveKind; description: string; optional: boolean;
  candidates: number[];          // Poi id 목록 (kind 'route'일 때만 비어 있지 않음)
  keys: string[][];              // 바깥 AND, 안쪽 OR. 아이템 한국어 이름
  // plantItems/findItems는 대안 목록이다: 그중 아무 아이템 하나를 각자의 count만큼.
  markerItem?: ItemRef; plantItems?: ItemRef[]; findItems?: FindItemRef[];
  carryItems?: ItemRef[];        // 이 목표 자리에 가려면 지니고 들어갈 아이템(등대 섬 = DSP 송신기). 맵 설정 objectiveCarry에서 온다
  shoot?: { targets: string[]; count: number; weapons: string[]; wearing: string[][]; zoneNames: string[] };
  exitKey?: string;              // extract 목표의 exitName (번역 전 키)
  // 영역 미션(zone 경계 폭 40m 이상): 경계 다각형(SVG 좌표). candidates는 경계 진입점이다.
  area?: { outline: Array<{ sx: number; sy: number }> };
  // 후보 지점이 걸어서 못 가는 곳(우드 Train Depot 등)에 있으면 그 사유("<곳>: <사유>"). 루트 후보에서 빠진다.
  // 위키 맵인데 이 맵의 tarkov.dev 좌표가 없는 목표도 이 칸에 "위치 정보 없음(위키 참고)"를 넣는다(후보 없음, 설계 5.3-2).
  noWalk?: string;
  // 사람이 준 사실로 정한 위치가 근처일 뿐이면(정확한 지점을 모름) true. 화면에 "근사 위치"로 표시한다.
  approximate?: boolean;
};
export type Compare = '>=' | '>' | '<=' | '<';
export type Quest = {
  id: string; name: string; trader: string; minPlayerLevel: number; kappa: boolean; wikiLink: string; objectives: Objective[];
  otherMapObjectives: number;    // maps에 쇼어라인이 없어서 뺀 목표 수
  // 퀘스트를 주는 트레이더의 조건만 담는다(다른 트레이더 조건은 뺀다). 조건이 없으면 없음.
  loyaltyLevel?: number;         // 우호도 레벨(LL) 이상
  reputation?: { compare: Compare; value: number }; // 평판. 펜스 퀘스트는 "이하"도 있다
};
// 맵 이동(트랜짓). 지점(Poi)이 아니므로 거리 행렬과 지점 번호에 들어가지 않고, 루트 후보도 아니다.
// target: 이동할 맵의 한국어 이름. condition: 조건 표에 없는 트랜짓이면 없음.
export type Transit = { id: string; sx: number; sy: number; floor: Floor; target: string; condition?: string };
// 잠긴 문(리조트 범위 안만). floor는 높이로 정한 층, keyName은 열쇠의 한국어 이름.
export type Lock = { sx: number; sy: number; floor: Floor; keyName: string };
export type MapData = {
  mapId: string; builtAt: string; source: string; quests: Quest[]; pois: Poi[]; transits: Transit[];
  locks?: Lock[];
};

// distance-matrix.json(거리 행렬 메타). 행렬 인덱스 = Poi id.
// snapped[i]: 지점 i를 옮긴 칸. 옮길 수 없으면 null. layer는 층 격자 묶음(floors.json)의 층 번호이고,
// 0번 층(지상)이면 적지 않는다. col·row는 그 층 격자 안의 칸이다.
// snapMeters[i]: 지점 i의 원래 SVG 위치에서 옮긴 칸 중심까지의 직선 거리(m). 옮길 수 없으면 null.
// questsBuiltAt: 행렬을 만들 때 읽은 quests.json의 builtAt. 앱은 두 파일이 같은 빌드인지 이것으로 확인한다.
export type SnappedCell = { layer?: number; col: number; row: number };
export type MatrixMeta = {
  n: number;
  builtAt: string;
  questsBuiltAt: string;
  snapped: Array<SnappedCell | null>;
  snapMeters: Array<number | null>;
};

// guides.json(GuideData)의 형식. 위키 Guide 섹션에서 뽑은 설명 글과 사진, 미션별 사진 짝.
// source 'local': 직접 찍은 사진(public/guides/shoreline/). thumb는 '/guides/shoreline/<파일>' 상대 주소, 크기는 0, 캡션은 ''.
// source 'wiki': thumb는 위키 CDN(https://static.wikia.nocookie.net/) 주소만. 파일은 내려받지 않는다.
export type GuideImage = {
  source: 'local' | 'wiki'; file: string; thumb: string; width: number; height: number; caption: string; isOverview: boolean;
};
export type QuestGuide = { taskId: string; pageTitle: string; pageUrl: string; text: string; images: GuideImage[] };
// objectiveImages: 미션 id → 그 퀘스트 images의 순번. exact가 false면 짝을 못 찾아 퀘스트 전체 사진을 보여 준다.
export type GuideData = {
  builtAt: string; quests: Record<string, QuestGuide>; objectiveImages: Record<string, { images: number[]; exact: boolean }>;
};

// task-graph.json(TaskGraph)의 형식. 모든 맵의 퀘스트 연결 정보. 선행 퀘스트가 다른 맵 퀘스트일 수 있어 맵별 파일과 따로 둔다.
// requires: 선행 퀘스트와 그 퀘스트가 있어야 할 상태(그중 하나면 충족). 원본에 없는 선행 id는 뺀다.
// loyalty: 상인 조건 중 우호도 레벨(LL 이상)만. 퀘스트를 주는 상인이 아닌 조건도 담는다.
// maps: task.map과 목표 맵의 normalizedName. 없으면 [].
// failedBy: 끝내면 이 퀘스트가 실패하는 퀘스트(원본 failConditions 중 다른 퀘스트 complete). 분기의 다른 쪽이다.
export type TaskStatus = 'complete' | 'active' | 'failed';
export type TaskNode = {
  id: string; name: string; trader: string; traderId: string;
  minPlayerLevel: number; faction: 'Any' | 'USEC' | 'BEAR'; kappa: boolean; maps: string[];
  requires: Array<{ taskId: string; status: TaskStatus[] }>;
  failedBy: string[];
  loyalty: Array<{ traderId: string; trader: string; level: number }>;
};
export type TaskGraph = { builtAt: string; tasks: Record<string, TaskNode> };
