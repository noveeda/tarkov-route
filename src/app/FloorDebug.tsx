import { useEffect, useMemo, useState } from 'react';
import { parseCostGrid, type CostGridMeta } from '../engine/grid.ts';
import { parseLayeredGrid, type FloorKey, type FloorsMeta, type LayeredGrid } from '../engine/layered.ts';
import { FLOOR_LABEL, FLOOR_ORDER, RESORT_STAIRS } from '../maps/shoreline-resort.ts';
import { debugLinkMarks, debugPixels, debugRegion, debugStairCells } from './floorDebug.ts';

// 개발용(?debug=floors): 리조트 도면 창 자리에 층별 비용 격자, 계단 칸, 계단 링크를 겹쳐 보여 준다.

type Loaded = { meta: FloorsMeta; lg: LayeredGrid };

async function loadFloors(): Promise<Loaded> {
  const base = `${import.meta.env.BASE_URL}data/shoreline/`;
  const get = async (name: string) => {
    const res = await fetch(base + name);
    if (!res.ok) throw new Error(`${name}: ${res.status} (npm run build:data)`);
    return res;
  };
  const groundMeta = (await (await get('cost-grid.json')).json()) as CostGridMeta;
  const ground = parseCostGrid(groundMeta, await (await get('cost-grid.bin')).arrayBuffer());
  const meta = (await (await get('floors.json')).json()) as FloorsMeta;
  const files: Record<string, ArrayBuffer> = {};
  for (const l of meta.layers) if (l.file) files[l.file] = await (await get(l.file)).arrayBuffer();
  return { meta, lg: parseLayeredGrid(meta, ground, files) };
}

const LABEL = new Map(RESORT_STAIRS.map((s) => [s.id, s.label]));

export function FloorDebug() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [floor, setFloor] = useState<FloorKey>('1');
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    loadFloors().then(setLoaded, (e: unknown) => setError(String(e)));
  }, []);

  const view = useMemo(() => {
    if (!loaded) return null;
    const { lg, meta } = loaded;
    const layer = lg.layers.findIndex((l) => l.key === floor);
    const region = debugRegion(lg);
    const canvas = document.createElement('canvas');
    canvas.width = region.width;
    canvas.height = region.height;
    canvas.getContext('2d')!.putImageData(new ImageData(debugPixels(lg, layer, region), region.width, region.height), 0, 0);
    return {
      region,
      image: canvas.toDataURL(),
      stairs: debugStairCells(meta.stairs, floor, region),
      marks: debugLinkMarks(lg, layer, region),
    };
  }, [loaded, floor]);

  return (
    <div className="floor-debug" role="dialog" aria-label="리조트 층 격자 디버그">
      <div className="fd-head">
        <span className="fd-title">층 격자 디버그 · 리조트</span>
        <div className="fd-tabs" role="tablist">
          {FLOOR_ORDER.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={floor === key} onClick={() => setFloor(key)}>
              {FLOOR_LABEL[key]}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
          확대
        </button>
      </div>
      {error && <div className="fd-msg warn">불러오지 못함: {error}</div>}
      {!error && !view && <div className="fd-msg">불러오는 중</div>}
      {view && (
        <>
          <div className="fd-scroll">
            <svg
              className="fd-plan"
              style={{ width: zoom ? '250%' : '100%' }}
              viewBox={`0 0 ${view.region.width} ${view.region.height}`}
            >
              <image href={view.image} width={view.region.width} height={view.region.height} preserveAspectRatio="none" />
              {view.stairs.map((c) => (
                <rect key={`${c.col}:${c.row}`} className="fd-stair" x={c.col} y={c.row} width={1} height={1} />
              ))}
              {view.marks.map((m) => (
                <g key={`${m.stair}:${m.col}:${m.row}`}>
                  <rect className="fd-link" x={m.col - 0.5} y={m.row - 0.5} width={2} height={2} />
                  <text
                    className="fd-label"
                    x={m.side === 'left' ? m.col - 1.5 : m.col + 2.5}
                    y={m.row - 1}
                    textAnchor={m.side === 'left' ? 'end' : 'start'}
                  >
                    {m.text}
                  </text>
                </g>
              ))}
            </svg>
          </div>
          <ul className="fd-legend">
            <li><span className="sw sw-0" />통과 불가·잠긴 방</li>
            <li><span className="sw sw-10" />바닥·지형 10</li>
            <li><span className="sw sw-15" />숲 15</li>
            <li><span className="sw sw-20" />건물 20</li>
            <li><span className="sw sw-stair" />계단 칸</li>
            <li><span className="sw sw-link" />링크 칸(비용 2)</li>
          </ul>
          <table className="fd-links">
            <tbody>
              {view.marks.map((m) => (
                <tr key={`${m.stair}:${m.col}:${m.row}`}>
                  <td>{LABEL.get(m.stair) ?? m.stair}</td>
                  <td>{m.text.slice(m.stair.length + 1)}</td>
                  <td>
                    칸 {m.col + view.region.col}, {m.row + view.region.row}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="fd-msg">
            범위 {view.region.width}×{view.region.height} m · 원점 ({view.region.col}, {view.region.row}) · 1층 = 지상 격자
          </div>
        </>
      )}
    </div>
  );
}
