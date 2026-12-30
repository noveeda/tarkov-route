import { BugReportLink } from './BugReportLink.tsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, type ReactNode } from 'react';
import { gameToSvg, planeSize, tileTransformation } from '../engine/coords.ts';
import { isOnBaseLevel, type MapEntry } from '../maps/registry.ts';
import { PORTRAIT_QUERY, useMediaQuery } from './layout.ts';
import './maps.css';

type Props = { map: MapEntry; mapSelect: ReactNode };

const BASE_PANE = 'mapBase';
const LABEL_PANE = 'mapLabels';
const FIT_MIN_ZOOM = -10; // getBoundsZoom이 0이나 이전 최소 단계에서 잘리지 않게 맞추기 전에 잠시 둔다.
const LABEL_PX = 13; // 라벨 size 100%의 글자 크기
const SVG_ATTRIBUTION =
  '지도·데이터: <a href="https://tarkov.dev" target="_blank" rel="noreferrer">tarkov.dev</a> (CC BY-NC-SA 4.0)' +
  ' · Escape from Tarkov © Battlestate Games';
// 랩 타일은 tarkov.dev가 만든 그림이다. 타일 그림의 라이선스 표기는 찾지 못했다(보고서 참고).
const TILE_ATTRIBUTION =
  '지도 타일·데이터: <a href="https://tarkov.dev" target="_blank" rel="noreferrer">tarkov.dev</a>' +
  ' · Escape from Tarkov © Battlestate Games';
const EMPTY = '이 맵의 퀘스트는 준비 중입니다';

// 퀘스트가 아직 없는 맵: 지도 그림과 지명만 보여 준다.
export function MapPreview({ map, mapSelect }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  // 세로 모니터에서는 쇼어라인 화면처럼 지도를 위에, 안내 패널을 아래에 쌓는다.
  const portrait = useMediaQuery(PORTRAIT_QUERY);

  useEffect(() => {
    const plane = planeSize(map);
    const H = plane.height;
    // 평면 (sx, sy) ↔ Leaflet [lat, lng] = [H − sy, sx]. 쇼어라인 MapView와 같은 약속이다.
    const bounds: L.LatLngBoundsExpression = [[0, 0], [H, plane.width]];
    // 확대 단계와 타일 좌표를 tarkov-dev와 맞춘다(coords.ts tileTransformation).
    const [a, b, c, d] = tileTransformation(map);
    const crs = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(a, b, c, d) });
    const maxZoom = Math.max(7, map.maxZoom);
    const lmap = L.map(hostRef.current!, {
      crs,
      minZoom: FIT_MIN_ZOOM, // 아래 fit()에서 다시 정한다.
      maxZoom,
      zoomSnap: 0.25,
      doubleClickZoom: false,
      attributionControl: false,
    });
    lmap.createPane(BASE_PANE).style.zIndex = '250';
    lmap.createPane(LABEL_PANE).style.zIndex = '300';
    if (map.svgUrl) {
      L.imageOverlay(import.meta.env.BASE_URL + map.svgUrl.slice(1), bounds, { pane: BASE_PANE, className: 'map-base' }).addTo(lmap);
    } else if (map.tileUrl) {
      L.tileLayer(map.tileUrl, {
        pane: BASE_PANE,
        className: 'map-base',
        tileSize: map.tileSize ?? 256,
        bounds,
        minNativeZoom: map.minZoom,
        maxNativeZoom: map.maxZoom,
        maxZoom,
      }).addTo(lmap);
    }
    for (const label of map.labels) {
      if (!isOnBaseLevel(map, label)) continue;
      const { sx, sy } = gameToSvg(map, label.position[0], label.position[1]);
      const el = document.createElement('span');
      el.textContent = label.text;
      el.style.fontSize = `${(LABEL_PX * (label.size ?? 100)) / 100}px`;
      if (label.rotation) el.style.transform = `translate(-50%, -50%) rotate(${label.rotation}deg)`;
      const icon = L.divIcon({ className: 'map-label is-place', html: el, iconSize: [0, 0] });
      L.marker([H - sy, sx], { icon, interactive: false, keyboard: false, pane: LABEL_PANE }).addTo(lmap);
    }
    L.control
      .attribution({ prefix: false, position: 'bottomright' })
      .addAttribution(map.svgUrl ? SVG_ATTRIBUTION : TILE_ATTRIBUTION)
      .addTo(lmap);
    // 지도 전체가 보이게 맞춘다. tarkov-dev의 최소 단계가 그보다 크면 한 단계 더 물러설 수 있게 한다.
    // 최소 단계를 먼저 낮춰야 칸이 줄었을 때 getBoundsZoom이 이전 최소 단계에서 잘리지 않는다.
    // 맞춘 뒤에 다시 올리므로 지금 단계가 새 최소보다 작아져 다시 확대되는 일은 없다.
    const fit = () => {
      lmap.setMinZoom(FIT_MIN_ZOOM);
      const zoom = lmap.getBoundsZoom(bounds);
      lmap.fitBounds(bounds, { animate: false });
      lmap.setMinZoom(Math.min(map.minZoom, zoom - 0.5));
    };
    fit();
    // 지도 칸 크기가 바뀌면(세로 ↔ 가로 배치 전환 포함) 다시 맞춘다. invalidateSize는 크기가 실제로 바뀌었을 때만 resize를 낸다.
    lmap.on('resize', fit);
    const ro = new ResizeObserver(() => lmap.invalidateSize());
    ro.observe(hostRef.current!);
    return () => {
      ro.disconnect();
      lmap.remove();
    };
  }, [map]);

  // 배치가 바뀌어도 지도 칸(map-col)의 자리는 그대로 두어 Leaflet을 다시 만들지 않는다.
  // 가로: 맵 선택·안내 | 지도 | 안내. 세로: 위 띠(맵 선택 · 지도 보기)와 지도, 아래 안내 패널.
  return (
    <div className={portrait ? 'app is-portrait is-preview' : 'app'}>
      <aside className="panel panel-left">
        {!portrait && (
          <div className="panel-top">
            <div className="panel-head">
              <span className="panel-head-map">
                {mapSelect}
                <span>· PMC</span>
              </span>
            </div>
          </div>
        )}
        <p className="map-empty">{EMPTY}</p>
      </aside>
      <section className="map-col">
        <div className="map-bar">
          {portrait ? (
            <span className="map-bar-msg panel-head-map">
              {mapSelect}
              <span>· 지도 보기</span>
            </span>
          ) : (
            <span className="map-bar-msg">{map.label} · 지도 보기</span>
          )}
          <BugReportLink />
        </div>
        <div className="map-stage">
          <div ref={hostRef} className="map-host" />
        </div>
      </section>
      {!portrait && (
        <aside className="panel panel-right">
          <p className="map-empty">{EMPTY}</p>
        </aside>
      )}
    </div>
  );
}
