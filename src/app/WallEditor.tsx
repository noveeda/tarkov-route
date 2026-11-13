import L from 'leaflet';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { FloorKey } from '../engine/layered.ts';
import { parseWalls, serializeWalls, type ResortWalls } from '../engine/walls.ts';
import { FLOOR_LABEL } from '../maps/shoreline-resort.ts';
import { SHORELINE } from '../maps/shoreline.ts';
import './wallEditor.css';
import { axisLock, editReducer, initialEdit, pickSegment, type EditAction, type EditState, type SegKind } from './wallEdit.ts';

// ?edit=walls 벽·문 편집 도구(개발 서버 전용, MapView가 그때만 불러온다).
// 층 버튼으로 고른 층 위에 벽(밝은 선)·문(초록 선)을 겹쳐 그리고, 고친 결과를 개발 서버 플러그인(scripts/vite-walls-plugin.ts)으로
// src/maps/shoreline-resort-walls.json에 저장한다. 저장한 뒤 npm run draft:walls -- --force(닫힌 방 다시 열기, 출입구는 지킴)와
// npm run build:walls로 격자와 거리 행렬을 다시 만든다. 1층은 외벽(주황, 지도에서 뽑음)을 눌러 출입구를 찍는다.

const ENDPOINT = '/__resort-walls'; // scripts/vite-walls-plugin.ts의 WALLS_ENDPOINT
const H = SHORELINE.viewBox.height;
const latLng = (p: { sx: number; sy: number }): L.LatLngTuple => [H - p.sy, p.sx];
const toSvg = (ll: L.LatLng) => ({ sx: Math.round(ll.lng * 100) / 100, sy: Math.round((H - ll.lat) * 100) / 100 });
const PICK_PX = 6; // 선분 고르기 허용 거리(화면 px)

const STYLE = {
  walls: { color: '#f1e9cc', weight: 3 },
  doors: { color: '#8fb573', weight: 5 },
  selected: { color: '#e0a526', weight: 6 },
  exterior: { color: '#ff7a1a', weight: 3 },
  entrances: { color: '#3ddc5a', weight: 9 },
};

type Mode = SegKind | 'select' | 'entrances';
const MODE_LABEL: Record<Mode, string> = { walls: '벽', doors: '문', select: '선택', entrances: '출입구' };
type Action = EditAction | { type: 'load'; walls: ResortWalls };

function reducer(s: EditState | null, a: Action): EditState | null {
  if (a.type === 'load') return initialEdit(a.walls);
  return s && editReducer(s, a);
}

export default function WallEditor({ map, floor }: { map: L.Map; floor: FloorKey }) {
  const [state, dispatch] = useReducer(reducer, null);
  const [mode, setMode] = useState<Mode>('walls');
  const [start, setStart] = useState<{ sx: number; sy: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const previewRef = useRef<L.Polyline | null>(null);
  // 지도 이벤트 처리기는 한 번 붙이므로 지금 값은 ref로 읽는다.
  const live = useRef({ state, mode, start, floor });
  useEffect(() => {
    live.current = { state, mode, start, floor };
  });

  useEffect(() => {
    fetch(ENDPOINT)
      .then((r) => r.text())
      .then((t) => dispatch({ type: 'load', walls: parseWalls(t) }))
      .catch((e: unknown) => setMessage(`불러오기 실패: ${String(e)}`));
  }, []);

  // 층을 바꾸면 그리던 선분과 고른 선분을 버린다(고른 번호는 그 층의 번호다).
  const [shownFloor, setShownFloor] = useState(floor);
  if (shownFloor !== floor) {
    setShownFloor(floor);
    setStart(null);
    dispatch({ type: 'select', pick: null });
  }

  useEffect(() => {
    const layer = L.layerGroup().addTo(map);
    const preview = L.polyline([], { color: '#e0a526', weight: 2, dashArray: '4 4', interactive: false }).addTo(map);
    layerRef.current = layer;
    previewRef.current = preview;
    const onClick = (e: L.LeafletMouseEvent) => {
      const { state: s, mode: m, start: a, floor: f } = live.current;
      if (!s) return;
      const p = toSvg(e.latlng);
      if (m === 'select') {
        const tol = PICK_PX / 2 ** map.getZoom();
        dispatch({ type: 'select', pick: pickSegment(s.walls.floors[f], p, tol) });
        return;
      }
      if (m === 'entrances') {
        dispatch({ type: 'toggleEntrance', floor: f, p });
        return;
      }
      if (!a) {
        setStart(p);
        return;
      }
      const b = e.originalEvent.shiftKey ? axisLock(a, p) : p;
      dispatch({ type: 'add', floor: f, kind: m, seg: { a, b } });
      setStart(null);
    };
    const onMove = (e: L.LeafletMouseEvent) => {
      const a = live.current.start;
      if (!a) return;
      const p = toSvg(e.latlng);
      preview.setLatLngs([latLng(a), latLng(e.originalEvent.shiftKey ? axisLock(a, p) : p)]);
    };
    const onKey = (e: KeyboardEvent) => {
      const f = live.current.floor;
      if (e.key === 'Delete' || e.key === 'Backspace') dispatch({ type: 'removeSelected', floor: f });
      else if (e.key === 'Escape') setStart(null);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch({ type: 'undo' });
      }
    };
    map.on('click', onClick);
    map.on('mousemove', onMove);
    document.addEventListener('keydown', onKey);
    return () => {
      map.off('click', onClick);
      map.off('mousemove', onMove);
      document.removeEventListener('keydown', onKey);
      layer.remove();
      preview.remove();
    };
  }, [map]);

  // 지금 층의 벽·문을 다시 그린다. 고른 선분은 앰버.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !state) return;
    layer.clearLayers();
    const fw = state.walls.floors[floor];
    // 외벽(주황) 위에 실내 벽·문, 맨 위에 출입구(초록 굵은 선 + 번호).
    for (const s of fw.exterior ?? []) L.polyline([latLng(s.a), latLng(s.b)], { ...STYLE.exterior, interactive: false }).addTo(layer);
    for (const kind of ['walls', 'doors'] as const) {
      fw[kind].forEach((s, i) => {
        const picked = state.selected?.kind === kind && state.selected.index === i;
        L.polyline([latLng(s.a), latLng(s.b)], { ...(picked ? STYLE.selected : STYLE[kind]), interactive: false }).addTo(layer);
      });
    }
    (fw.entrances ?? []).forEach((s, i) => {
      L.polyline([latLng(s.a), latLng(s.b)], { ...STYLE.entrances, interactive: false }).addTo(layer);
      const mid = { sx: (s.a.sx + s.b.sx) / 2, sy: (s.a.sy + s.b.sy) / 2 };
      const icon = L.divIcon({ className: 'we-entrance-num', html: String(i + 1), iconSize: [18, 18] });
      L.marker(latLng(mid), { icon, interactive: false }).addTo(layer);
    });
    if (!start) previewRef.current?.setLatLngs([]);
  }, [state, floor, start]);

  const save = async () => {
    if (!state) return;
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', body: serializeWalls(state.walls) });
      const out = (await res.json()) as { ok: boolean; message?: string };
      if (!out.ok) throw new Error(out.message);
      dispatch({ type: 'saved' });
      setMessage('저장했습니다. 격자 다시 만들기: npm run draft:walls -- --force && npm run build:walls (출입구는 지킵니다)');
    } catch (e) {
      setMessage(`저장 실패: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  if (!state) return <div className="wall-editor">{message ?? '벽 파일 불러오는 중'}</div>;
  const fw = state.walls.floors[floor];
  return (
    <div className="wall-editor">
      <div className="we-title">벽·문 편집 · {FLOOR_LABEL[floor]}</div>
      <div className="we-modes" role="group" aria-label="그리기 모드">
        {(['walls', 'doors', 'select', 'entrances'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            disabled={m === 'entrances' && !fw.exterior?.length}
            onClick={() => {
              setMode(m);
              setStart(null);
            }}
          >
            {MODE_LABEL[m]}
          </button>
        ))}
      </div>
      <label className="we-check">
        <input type="checkbox" checked={fw.status === 'reviewed'} onChange={() => dispatch({ type: 'toggleReviewed', floor })} />
        확인 완료(이 층)
      </label>
      <div className="we-count">
        벽 {fw.walls.length} · 문 {fw.doors.length}
        {fw.exterior && ` · 외벽 ${fw.exterior.length} · 출입구 ${fw.entrances?.length ?? 0}`}
        {state.dirty && ' · 저장 안 함'}
      </div>
      <div className="we-actions">
        <button type="button" disabled={state.history.length === 0} onClick={() => dispatch({ type: 'undo' })}>
          되돌리기
        </button>
        <button type="button" disabled={!state.dirty} onClick={() => void save()}>
          저장
        </button>
      </div>
      {fw.exterior && !fw.entrances?.length && <div className="we-hint">출입구가 없어 외벽(주황)은 아직 격자에 굽지 않습니다</div>}
      {fw.exterior && <div className="we-hint">출입구: 외벽을 눌러 추가(폭 1.5m) · 출입구를 다시 눌러 지우기</div>}
      <div className="we-hint">두 번 눌러 선분 · Shift 수평·수직 · 선택 후 Delete 지우기 · Ctrl+Z 되돌리기 · Esc 그리기 취소</div>
      {message && <div className="we-msg">{message}</div>}
    </div>
  );
}
