import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, type ReactNode } from 'react';
import { gameToSvg, planeSize, tileTransformation } from '../engine/coords.ts';
import { isOnBaseLevel, type MapEntry } from '../maps/registry.ts';
import './maps.css';

type Props = { map: MapEntry; mapSelect: ReactNode };

const BASE_PANE = 'mapBase';
const LABEL_PANE = 'mapLabels';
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
      minZoom: -10, // 아래 getBoundsZoom이 0에서 잘리지 않게 한다. 맞춘 뒤 다시 정한다.
      maxZoom,
      zoomSnap: 0.25,
      doubleClickZoom: false,
      attributionControl: false,
    });
    lmap.createPane(BASE_PANE).style.zIndex = '250';
    lmap.createPane(LABEL_PANE).style.zIndex = '300';
    if (map.svgUrl) {
      L.imageOverlay(map.svgUrl, bounds, { pane: BASE_PANE, className: 'map-base' }).addTo(lmap);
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
    // 처음에는 지도 전체가 보이게 한다. tarkov-dev의 최소 단계가 그보다 크면 한 단계 더 물러설 수 있게 한다.
    lmap.setMinZoom(Math.min(map.minZoom, lmap.getBoundsZoom(bounds) - 0.5));
    lmap.fitBounds(bounds);
    return () => {
      lmap.remove();
    };
  }, [map]);

  return (
    <div className="app">
      <aside className="panel panel-left">
        <div className="panel-top">
          <div className="panel-head">
            <span className="panel-head-map">
              {mapSelect}
              <span>· PMC</span>
            </span>
          </div>
        </div>
        <p className="map-empty">{EMPTY}</p>
      </aside>
      <section className="map-col">
        <div className="map-bar">
          <span className="map-bar-msg">{map.label} · 지도 보기</span>
        </div>
        <div className="map-stage">
          <div ref={hostRef} className="map-host" />
        </div>
      </section>
      <aside className="panel panel-right">
        <p className="map-empty">{EMPTY}</p>
      </aside>
    </div>
  );
}
