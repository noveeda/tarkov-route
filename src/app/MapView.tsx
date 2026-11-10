import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GuideData, MapData, Poi } from '../data/types.ts';
import { gameToSvg } from '../engine/coords.ts';
import { SHORELINE, SHORELINE_LABELS, SHORELINE_TRANSIT_LABEL_LEFT } from '../maps/shoreline.ts';
import { FloorDebug } from './FloorDebug.tsx';
import { GuideCard } from './GuideCard.tsx';
import { cardContent, cardPlacement } from './guideCard.ts';
import { doneInRaid, type AppState } from './state.ts';
import {
  areasToShow,
  candidateObjectives,
  exitMarkerStyle,
  exitPoisToShow,
  legStates,
  otherCandidates,
  stopMarkers,
  transitLabel,
  transitTipLines,
  type DataIndex,
  type LegState,
} from './view.ts';

type Props = {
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

const H = SHORELINE.viewBox.height;
const BOUNDS: L.LatLngBoundsExpression = [[0, 0], [H, SHORELINE.viewBox.width]];
const BASE_PANE = 'mapBase';
const LABEL_PANE = 'mapLabels';
const ATTRIBUTION =
  '지도·데이터: <a href="https://tarkov.dev" target="_blank" rel="noreferrer">tarkov.dev</a> (CC BY-NC-SA 4.0)' +
  ' · Escape from Tarkov © Battlestate Games';
// 개발용 층 격자 화면. 주소에 ?debug=floors를 붙이면 뜬다.
const DEBUG_FLOORS = new URLSearchParams(window.location.search).get('debug') === 'floors';
const CLOSE_DELAY_MS = 300; // 마커에서 마우스를 떼고 카드가 닫히기까지. 그 사이 카드로 옮기면 닫지 않는다.

// SVG (sx, sy) ↔ Leaflet [lat, lng] = [viewBox.height − sy, sx]
const latLng = (p: { sx: number; sy: number }): L.LatLngTuple => [H - p.sy, p.sx];

// 영역 미션 경계: 앰버 1px 점선 테두리, 채움 투명도 0.08.
const AREA_STYLE: L.PolylineOptions = { color: '#e0a526', weight: 1, dashArray: '4 4', fillColor: '#e0a526', fillOpacity: 0.08, interactive: false };

const LEG_STYLE: Record<LegState, L.PolylineOptions> = {
  passed: { color: '#4d4838', weight: 3 },
  current: { color: '#e0a526', weight: 4 },
  remaining: { color: '#e0a526', weight: 2, dashArray: '8 6', opacity: 0.7 },
};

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
  { cls: 'pin-stop', label: '정류장', text: '1' },
  { cls: 'pin-exit', label: '탈출구' },
  { cls: 'pin-transit', label: '맵 이동' },
];

// 툴팁 문자열은 데이터에서 오므로 HTML로 넣지 않는다.
function tip(lines: string[]): HTMLElement {
  const el = document.createElement('div');
  el.textContent = lines.join('\n');
  return el;
}

function exitTip(p: Poi): HTMLElement {
  return tip(p.conditionReason ? [p.label, p.conditionReason] : [p.label]);
}

// 지명 글자. 데이터 문자열(탈출구 이름)도 들어오므로 textContent로만 넣는다. 클릭은 지도로 통과한다.
function nameLabel(text: string, cls: string, at: L.LatLngTuple): L.Marker {
  const el = document.createElement('span');
  el.textContent = text;
  const icon = L.divIcon({ className: `map-label ${cls}`, html: el, iconSize: [0, 0] });
  return L.marker(at, { icon, interactive: false, keyboard: false, pane: LABEL_PANE });
}

// 미션 카드: 마커에 올리면 열리고(떼면 0.3초 뒤 닫힘), 클릭하면 고정된다.
// 고정은 닫기 버튼, Esc, 지도 빈 곳 클릭으로 풀리고, 다른 미션 마커를 클릭하면 그 마커로 바뀐다.
type CardTarget = { objectiveId: string; poiId: number; pinned: boolean };

export function MapView({ data, guides, index, state, nextIdx, error, onPickSpawn, onResetSpawn, onEndRaid }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const pickRef = useRef(onPickSpawn);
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
    L.imageOverlay(SHORELINE.svgUrl, BOUNDS, { pane: BASE_PANE, className: 'map-base' }).addTo(map);
    for (const l of SHORELINE_LABELS) {
      nameLabel(l.text, `is-${l.kind}`, latLng(gameToSvg(SHORELINE, l.x, l.z))).addTo(map);
    }
    L.control.attribution({ prefix: false, position: 'bottomright' }).addAttribution(ATTRIBUTION).addTo(map);
    map.fitBounds(BOUNDS);
    // 지도 빈 곳 클릭은 고정을 푼다(마커 클릭은 지도로 올라오지 않는다).
    map.on('click', () => cardActions.current.close());
    map.on('move zoom resize', () => setViewTick((t) => t + 1));
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    // 세로 ↔ 가로 배치가 바뀌거나 지도 칸 크기가 바뀌면 Leaflet에 알린다(창 크기 변화만으로는 다 잡히지 않는다).
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(hostRef.current!);
    return () => {
      ro.disconnect();
      map.remove();
      layerRef.current = null;
      mapRef.current = null;
    };
  }, []);

  const { route, spawnPoiId, doneObjectiveIds, selectedTaskIds, completedTaskIds } = state;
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
    const add = (p: { sx: number; sy: number }, icon: L.DivIcon, lines: string[] | HTMLElement, z = 0) => {
      const m = L.marker(latLng(p), { icon, zIndexOffset: z, keyboard: false });
      m.bindTooltip(Array.isArray(lines) ? tip(lines) : lines, { direction: 'top', className: 'tip' });
      return m.addTo(layer);
    };
    // 미션 마커는 툴팁 대신 미션 카드를 연다.
    const addMission = (p: Poi, icon: L.DivIcon, objectiveId: string, z = 0) => {
      const a = cardActions.current;
      return L.marker(latLng(p), { icon, zIndexOffset: z, keyboard: false })
        .on('mouseover', () => a.hover(objectiveId, p.id))
        .on('mouseout', () => a.leave())
        .on('click', () => a.pin(objectiveId, p.id))
        .addTo(layer);
    };

    // 영역 미션 경계. 루트 전에는 선택한 퀘스트의 영역, 루트 뒤에는 루트에 든 영역.
    for (const a of areasToShow(data, route, selectedTaskIds, doneObjectiveIds)) {
      L.polygon(a.outline.map(latLng), AREA_STYLE).addTo(layer);
    }

    // 맵 이동은 루트와 상관없이 늘 보인다. 루트 후보가 아니다.
    for (const t of data.transits) {
      add(t, pin('pin-transit', 20, TRANSIT_HTML), transitTipLines(t));
      const cls = SHORELINE_TRANSIT_LABEL_LEFT.has(t.id) ? 'is-transit is-left' : 'is-transit';
      nameLabel(transitLabel(t), cls, latLng(t)).addTo(layer);
    }

    // 루트가 있으면 고른 탈출구만 보인다. "모든 탈출구"를 켜면 나머지도 작게 보인다.
    for (const p of exitPoisToShow(data.pois, route, showAllExits)) {
      const s = exitMarkerStyle(p, route?.exitPoiId ?? null);
      add(p, pin(s.cls, s.size, EXIT_HTML), exitTip(p), s.z);
      nameLabel(p.label, p.conditional ? 'is-exit is-conditional' : 'is-exit', latLng(p)).addTo(layer);
    }

    if (spawnPoiId === null) {
      for (const p of data.pois) {
        if (p.kind !== 'spawn') continue;
        add(p, pin('pin-spawn', 16), [p.label]).on('click', () => pickRef.current(p.id));
      }
    } else {
      const spawn = index.pois.get(spawnPoiId);
      if (spawn) add(spawn, pin('pin-start', 22, 'S'), [`스폰 · ${spawn.label}`], 400);
    }

    if (!route) {
      for (const [id, objectiveId] of candidateObjectives(data, selectedTaskIds, doneObjectiveIds)) {
        const p = index.pois.get(id);
        if (p) addMission(p, pin('pin-candidate', 16), objectiveId);
      }
      return;
    }

    // 루트가 고르지 않은 후보 지점은 번호 없이 흐리게 둔다(설계 6.3).
    for (const c of otherCandidates(route, index.objectives)) {
      const p = index.pois.get(c.poiId);
      if (p) addMission(p, pin('pin-candidate is-other', 10), c.objectiveId, -200);
    }

    const states = legStates(route, nextIdx);
    route.legs.forEach((leg, k) => {
      L.polyline(leg.map(latLng), { ...LEG_STYLE[states[k]], interactive: false }).addTo(layer);
    });
    for (const m of stopMarkers(route.stops, nextIdx, doneIds, index.pois)) {
      const p = index.pois.get(m.poiId);
      if (!p) continue;
      const size = m.state === 'next' ? 32 : 26;
      // 합친 마커("3·4")는 글자 수만큼 넓힌다.
      const width = Math.max(size, m.label.length * 9 + 8);
      const icon = L.divIcon({ className: `pin pin-stop is-${m.state}`, html: m.label, iconSize: [width, size] });
      // 합친 마커("3·4")는 다음에 할(없으면 첫) 정류장의 카드를 연다.
      const i = m.indices.find((k) => k === nextIdx) ?? m.indices[0];
      addMission(p, icon, route.stops[i].objectiveId, m.state === 'next' ? 1000 : m.state === 'done' ? -100 : 0);
    }
  }, [data, index, route, spawnPoiId, selectedTaskIds, doneObjectiveIds, doneIds, nextIdx, showAllExits]);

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
  }, [card, content, index, viewTick]);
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
        <span className={error ? 'map-bar-msg warn' : 'map-bar-msg'}>{barText(state, error)}</span>
        {route && (
          <button type="button" aria-pressed={showAllExits} onClick={() => setShowAllExits((v) => !v)}>
            모든 탈출구
          </button>
        )}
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
          // 위치를 잡기 전 첫 그림은 보이지 않게 둔다(크기만 잰다).
          style={cardPos ? { left: cardPos.left, top: cardPos.top } : { left: 0, top: 0, visibility: 'hidden' }}
          onClose={() => cardActions.current.close()}
          onPin={() => card && cardActions.current.pin(card.objectiveId, card.poiId)}
          onMouseEnter={() => cardActions.current.stay()}
          onMouseLeave={() => cardActions.current.leave()}
        />
        {DEBUG_FLOORS && <FloorDebug />}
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

function barText(state: AppState, error: string | null): string {
  if (error) return `계산 실패: ${error}`;
  if (state.spawnPoiId === null) return '스폰한 위치를 클릭하세요';
  if (!state.route) return '루트 계산 중';
  return `정류장 ${state.route.stops.length} · 총 ${Math.round(state.route.totalMeters)} m`;
}
