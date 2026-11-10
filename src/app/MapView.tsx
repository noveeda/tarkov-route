import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MapData, Poi } from '../data/types.ts';
import { SHORELINE } from '../maps/shoreline.ts';
import { doneInRaid, type AppState } from './state.ts';
import {
  candidatePoiIds,
  exitMarkerStyle,
  exitPoisToShow,
  legStates,
  otherCandidates,
  stopMarkers,
  stopNumber,
  type DataIndex,
  type LegState,
} from './view.ts';

type Props = {
  data: MapData;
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
const ATTRIBUTION = '지도·데이터: <a href="https://tarkov.dev" target="_blank" rel="noreferrer">tarkov.dev</a> (CC BY-NC-SA 4.0)';

// SVG (sx, sy) ↔ Leaflet [lat, lng] = [viewBox.height − sy, sx]
const latLng = (p: { sx: number; sy: number }): L.LatLngTuple => [H - p.sy, p.sx];

const LEG_STYLE: Record<LegState, L.PolylineOptions> = {
  passed: { color: '#4d4838', weight: 3 },
  current: { color: '#e0a526', weight: 4 },
  remaining: { color: '#e0a526', weight: 2, dashArray: '8 6', opacity: 0.7 },
};

// 마커는 모양으로 종류를 구분한다: 스폰 원, 임무 후보 마름모, 정류장 사각형, 탈출구 삼각형.
// html에는 고정 문자열만 넣는다(데이터 문자열은 툴팁의 textContent로만).
function pin(cls: string, size: number, label = ''): L.DivIcon {
  return L.divIcon({ className: `pin ${cls}`, html: label, iconSize: [size, size] });
}

const TRIANGLE = '10,1.5 19,18.5 1,18.5';
const EXIT_HTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><polygon points="${TRIANGLE}"/></svg><span class="pin-tag">EX</span>`;

const LEGEND: Array<{ cls: string; label: string; text?: string }> = [
  { cls: 'pin-spawn', label: '스폰' },
  { cls: 'pin-candidate', label: '임무' },
  { cls: 'pin-stop', label: '정류장', text: '1' },
  { cls: 'pin-exit', label: '탈출구' },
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

export function MapView({ data, index, state, nextIdx, error, onPickSpawn, onResetSpawn, onEndRaid }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const pickRef = useRef(onPickSpawn);
  const [showAllExits, setShowAllExits] = useState(false);
  useEffect(() => {
    pickRef.current = onPickSpawn;
  }, [onPickSpawn]);

  useEffect(() => {
    const map = L.map(hostRef.current!, {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 3,
      zoomSnap: 0.25,
      doubleClickZoom: false, // 두 번 누르면 스폰을 두 번 고르게 되므로 끈다(1단계 교훈).
      attributionControl: false,
    });
    // 쌓는 순서: 지도 그림(250) < 경로선(overlayPane 400) < 마커(markerPane 600).
    map.createPane(BASE_PANE).style.zIndex = '250';
    L.imageOverlay(SHORELINE.svgUrl, BOUNDS, { pane: BASE_PANE, className: 'map-base' }).addTo(map);
    L.control.attribution({ prefix: false, position: 'bottomright' }).addAttribution(ATTRIBUTION).addTo(map);
    map.fitBounds(BOUNDS);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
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
    const add = (p: Poi, icon: L.DivIcon, lines: string[] | HTMLElement, z = 0) => {
      const m = L.marker(latLng(p), { icon, zIndexOffset: z, keyboard: false });
      m.bindTooltip(Array.isArray(lines) ? tip(lines) : lines, { direction: 'top', className: 'tip' });
      return m.addTo(layer);
    };

    // 루트가 있으면 고른 탈출구만 보인다. "모든 탈출구"를 켜면 나머지도 작게 보인다.
    for (const p of exitPoisToShow(data.pois, route, showAllExits)) {
      const s = exitMarkerStyle(p, route?.exitPoiId ?? null);
      add(p, pin(s.cls, s.size, EXIT_HTML), exitTip(p), s.z);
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
      for (const id of candidatePoiIds(data, selectedTaskIds)) {
        const p = index.pois.get(id);
        if (p) add(p, pin('pin-candidate', 16), [p.label]);
      }
      return;
    }

    // 루트가 고르지 않은 후보 지점은 번호 없이 흐리게 둔다(설계 6.3).
    for (const c of otherCandidates(route, index.objectives)) {
      const p = index.pois.get(c.poiId);
      if (p) add(p, pin('pin-candidate is-other', 10), [p.label, '다른 후보 위치'], -200);
    }

    const states = legStates(route, nextIdx);
    route.legs.forEach((leg, k) => {
      L.polyline(leg.map(latLng), { ...LEG_STYLE[states[k]], interactive: false }).addTo(layer);
    });
    for (const m of stopMarkers(route.stops, nextIdx, doneIds, index.pois)) {
      const p = index.pois.get(m.poiId);
      if (!p) continue;
      const lines = m.indices.map((i) => `${stopNumber(i)} ${index.objectives.get(route.stops[i].objectiveId)?.description ?? ''}`);
      const size = m.state === 'next' ? 32 : 26;
      // 합친 마커("3·4")는 글자 수만큼 넓힌다.
      const width = Math.max(size, m.label.length * 9 + 8);
      const icon = L.divIcon({ className: `pin pin-stop is-${m.state}`, html: m.label, iconSize: [width, size] });
      add(p, icon, lines, m.state === 'next' ? 1000 : m.state === 'done' ? -100 : 0);
    }
  }, [data, index, route, spawnPoiId, selectedTaskIds, doneIds, nextIdx, showAllExits]);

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
      <div className="map-stage">
        <div ref={hostRef} className="map-host" />
        <ul className="map-legend" aria-label="지도 범례">
          {LEGEND.map((l) => (
            <li key={l.cls}>
              <span className={`pin ${l.cls}`}>
                {l.cls === 'pin-exit' ? (
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <polygon points={TRIANGLE} />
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
