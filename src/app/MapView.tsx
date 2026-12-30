import { BugReportLink } from './BugReportLink.tsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GuideData, MapData, Poi } from '../data/types.ts';
import { gameToSvg } from '../engine/coords.ts';
import type { FloorKey } from '../engine/layered.ts';
import type { RouteMap } from '../maps/route-maps.ts';
import { FLOOR_ORDER, floorSvgUrl, GROUND_SVG_URL, RESORT_LANDMARK } from '../maps/shoreline-resort.ts';
import { FloorDebug } from './FloorDebug.tsx';
import { FloorSwitch } from './FloorSwitch.tsx';
import {
  autoFloor,
  chooseFloor,
  entranceTip,
  entrancesToShow,
  FLOOR_AUTO_KEY,
  legSegments,
  locksOn,
  markerOpacity,
  parseFloorAuto,
  poiFloor,
  shownFloor,
  stairBadge,
  stairSteps,
  stairTip,
  wheelFloor,
  type FloorChoice,
} from './floorView.ts';
import { AUTO_CARD_KEY, checkpointKey, firstOpenGuidedStop, decideAutoCard, parseAutoCard, type AutoCardMemo } from './autoCard.ts';
import { checkpointIndexOf, groupCheckpoints } from './checkpoints.ts';
import { GuideCard } from './GuideCard.tsx';
import { cardContent, cardPlacement } from './guideCard.ts';
import { keepFitted } from './mapFit.ts';
import { doneInRaid, type AppState } from './state.ts';
import {
  areasToShow,
  candidateObjectives,
  exitMarkerStyle,
  exitPoisToShow,
  keepCard,
  legStates,
  markerZ,
  MERGE_BELOW_ZOOM,
  mergeLandmarks,
  otherCandidates,
  spawnFloorNote,
  stopMarkers,
  transitLabel,
  transitTipLines,
  visibleMissionIds,
  type DataIndex,
  type LegState,
  type MissionMark,
} from './view.ts';

type Props = {
  routeMap: RouteMap;
  data: MapData;
  guides: GuideData | null;
  index: DataIndex;
  state: AppState;
  nextIdx: number | null;
  error: string | null;
  onPickSpawn: (poiId: number) => void;
  onResetSpawn: () => void;
  onEndRaid: () => void;
};

const BASE_PANE = 'mapBase';
const LABEL_PANE = 'mapLabels';
const ATTRIBUTION =
  '지도·데이터: <a href="https://tarkov.dev" target="_blank" rel="noreferrer">tarkov.dev</a> (CC BY-NC-SA 4.0)' +
  ' · Escape from Tarkov © Battlestate Games';
// 개발용 층 격자 화면. 주소에 ?debug=floors를 붙이면 뜬다.
const DEBUG_FLOORS = new URLSearchParams(window.location.search).get('debug') === 'floors';
// 리조트 벽·문 편집 도구(?edit=walls). 개발 서버에서만 불러오므로 프로덕션 빌드에는 들어가지 않는다.
const EDIT_WALLS = import.meta.env.DEV && new URLSearchParams(window.location.search).get('edit') === 'walls';
const WallEditor = EDIT_WALLS ? lazy(() => import('./WallEditor.tsx')) : null;
const CLOSE_DELAY_MS = 300; // 마커에서 마우스를 떼고 카드가 닫히기까지. 그 사이 카드로 옮기면 닫지 않는다.

// 맵의 평면 크기에 따른 값. SVG (sx, sy) ↔ Leaflet [lat, lng] = [viewBox.height − sy, sx]
function geometry(routeMap: RouteMap) {
  const { config } = routeMap;
  const H = config.viewBox.height;
  const bounds: L.LatLngBoundsExpression = [[0, 0], [H, config.viewBox.width]];
  const latLng = (p: { sx: number; sy: number }): L.LatLngTuple => [H - p.sy, p.sx];
  const landmarks = routeMap.landmarks.map((l) => ({ name: l.name, radius: l.radius, ...gameToSvg(config, l.x, l.z) }));
  return { bounds, latLng, landmarks };
}

// 영역 미션 경계: 앰버 1px 점선 테두리, 채움 투명도 0.08.
const AREA_STYLE: L.PolylineOptions = { color: '#e0a526', weight: 1, dashArray: '4 4', fillColor: '#e0a526', fillOpacity: 0.08, interactive: false };

const LEG_STYLE: Record<LegState, L.PolylineOptions> = {
  passed: { color: '#4d4838', weight: 3 },
  current: { color: '#e0a526', weight: 4 },
  remaining: { color: '#e0a526', weight: 2, dashArray: '8 6', opacity: 0.7 },
};
// 다른 층의 경로 토막: 흐린 점선.
const OTHER_FLOOR_LEG: L.PolylineOptions = { weight: 2, dashArray: '2 6', opacity: 0.35 };
// 1층이 아닌 층을 볼 때 지상 그림의 불투명도.
const GROUND_DIM = 0.4;

// 계단 아이콘(계단 모양 선)과 잠긴 문 아이콘(열쇠). 범례(JSX)와 같은 모양이다.
const STAIR_PATH = 'M3 16 H7 V12 H11 V8 H15 V4 H17';
const STAIR_HTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${STAIR_PATH}"/></svg>`;
const KEY_PATH = 'M8 7.5 A3.5 3.5 0 1 1 8 7.49 M10.6 9.4 L17 15.8 M14.2 13 L15.8 11.4 M15.8 14.6 L17.4 13';
const KEY_HTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${KEY_PATH}"/></svg>`;
// 리조트 출입구 아이콘(문틀과 손잡이). 계단·잠긴 문보다 작고 아래에 그린다.
const ENTRANCE_PATH = 'M5 17 V4 H15 V17 M3 17 H17 M12 11 H12.5';
const ENTRANCE_HTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${ENTRANCE_PATH}"/></svg>`;
const ENTRANCE_Z = -1000; // 계단·잠긴 문(0)보다 아래

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// 마커는 모양으로 종류를 구분한다: 스폰 원, 목표 후보 점 박힌 사각형, 정류장 번호 사각형, 탈출구 비상구 표지,
// 맵 이동 빨간 겹화살표(>>).
// html에는 고정 문자열만 넣는다(데이터 문자열은 툴팁의 textContent로만).
function pin(cls: string, size: number, label = ''): L.DivIcon {
  return L.divIcon({ className: `pin ${cls}`, html: label, iconSize: [size, size] });
}

// 비상구 표지: 사각 표지판 안에 달리는 사람과 문. 범례(JSX)와 같은 모양이다.
const EXIT_DOOR = { x: 12.5, y: 3.5, width: 5, height: 13 };
const EXIT_HEAD = { cx: 7, cy: 4.2, r: 1.7 };
const EXIT_BODY = 'M7.5 6.5 L6 11 M3.8 8.2 L6.6 7 L9.6 8.6 M6 11 L3.4 15.6 M6 11 L8.8 12.8 L8.8 16.6';
const EXIT_HTML =
  `<svg viewBox="0 0 20 20" aria-hidden="true"><rect class="sign" x="0.75" y="0.75" width="18.5" height="18.5"/>` +
  `<g class="fig"><rect x="${EXIT_DOOR.x}" y="${EXIT_DOOR.y}" width="${EXIT_DOOR.width}" height="${EXIT_DOOR.height}"/>` +
  `<circle cx="${EXIT_HEAD.cx}" cy="${EXIT_HEAD.cy}" r="${EXIT_HEAD.r}"/><path d="${EXIT_BODY}"/></g></svg>`;

// 맵 이동 표지: 겹화살표(>>). 바탕색 테두리(halo) 위에 빨간 선을 그어 지도 위에서도 읽히게 한다. 범례(JSX)와 같은 모양이다.
const TRANSIT_CHEVRONS = 'M3.5 4.5 L9 10 L3.5 15.5 M10 4.5 L15.5 10 L10 15.5';
const TRANSIT_HTML =
  `<svg viewBox="0 0 20 20" aria-hidden="true"><path class="halo" d="${TRANSIT_CHEVRONS}"/>` +
  `<path class="chev" d="${TRANSIT_CHEVRONS}"/></svg>`;

const LEGEND: Array<{ cls: string; label: string; text?: string }> = [
  { cls: 'pin-spawn', label: '스폰' },
  { cls: 'pin-candidate', label: '미션' },
  { cls: 'pin-stop', label: '체크포인트', text: '1' },
  { cls: 'pin-exit', label: '탈출구' },
  { cls: 'pin-transit', label: '맵 이동' },
];

// 툴팁 문자열은 데이터에서 오므로 HTML로 넣지 않는다.
function tip(lines: string[]): HTMLElement {
  const el = document.createElement('div');
  el.textContent = lines.join('\n');
  return el;
}

// 스폰 툴팁: 이름, 그 밑에 지하면 작은 "지하".
function spawnTip(name: string, p: Poi, floorNote: boolean): HTMLElement {
  const el = tip([name]);
  const note = spawnFloorNote(p, floorNote);
  if (note) {
    const sub = document.createElement('div');
    sub.className = 'tip-sub';
    sub.textContent = note;
    el.append(sub);
  }
  return el;
}

function exitTip(p: Poi): HTMLElement {
  return tip([p.label, p.conditionReason ?? p.note].filter((line): line is string => Boolean(line)));
}

// 지명 글자. 데이터 문자열(탈출구 이름)도 들어오므로 textContent로만 넣는다. 클릭은 지도로 통과한다.
// tipEl을 주면(탈출구·맵 이동 이름) 마커가 가려져도 이름에서 같은 툴팁을 볼 수 있다.
function nameLabel(text: string, cls: string, at: L.LatLngTuple, tipEl?: HTMLElement): L.Marker {
  const el = document.createElement('span');
  el.textContent = text;
  const icon = L.divIcon({ className: `map-label ${cls}`, html: el, iconSize: [0, 0] });
  const m = L.marker(at, { icon, interactive: tipEl !== undefined, keyboard: false, pane: LABEL_PANE });
  if (tipEl) m.bindTooltip(tipEl, { direction: 'top', className: 'tip' });
  return m;
}

// 미션 카드: 마커에 올리면 열리고(떼면 0.3초 뒤 닫힘), 클릭하면 고정된다.
// 고정은 닫기 버튼, Esc, 지도 빈 곳 클릭으로 풀리고, 다른 미션 마커를 클릭하면 그 마커로 바뀐다.
type CardTarget = { objectiveId: string; poiId: number; pinned: boolean };

export function MapView({ routeMap, data, guides, index, state, nextIdx, error, onPickSpawn, onResetSpawn, onEndRaid }: Props) {
  // 맵이 바뀌면 화면(App)을 새로 만드므로 routeMap은 이 컴포넌트가 사는 동안 그대로다.
  const { bounds: BOUNDS, latLng, landmarks: LANDMARKS } = useMemo(() => geometry(routeMap), [routeMap]);
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const pickRef = useRef(onPickSpawn);
  const groundRef = useRef<L.ImageOverlay | null>(null);
  const [mapObj, setMapObj] = useState<L.Map | null>(null); // 편집 도구에 넘길 지도
  const floorOverlaysRef = useRef<Partial<Record<FloorKey, L.ImageOverlay>>>({});
  // 층 격자가 있는 맵(쇼어라인 리조트)만 층 버튼·계단·출입구를 보인다.
  const hasFloors = routeMap.hasFloors && index.stairs.length > 0;
  const [floorAuto, setFloorAuto] = useState(() => {
    try {
      return parseFloorAuto(storage()?.getItem(FLOOR_AUTO_KEY) ?? null);
    } catch {
      return true;
    }
  });
  const [autoCard, setAutoCard] = useState(() => {
    try {
      return parseAutoCard(storage()?.getItem(AUTO_CARD_KEY) ?? null);
    } catch {
      return true;
    }
  });
  const autoMemo = useRef<AutoCardMemo>({ seen: null, handled: null });
  const [floorChoice, setFloorChoice] = useState<FloorChoice>({ manual: null, key: null });
  // 줌 0 미만이면 랜드마크 마커를 합친다.
  const [merging, setMerging] = useState(false);
  const [showAllExits, setShowAllExits] = useState(false);
  const [card, setCard] = useState<CardTarget | null>(null);
  const [cardPos, setCardPos] = useState<{ left: number; top: number } | null>(null);
  const [viewTick, setViewTick] = useState(0); // 지도를 옮기거나 확대하면 카드 위치를 다시 잡는다
  const cardStateRef = useRef<CardTarget | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    pickRef.current = onPickSpawn;
  }, [onPickSpawn]);

  // 마커 이벤트 처리기는 마커를 만들 때 한 번 붙으므로, 지금 카드 상태는 ref로 읽는다.
  const cardActions = useRef({
    set(next: CardTarget | null) {
      window.clearTimeout(closeTimer.current);
      cardStateRef.current = next;
      setCard(next);
    },
    hover(objectiveId: string, poiId: number) {
      if (cardStateRef.current?.pinned) return;
      cardActions.current.set({ objectiveId, poiId, pinned: false });
    },
    leave() {
      if (cardStateRef.current?.pinned) return;
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => cardActions.current.set(null), CLOSE_DELAY_MS);
    },
    stay() {
      window.clearTimeout(closeTimer.current);
    },
    pin(objectiveId: string, poiId: number) {
      cardActions.current.set({ objectiveId, poiId, pinned: true });
    },
    close() {
      cardActions.current.set(null);
    },
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cardStateRef.current) cardActions.current.close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    const map = L.map(hostRef.current!, {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 3,
      zoomSnap: 0.25,
      doubleClickZoom: false, // 두 번 누르면 스폰을 두 번 고르게 되므로 끈다(1단계 교훈).
      attributionControl: false,
    });
    // 쌓는 순서: 지도 그림(250) < 지명(300) < 경로선(overlayPane 400) < 마커(markerPane 600).
    map.createPane(BASE_PANE).style.zIndex = '250';
    map.createPane(LABEL_PANE).style.zIndex = '300';
    // 층이 있으면 지상 그림(층 레이어를 숨긴 그림) 위에 고른 층 그림을 겹친다.
    const baseSvg = hasFloors ? GROUND_SVG_URL : routeMap.config.svgUrl;
    groundRef.current = L.imageOverlay(import.meta.env.BASE_URL + baseSvg.slice(1), BOUNDS, {
      pane: BASE_PANE,
      className: 'map-base',
    }).addTo(map);
    // 층 그림은 처음에 모두 만들어 미리 불러 둔다(투명). 층을 바꿀 때는 보이는 것만 바꾼다.
    if (hasFloors) {
      for (const k of FLOOR_ORDER) {
        floorOverlaysRef.current[k] = L.imageOverlay(import.meta.env.BASE_URL + floorSvgUrl(k).slice(1), BOUNDS, { pane: BASE_PANE, className: 'map-floor', opacity: 0 }).addTo(map);
      }
    }
    for (const l of routeMap.labels) {
      nameLabel(l.text, `is-${l.kind}`, latLng(gameToSvg(routeMap.config, l.x, l.z))).addTo(map);
    }
    L.control.attribution({ prefix: false, position: 'bottomright' }).addAttribution(ATTRIBUTION).addTo(map);
    // 지도 칸 크기가 바뀌면(창 크기, 세로 ↔ 가로, 경고 띠) 다시 맞춘다. 사용자가 직접 확대·이동한 뒤에는 그대로 둔다.
    const stopFit = keepFitted(map, () => map.fitBounds(BOUNDS, { animate: false }));
    // 지도 빈 곳 클릭은 고정을 푼다(마커 클릭은 지도로 올라오지 않는다).
    map.on('click', () => cardActions.current.close());
    map.on('move zoom resize', () => setViewTick((t) => t + 1));
    const onZoom = () => setMerging(map.getZoom() < MERGE_BELOW_ZOOM);
    map.on('zoomend', onZoom);
    onZoom();
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setMapObj(map);
    // 세로 ↔ 가로 배치가 바뀌거나 지도 칸 크기가 바뀌면 Leaflet에 알린다(창 크기 변화만으로는 다 잡히지 않는다).
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(hostRef.current!);
    return () => {
      ro.disconnect();
      stopFit();
      map.remove();
      layerRef.current = null;
      mapRef.current = null;
      groundRef.current = null;
      floorOverlaysRef.current = {};
      setMapObj(null);
    };
    // hasFloors와 맵 값(routeMap)은 데이터가 정해지면 바뀌지 않으므로 지도는 한 번만 만든다.
  }, [hasFloors, routeMap, BOUNDS, latLng]);

  const { route, spawnPoiId, doneObjectiveIds, skippedObjectiveIds, selectedTaskIds, completedTaskIds } = state;
  // 루트에서 연달아 나오는 같은 자리 정류장은 체크포인트 하나로 묶는다.
  const checkpoints = useMemo(() => groupCheckpoints(route, index.pois, index.objectives), [route, index.pois, index.objectives]);
  const floor: FloorKey = hasFloors ? shownFloor(floorAuto, floorChoice, route, nextIdx) : '1';
  const pickFloor = (key: FloorKey) => setFloorChoice(chooseFloor(key, route, nextIdx));
  const pickFloorRef = useRef(pickFloor);
  const floorRef = useRef(floor);
  // 합친 랜드마크 마커를 누르면 그 랜드마크로 확대한다. 리조트는 루트가 있으면 다음 정류장 층으로 맞춘다.
  const zoomToLandmark = (l: { name: string; sx: number; sy: number; radius: number }) => {
    mapRef.current?.flyToBounds([
      latLng({ sx: l.sx - l.radius, sy: l.sy + l.radius }),
      latLng({ sx: l.sx + l.radius, sy: l.sy - l.radius }),
    ]);
    if (l.name === RESORT_LANDMARK && route && hasFloors) setFloorChoice(chooseFloor(autoFloor(route, nextIdx), route, nextIdx));
  };
  const landmarkRef = useRef(zoomToLandmark);
  useEffect(() => {
    pickFloorRef.current = pickFloor;
    floorRef.current = floor;
    landmarkRef.current = zoomToLandmark;
  });
  // 층이 있는 맵에서 Ctrl+휠은 층 바꾸기다. 브라우저 페이지 확대와 Leaflet 휠 확대는 막는다.
  // 지도보다 먼저 받도록 stage에서 캡처 단계로 듣고, preventDefault를 쓰려면 passive가 아니어야 한다.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !hasFloors) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      const r = wheelFloor({ floor: floorRef.current, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrl: e.ctrlKey, acc, hasFloors });
      if (!r.consume) return;
      e.preventDefault();
      e.stopPropagation();
      acc = r.acc;
      if (r.next) pickFloorRef.current(r.next);
    };
    stage.addEventListener('wheel', onWheel, { capture: true, passive: false });
    return () => stage.removeEventListener('wheel', onWheel, { capture: true });
  }, [hasFloors]);
  // 고정 카드는 그 미션이 지도(합친 마커 포함)에서 완전히 빠졌을 때만 닫는다.
  const visibleMissions = useMemo(
    () => visibleMissionIds(data, route, selectedTaskIds, doneObjectiveIds),
    [data, route, selectedTaskIds, doneObjectiveIds],
  );
  useEffect(() => {
    const c = cardStateRef.current;
    if (c && !keepCard(c, visibleMissions)) cardActions.current.close();
  }, [visibleMissions]);
  // 현재 체크포인트(다음 미션)가 바뀌면 그 미션의 카드를 고정해서 연다. 지도는 움직이지 않는다.
  // 닫은 체크포인트는 다시 열지 않고, 가이드가 없는 미션은 열지 않는다(규칙은 autoCard.ts).
  useEffect(() => {
    // 같은 자리 미션을 묶은 체크포인트면 아직 안 한 미션 중 가이드가 있는 첫 미션의 카드를 연다.
    const cp = nextIdx !== null ? checkpoints[checkpointIndexOf(checkpoints, nextIdx)] : undefined;
    // 체크포인트 안은 획득 → 두기 순으로 정렬돼 있어서 번호 비교 대신 완료·패스 여부로 아직 안 한 미션을 가린다.
    const finished = new Set([
      ...doneInRaid({ doneObjectiveIds, route, selectedTaskIds, completedTaskIds }, (id) => index.objectives.get(id)?.taskId),
      ...skippedObjectiveIds,
    ]);
    const guidedIdx = route && cp
      ? firstOpenGuidedStop(cp, route.stops, finished, (i) => {
          const c = cardContent(route.stops[i].objectiveId, guides, index, route, route.stops[i].poiId);
          return c.images.length > 0 || c.pageUrl !== null;
        })
      : undefined;
    const withGuide = route && guidedIdx !== undefined ? route.stops[guidedIdx] : undefined;
    const stop = withGuide ?? (route && nextIdx !== null ? route.stops[nextIdx] : undefined);
    const r = decideAutoCard(autoMemo.current, {
      key: checkpointKey(route, nextIdx, checkpoints),
      enabled: autoCard,
      hasGuide: withGuide !== undefined,
      pinned: cardStateRef.current?.pinned ?? false,
    });
    autoMemo.current = r.memo;
    if (r.open && stop) cardActions.current.pin(stop.objectiveId, stop.poiId);
  }, [route, nextIdx, checkpoints, guides, index, autoCard, doneObjectiveIds, skippedObjectiveIds, selectedTaskIds, completedTaskIds]);
  const toggleAutoCard = () => {
    const next = !autoCard;
    setAutoCard(next);
    try {
      storage()?.setItem(AUTO_CARD_KEY, String(next));
    } catch {
      // 저장하지 못해도 이번 화면에서는 동작한다.
    }
  };
  const toggleFloorAuto = () => {
    const next = !floorAuto;
    // 자동을 끄면 지금 보이는 층에 머문다.
    if (!next) setFloorChoice(chooseFloor(floor, route, nextIdx));
    setFloorAuto(next);
    try {
      storage()?.setItem(FLOOR_AUTO_KEY, String(next));
    } catch {
      // 저장하지 못해도 이번 화면에서는 동작한다.
    }
  };
  // 고른 층의 그림을 지상 그림 위에 겹친다. 1층이 아니면 지상 그림을 흐리게 깐다.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasFloors) return;
    groundRef.current?.setOpacity(floor === '1' ? 1 : GROUND_DIM);
    for (const k of FLOOR_ORDER) floorOverlaysRef.current[k]?.setOpacity(k === floor ? 1 : 0);
  }, [floor, hasFloors, mapObj]);
  // 레이드 중에 완료로 기록한 퀘스트의 정류장도 완료로 그린다.
  const doneIds = useMemo(
    () => [
      ...doneInRaid({ doneObjectiveIds, route, selectedTaskIds, completedTaskIds }, (id) => index.objectives.get(id)?.taskId),
    ],
    [index, doneObjectiveIds, route, selectedTaskIds, completedTaskIds],
  );
  const showExitWarning = route?.exitRestrictionMissing ?? false;
  // 경고 띠가 생기거나 없어지면 지도 칸 높이가 바뀌므로 Leaflet에 알린다.
  useEffect(() => {
    mapRef.current?.invalidateSize();
  }, [showExitWarning]);
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    const hasRoute = route !== null;
    // 미션 마커(후보·정류장). 줌 0 미만이면 랜드마크 반경 안에 3곳 이상 몰린 마커를 하나로 합친다.
    const missionMarks: MissionMark[] = [];
    const drawMission = new Map<MissionMark, () => void>();
    const queueMission = (mark: MissionMark, draw: () => void) => {
      missionMarks.push(mark);
      drawMission.set(mark, draw);
    };
    const flushMissions = () => {
      const { merged, singles } = mergeLandmarks(missionMarks, LANDMARKS, merging ? MERGE_BELOW_ZOOM - 1 : MERGE_BELOW_ZOOM);
      for (const m of singles) drawMission.get(m)!();
      for (const g of merged) {
        const icon = L.divIcon({ className: 'pin pin-landmark', html: g.label, iconSize: [g.label.length * 9 + 14, 22] });
        // 합친 마커에는 여러 층의 미션이 들어 있으므로 흐리게 하지 않는다.
        L.marker(latLng(g), { icon, zIndexOffset: markerZ('landmark', hasRoute), keyboard: false })
          .on('click', () => landmarkRef.current(g))
          .addTo(layer);
      }
    };
    // 층이 있으면 지금 층이 아닌 마커는 흐리게 둔다(지상 소속 = '1').
    const dim = (f: FloorKey) => (hasFloors ? markerOpacity(f, floor) : 1);
    const add = (p: { sx: number; sy: number }, icon: L.DivIcon, lines: string[] | HTMLElement, z = 0, f: FloorKey = '1') => {
      const m = L.marker(latLng(p), { icon, zIndexOffset: z, keyboard: false, opacity: dim(f) });
      m.bindTooltip(Array.isArray(lines) ? tip(lines) : lines, { direction: 'top', className: 'tip' });
      return m.addTo(layer);
    };
    // 미션 마커는 툴팁 대신 미션 카드를 연다.
    const addMission = (p: Poi, icon: L.DivIcon, objectiveId: string, z = 0, f: FloorKey = poiFloor(p)) => {
      const a = cardActions.current;
      return L.marker(latLng(p), { icon, zIndexOffset: z, keyboard: false, opacity: dim(f) })
        .on('mouseover', () => a.hover(objectiveId, p.id))
        .on('mouseout', () => a.leave())
        .on('click', () => a.pin(objectiveId, p.id))
        .addTo(layer);
    };

    // 영역 미션 경계. 루트 전에는 선택한 퀘스트의 영역, 루트 뒤에는 루트에 든 영역.
    for (const a of areasToShow(data, route, selectedTaskIds, doneObjectiveIds)) {
      const o = dim('1');
      L.polygon(a.outline.map(latLng), { ...AREA_STYLE, opacity: o, fillOpacity: (AREA_STYLE.fillOpacity ?? 0) * o }).addTo(layer);
    }

    // 랜드마크를 합치는 줌에서는 리조트가 작아 계단·잠긴 문·출입구·계단 표시가 합친 마커를 가리므로 그리지 않는다.
    // 1층의 리조트 출입구(툴팁만, 누르는 동작 없음). 계단·잠긴 문보다 아래에 깔린다.
    for (const e of hasFloors ? entrancesToShow(index.entrances, floor, merging) : []) {
      add(e, pin('pin-entrance', 14, ENTRANCE_HTML), [entranceTip(e)], ENTRANCE_Z, floor);
    }
    if (hasFloors && !merging) {
      // 지금 층의 계단(툴팁: 이어진 다른 층)과 잠긴 문(툴팁: 열쇠).
      for (const s of index.stairs) {
        const c = s.centers[floor];
        if (c && s.floors.includes(floor)) add(c, pin('pin-stair', 16, STAIR_HTML), [stairTip(s, floor)], 0, floor);
      }
      for (const l of locksOn(data.locks, floor)) add(l, pin('pin-lock', 16, KEY_HTML), ['잠긴 문', `열쇠: ${l.keyName}`], 0, floor);
    }

    // 맵 이동은 루트와 상관없이 늘 보인다. 루트 후보가 아니다.
    for (const t of data.transits) {
      add(t, pin('pin-transit', 20, TRANSIT_HTML), transitTipLines(t), markerZ('transit', hasRoute));
      const cls = routeMap.transitLabelLeft.has(t.id) ? 'is-transit is-left' : 'is-transit';
      nameLabel(transitLabel(t), cls, latLng(t), tip(transitTipLines(t))).setOpacity(dim('1')).addTo(layer);
    }

    // 루트가 있으면 고른 탈출구만 보인다. "모든 탈출구"를 켜면 나머지도 작게 보인다.
    for (const p of exitPoisToShow(data.pois, route, showAllExits)) {
      const s = exitMarkerStyle(p, route?.exitPoiId ?? null);
      add(p, pin(s.cls, s.size, EXIT_HTML), exitTip(p), s.z);
      nameLabel(p.label, p.conditional ? 'is-exit is-conditional' : 'is-exit', latLng(p), exitTip(p)).setOpacity(dim('1')).addTo(layer);
    }

    if (spawnPoiId === null) {
      for (const p of data.pois) {
        if (p.kind !== 'spawn') continue;
        add(p, pin('pin-spawn', 16), spawnTip(p.label, p, routeMap.undergroundSpawnNote === true), markerZ('spawn', false)).on('click', () => pickRef.current(p.id));
      }
    } else {
      const spawn = index.pois.get(spawnPoiId);
      if (spawn) add(spawn, pin('pin-start', 22, 'S'), spawnTip(`스폰 · ${spawn.label}`, spawn, routeMap.undergroundSpawnNote === true), markerZ('spawn', hasRoute));
    }

    if (!route) {
      for (const [id, objectiveId] of candidateObjectives(data, selectedTaskIds, doneObjectiveIds)) {
        const p = index.pois.get(id);
        if (p) queueMission({ poiId: p.id, objectiveId, sx: p.sx, sy: p.sy }, () => addMission(p, pin('pin-candidate', 16), objectiveId, markerZ('mission', false)));
      }
      flushMissions();
      return;
    }

    // 루트가 고르지 않은 후보 지점은 번호 없이 흐리게 둔다(설계 6.3).
    for (const c of otherCandidates(route, index.objectives)) {
      const p = index.pois.get(c.poiId);
      if (p) {
        queueMission({ poiId: p.id, objectiveId: c.objectiveId, sx: p.sx, sy: p.sy }, () =>
          addMission(p, pin('pin-candidate is-other', 10), c.objectiveId, markerZ('otherCandidate', true)),
        );
      }
    }

    const states = legStates(route, nextIdx);
    route.legs.forEach((leg, k) => {
      // 지금 층 토막은 진하게, 다른 층 토막은 흐린 점선.
      for (const seg of legSegments(leg)) {
        const style = !hasFloors || seg.floor === floor ? LEG_STYLE[states[k]] : { ...LEG_STYLE[states[k]], ...OTHER_FLOOR_LEG };
        L.polyline(seg.points.map(latLng), { ...style, interactive: false }).addTo(layer);
      }
      if (!hasFloors || merging || states[k] === 'passed') return;
      // 이 층에서 계단으로 층을 바꾸는 곳: "↑ 3층". 누르면 그 층으로 바꾼다.
      for (const step of stairSteps(leg, index.stairs)) {
        if (step.from !== floor) continue;
        const text = stairBadge(step);
        const icon = L.divIcon({ className: 'pin pin-stairstep', html: text, iconSize: [text.length * 9 + 10, 20] });
        L.marker(latLng(step.at), { icon, zIndexOffset: markerZ('stop', true), keyboard: false })
          .on('click', () => pickFloorRef.current(step.to))
          .addTo(layer);
      }
    });
    for (const m of stopMarkers(route.stops, nextIdx, doneIds, index.pois, skippedObjectiveIds, checkpoints)) {
      const p = index.pois.get(m.poiId);
      if (!p) continue;
      const size = m.state === 'next' ? 32 : 26;
      // 합친 마커("3·4")는 글자 수만큼 넓힌다.
      const width = Math.max(size, m.label.length * 9 + 8);
      const icon = L.divIcon({ className: `pin pin-stop is-${m.state}`, html: m.label, iconSize: [width, size] });
      // 합친 마커("3·4")와 같은 자리 미션을 묶은 체크포인트는 다음에 할(없으면 첫) 정류장의 카드를 연다.
      const cpOf = m.indices.map((c) => checkpoints[c]);
      const i = nextIdx !== null && cpOf.some((cp) => cp.stops.includes(nextIdx)) ? nextIdx : cpOf[0].stops[0];
      // 정류장의 층은 루트가 실제로 둔 층(그 정류장으로 가는 구간의 끝점)이다.
      const f = route.legs[i]?.at(-1)?.floor ?? poiFloor(p);
      const z = markerZ(m.state === 'next' ? 'nextStop' : 'stop', true) - (m.state === 'done' || m.state === 'skipped' ? 1000 : 0);
      queueMission({ poiId: p.id, objectiveId: route.stops[i].objectiveId, sx: p.sx, sy: p.sy, stopIndices: m.indices }, () =>
        addMission(p, icon, route.stops[i].objectiveId, z, f),
      );
    }
    flushMissions();
  }, [data, index, route, checkpoints, spawnPoiId, selectedTaskIds, doneObjectiveIds, skippedObjectiveIds, doneIds, nextIdx, showAllExits, floor, hasFloors, merging, routeMap, latLng, LANDMARKS]);

  // 카드의 미션이 같은 자리 미션을 묶은 체크포인트에 들어 있으면 그 체크포인트의 미션들(카드 안에서 넘길 수 있게).
  const siblings = useMemo(() => {
    if (!card || !route) return [];
    const cp = checkpoints[checkpointIndexOf(checkpoints, route.stops.findIndex((s) => s.objectiveId === card.objectiveId))];
    if (!cp || cp.stops.length < 2) return [];
    return cp.stops.map((i) => ({
      objectiveId: route.stops[i].objectiveId,
      poiId: route.stops[i].poiId,
      label: index.objectives.get(route.stops[i].objectiveId)?.description ?? '',
    }));
  }, [card, route, checkpoints, index]);
  const content = useMemo(
    () => (card ? cardContent(card.objectiveId, guides, index, route, card.poiId) : null),
    [card, guides, index, route],
  );
  // 카드 크기는 내용을 그린 뒤에 알 수 있으므로 그린 직후 위치를 잡는다(마커 반대쪽, 지도 칸 안).
  useLayoutEffect(() => {
    const map = mapRef.current;
    const stage = stageRef.current;
    const el = cardRef.current;
    const p = card && index.pois.get(card.poiId);
    if (!map || !stage || !el || !p) {
      setCardPos(null);
      return;
    }
    const pt = map.latLngToContainerPoint(latLng(p));
    setCardPos(
      cardPlacement({ x: pt.x, y: pt.y }, { w: stage.clientWidth, h: stage.clientHeight }, { w: el.offsetWidth, h: el.offsetHeight }),
    );
  }, [card, content, index, viewTick, latLng]);
  // 사진을 바꾸거나 "더 보기"를 누르거나 사진이 늦게 뜨면 카드 크기가 바뀐다. 그때도 지도 칸 안으로 다시 맞춘다.
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !card) return;
    const ro = new ResizeObserver(() => setViewTick((t) => t + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [card]);

  return (
    <section className="map-col">
      <div className="map-bar">
        <span className={error ? 'map-bar-msg warn' : 'map-bar-msg'}>{barText(state, index, error)}</span>
        {route && (
          <button type="button" aria-pressed={showAllExits} onClick={() => setShowAllExits((v) => !v)}>
            모든 탈출구
          </button>
        )}
        <button
          type="button"
          aria-pressed={autoCard}
          title="체크포인트가 바뀔 때마다 그 미션의 수행 방법 카드를 자동으로 엽니다"
          onClick={toggleAutoCard}
        >
          카드 자동 열기
        </button>
        <button type="button" disabled={spawnPoiId === null} onClick={onResetSpawn}>
          스폰 다시 선택
        </button>
        {/* 완료 표시는 다음 레이드로 넘어가고, 스폰과 루트만 지운다. 루트를 잃으므로 한 번 더 묻는다. */}
        <button
          type="button"
          disabled={spawnPoiId === null}
          onClick={() => {
            if (window.confirm('레이드를 끝낼까요? 스폰과 루트를 지웁니다. 완료 표시는 다음 레이드로 넘어갑니다.')) onEndRaid();
          }}
        >
          레이드 종료
        </button>
        <BugReportLink />
      </div>
      {showExitWarning && (
        <div className="map-warn">경고: 퀘스트가 지정한 탈출구를 지도에서 찾지 못해 일반 탈출구 중에서 골랐습니다.</div>
      )}
      <div className="map-stage" ref={stageRef}>
        <div ref={hostRef} className="map-host" />
        <GuideCard
          ref={cardRef}
          content={content}
          contentKey={card ? `${card.objectiveId}:${card.poiId}` : ''}
          pinned={card?.pinned ?? false}
          siblings={siblings}
          currentId={card?.objectiveId ?? ''}
          onSwitch={(s) => cardActions.current.pin(s.objectiveId, s.poiId)}
          // 위치를 잡기 전 첫 그림은 보이지 않게 둔다(크기만 잰다).
          style={cardPos ? { left: cardPos.left, top: cardPos.top } : { left: 0, top: 0, visibility: 'hidden' }}
          onClose={() => cardActions.current.close()}
          onPin={() => card && cardActions.current.pin(card.objectiveId, card.poiId)}
          onMouseEnter={() => cardActions.current.stay()}
          onMouseLeave={() => cardActions.current.leave()}
        />
        {DEBUG_FLOORS && <FloorDebug />}
        {hasFloors && <FloorSwitch floor={floor} auto={floorAuto} onPick={pickFloor} onToggleAuto={toggleFloorAuto} />}
        {WallEditor && mapObj && hasFloors && (
          <Suspense fallback={null}>
            <WallEditor map={mapObj} floor={floor} />
          </Suspense>
        )}
        <ul className="map-legend" aria-label="지도 범례">
          {LEGEND.map((l) => (
            <li key={l.cls}>
              <span className={`pin ${l.cls}`}>
                {l.cls === 'pin-transit' ? (
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <path className="halo" d={TRANSIT_CHEVRONS} />
                    <path className="chev" d={TRANSIT_CHEVRONS} />
                  </svg>
                ) : l.cls === 'pin-exit' ? (
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <rect className="sign" x="0.75" y="0.75" width="18.5" height="18.5" />
                    <g className="fig">
                      <rect {...EXIT_DOOR} />
                      <circle {...EXIT_HEAD} />
                      <path d={EXIT_BODY} />
                    </g>
                  </svg>
                ) : (
                  l.text
                )}
              </span>
              {l.label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function barText(state: AppState, index: DataIndex, error: string | null): string {
  if (error) return `계산 실패: ${error}`;
  if (state.spawnPoiId === null) return '스폰한 위치를 클릭하세요';
  if (!state.route) return '루트 계산 중';
  return `체크포인트 ${groupCheckpoints(state.route, index.pois, index.objectives).length} · 총 ${Math.round(state.route.totalMeters)} m`;
}
