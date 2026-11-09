import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { gameToSvg, svgToGame } from '../engine/coords';
import { parseCostGrid, type CostGrid, type CostGridMeta } from '../engine/grid';
import type { PlannedRoute, RoutePoint } from '../engine/route';
import type { PlanRequest, PlanResponse } from '../engine/route.worker';
import { SHORELINE } from '../maps/shoreline';
import './spike.css';

// 시험 화면: 점을 찍고 Worker로 루트를 계산해 지도 위에 그린다. 1단계 검증용으로 버릴 코드다.

type Points = { start: RoutePoint | null; targets: RoutePoint[]; exits: RoutePoint[] };
type Mode = 'start' | 'target' | 'exit' | 'erase';
type Result = { route: PlannedRoute; ms: number; points: Points };

const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'start', label: '시작점' },
  { id: 'target', label: '목표' },
  { id: 'exit', label: '탈출구' },
  { id: 'erase', label: '지우기' },
];

const STORAGE_KEY = 'tarkov-route.spike.points';
const EMPTY: Points = { start: null, targets: [], exits: [] };
const ERASE_PX = 12;
const AMBER = '#e0a526';
const BASE_PANE = 'spikeBase';
const GRID_PANE = 'spikeGrid';

const H = SHORELINE.viewBox.height;
const MAP_BOUNDS: L.LatLngBoundsExpression = [[0, 0], [H, SHORELINE.viewBox.width]];

// SVG (sx, sy) ↔ Leaflet [lat, lng] = [viewBox.height − sy, sx]
const svgLatLng = (sx: number, sy: number): L.LatLngTuple => [H - sy, sx];
const gameLatLng = (p: RoutePoint): L.LatLngTuple => {
  const { sx, sy } = gameToSvg(SHORELINE, p.x, p.z);
  return svgLatLng(sx, sy);
};

function loadPoints(): Points {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Points>;
      if (Array.isArray(p.targets) && Array.isArray(p.exits)) {
        return { start: p.start ?? null, targets: p.targets, exits: p.exits };
      }
    }
  } catch {
    // 저장소를 못 쓰면 빈 배치로 시작한다.
  }
  return EMPTY;
}

// 클릭 위치에서 ERASE_PX 안에 있는 점 하나를 지운다. 없으면 그대로 돌려준다.
function erase(points: Points, map: L.Map, click: L.Point): Points {
  const near = (p: RoutePoint) => map.latLngToContainerPoint(gameLatLng(p)).distanceTo(click) <= ERASE_PX;
  if (points.start && near(points.start)) return { ...points, start: null };
  const ti = points.targets.findIndex(near);
  if (ti >= 0) return { ...points, targets: points.targets.filter((_, i) => i !== ti) };
  const ei = points.exits.findIndex(near);
  if (ei >= 0) return { ...points, exits: points.exits.filter((_, i) => i !== ei) };
  return points;
}

// 0 = 빨강, 10 = 투명, 15 = 초록, 20 = 파랑
const GRID_RGB: Record<number, [number, number, number]> = {
  0: [220, 50, 40],
  15: [60, 200, 70],
  20: [60, 110, 230],
};

function drawGrid(grid: CostGrid): string {
  const canvas = document.createElement('canvas');
  canvas.width = grid.width;
  canvas.height = grid.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(grid.width, grid.height);
  for (let i = 0; i < grid.costs.length; i++) {
    const rgb = GRID_RGB[grid.costs[i]];
    if (!rgb) continue;
    img.data.set(rgb, i * 4);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

let gridImage: Promise<{ url: string; grid: CostGrid }> | null = null;
function loadGridImage() {
  gridImage ??= Promise.all([
    fetch('/data/shoreline/cost-grid.json').then((r) => r.json() as Promise<CostGridMeta>),
    fetch('/data/shoreline/cost-grid.bin').then((r) => r.arrayBuffer()),
  ]).then(([meta, buf]) => {
    const grid = parseCostGrid(meta, buf);
    return { url: drawGrid(grid), grid };
  });
  gridImage.catch(() => {
    gridImage = null;
  });
  return gridImage;
}

function icon(cls: string, label: string | number = '', size = 16): L.DivIcon {
  return L.divIcon({ className: `pt ${cls}`, html: String(label), iconSize: [size, size] });
}

export function SpikeApp() {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const [mode, setMode] = useState<Mode>('target');
  const [points, setPoints] = useState<Points>(loadPoints);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(false);

  // 점을 바꾸면 이전 결과는 맞지 않으므로 숨긴다.
  const current = result && result.points === points ? result : null;

  useEffect(() => {
    const map = L.map(hostRef.current!, {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 3,
      zoomSnap: 0.25,
      doubleClickZoom: false, // 두 번 누르면 점이 두 개 찍히므로 끈다.
    });
    // 쌓는 순서: 지도 그림(300) < 비용 격자(350) < 루트 선(overlayPane 400) < 마커(markerPane 600).
    map.createPane(BASE_PANE).style.zIndex = '300';
    map.createPane(GRID_PANE).style.zIndex = '350';
    L.imageOverlay(SHORELINE.svgUrl, MAP_BOUNDS, {
      pane: BASE_PANE,
      className: 'spike-map',
      attribution: '지도: tarkov.dev (CC BY-NC-SA 4.0)',
    }).addTo(map);
    map.fitBounds(MAP_BOUNDS);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const w = new Worker(new URL('../engine/route.worker.ts', import.meta.url), { type: 'module' });
    w.onerror = (e) => {
      setBusy(false);
      setError(`Worker 오류: ${e.message}`);
    };
    workerRef.current = w;
    return () => {
      w.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(points));
    } catch {
      // 저장하지 못해도 화면은 그대로 쓴다.
    }
  }, [points]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      if (mode === 'erase') {
        setPoints((prev) => erase(prev, map, e.containerPoint));
        return;
      }
      const p = svgToGame(SHORELINE, e.latlng.lng, H - e.latlng.lat);
      setPoints((prev) =>
        mode === 'start'
          ? { ...prev, start: p }
          : mode === 'target'
            ? { ...prev, targets: [...prev.targets, p] }
            : { ...prev, exits: [...prev.exits, p] },
      );
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!showGrid || !map) return;
    let overlay: L.ImageOverlay | null = null;
    let cancelled = false;
    loadGridImage().then(
      ({ url, grid }) => {
        if (cancelled) return;
        const bounds: L.LatLngBoundsExpression = [
          svgLatLng(0, grid.height * grid.cellSize),
          svgLatLng(grid.width * grid.cellSize, 0),
        ];
        overlay = L.imageOverlay(url, bounds, { pane: GRID_PANE, className: 'spike-grid', opacity: 0.45 }).addTo(map);
      },
      (err: unknown) => setError(`비용 격자 불러오기 실패: ${String(err)}`),
    );
    return () => {
      cancelled = true;
      overlay?.remove();
    };
  }, [showGrid]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    const r = current?.route;

    if (r) {
      for (const leg of r.legs) {
        L.polyline(
          leg.map((p) => svgLatLng(p.sx, p.sy)),
          { color: AMBER, weight: 3, interactive: false },
        ).addTo(layer);
      }
      // 옮겨진 점: 원래 위치 → 옮긴 위치. 옮긴 시작점은 첫 구간의 첫 점, 옮긴 목표는 그 목표에 도착하는 구간의 끝점이다.
      const moved = (from: RoutePoint, to: { sx: number; sy: number } | undefined) => {
        if (!to) return;
        L.polyline([gameLatLng(from), svgLatLng(to.sx, to.sy)], {
          color: AMBER,
          weight: 1.5,
          dashArray: '4 4',
          interactive: false,
        }).addTo(layer);
      };
      for (const i of r.snapped) {
        if (i === -1) {
          if (points.start) moved(points.start, r.legs[0]?.[0]);
        } else {
          const k = r.order.indexOf(i);
          if (k >= 0) moved(points.targets[i], r.legs[k].at(-1));
        }
      }
    }

    const badTargets = new Set(r?.unreachableTargets);
    const badExits = new Set(r?.unreachableExits);
    points.exits.forEach((p, i) => {
      const cls = badExits.has(i) ? 'pt-exit pt-bad' : r?.exit === i ? 'pt-exit pt-exit-chosen' : 'pt-exit';
      L.marker(gameLatLng(p), { icon: icon(cls, '', r?.exit === i ? 20 : 14), interactive: false }).addTo(layer);
    });
    points.targets.forEach((p, i) => {
      const k = r ? r.order.indexOf(i) : -1;
      const cls = badTargets.has(i) ? 'pt-target pt-bad' : 'pt-target';
      L.marker(gameLatLng(p), { icon: icon(cls, k >= 0 ? k + 1 : ''), interactive: false }).addTo(layer);
    });
    if (points.start) {
      // planRoute는 시작점을 옮길 수 없으면 구간 없이 모든 목표와 탈출구를 도달 불가로 돌려준다.
      const startBad =
        !!r &&
        r.legs.length === 0 &&
        points.targets.length + points.exits.length > 0 &&
        r.unreachableTargets.length === points.targets.length &&
        r.unreachableExits.length === points.exits.length;
      L.marker(gameLatLng(points.start), {
        icon: icon(startBad ? 'pt-start pt-bad' : 'pt-start', '', 14),
        interactive: false,
        zIndexOffset: 1000,
      }).addTo(layer);
    }
  }, [points, current]);

  const calc = () => {
    const w = workerRef.current;
    const start = points.start;
    if (!w || !start) return;
    const sent = points;
    setBusy(true);
    setError(null);
    w.onmessage = (e: MessageEvent<PlanResponse>) => {
      setBusy(false);
      if (e.data.type === 'error') setError(e.data.message);
      else setResult({ route: e.data.route, ms: e.data.ms, points: sent });
    };
    const req: PlanRequest = { type: 'plan', start, targets: sent.targets, exits: sent.exits };
    w.postMessage(req);
  };

  return (
    <div className="spike">
      <header className="spike-bar">
        <span className="spike-title">경로 시험 · 쇼어라인</span>
        <div className="spike-group">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <button type="button" className="spike-calc" disabled={!points.start || busy} onClick={calc}>
          {busy ? '계산 중' : '계산'}
        </button>
        <label className="spike-toggle">
          <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} />
          비용 격자 보기
        </label>
        <div className="spike-stats">
          <span>
            목표 {points.targets.length} · 탈출구 {points.exits.length}
          </span>
          {current && (
            <>
              <span>계산 {current.ms.toFixed(0)} ms</span>
              <span>실제 거리 {current.route.totalMeters.toFixed(0)} m</span>
              <span>환산 거리 {current.route.totalCost.toFixed(0)}</span>
            </>
          )}
          {error && <span className="spike-error">{error}</span>}
        </div>
      </header>
      <div ref={hostRef} className="spike-map-host" />
    </div>
  );
}
