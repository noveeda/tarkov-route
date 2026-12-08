import { useEffect, useState, type ReactNode } from 'react';
import type { GuideData, MapData } from '../data/types.ts';
import type { FloorsMeta } from '../engine/layered.ts';
import type { InitRequest, WorkerResponse } from '../engine/questWorkerCore.ts';
import type { RouteMap } from '../maps/route-maps.ts';
import { BugReportLink } from './BugReportLink.tsx';
import { panelTabs, PORTRAIT_QUERY, TAB_LABEL, useMediaQuery } from './layout.ts';
import { Planner } from './Planner.tsx';
import './app.css';

type Loaded = { worker: Worker; data: MapData; guides: GuideData | null; floors: FloorsMeta | null };

// Worker를 띄우고 데이터가 오기를 기다린다. 데이터가 오면 Planner가 저장된 상태를 복원한다.
export function App({ routeMap, mapLabel, mapSelect }: { routeMap: RouteMap; mapLabel: string; mapSelect: ReactNode }) {
  const portrait = useMediaQuery(PORTRAIT_QUERY);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL('../engine/quest.worker.ts', import.meta.url), { type: 'module' });
    let ready = false;
    worker.addEventListener('message', (e: MessageEvent<WorkerResponse>) => {
      const m = e.data;
      if (m.type === 'ready') {
        ready = true;
        setLoaded({ worker, data: m.data, guides: m.guides, floors: m.floors });
      } else if (m.type === 'error' && m.requestId === undefined) {
        setLoadError(m.message);
      }
    });
    // Worker 스크립트 자체를 못 불러온 경우. 데이터를 받은 뒤의 오류는 계산 요청별 error로 온다.
    worker.addEventListener('error', (e) => {
      if (!ready) setLoadError(e.message || 'Worker를 시작하지 못했습니다');
    });
    worker.postMessage({ type: 'init', mapId: routeMap.id } satisfies InitRequest);
    return () => {
      worker.terminate();
      setLoaded(null);
    };
  }, [routeMap.id]);

  if (!loaded || loadError) {
    return (
      <div className={portrait ? 'app is-portrait' : 'app'}>
        {portrait && (
          <div className="mission-bar">
            <section className="next">
              <h4>다음 미션</h4>
            </section>
          </div>
        )}
        <aside className="panel panel-left">
          <div className="panel-top">
            <div className="panel-head">
              <span className="panel-head-map">
                {mapSelect}
                <span>· PMC</span>
              </span>
            </div>
            <div className="tabs">
              {panelTabs(portrait).map((tab) => (
                <button key={tab} type="button" disabled>{TAB_LABEL[tab]}</button>
              ))}
            </div>
          </div>
        </aside>
        <section className="map-col" aria-label="지도">
          <div className="map-bar">
            <span className="map-bar-msg">{mapLabel}</span>
            <BugReportLink />
          </div>
          <div className="map-stage map-stage-pending">
            {loadError ? (
              <div className="map-load-message" role="alert">
                <strong>지도를 불러오지 못했습니다</strong>
                <span>{loadError}</span>
                {import.meta.env.DEV && !loadError.includes('npm run build:data') && (
                  <span>데이터를 다시 만들려면 npm run build:data를 실행하세요.</span>
                )}
              </div>
            ) : (
              <div className="map-load-message" role="status">
                <span className="map-load-spinner" aria-hidden="true" />
                {mapLabel} 지도 불러오는 중…
              </div>
            )}
          </div>
        </section>
        {!portrait && (
          <aside className="panel panel-right">
            <section><h4>다음 미션</h4></section>
          </aside>
        )}
      </div>
    );
  }
  return <Planner routeMap={routeMap} data={loaded.data} guides={loaded.guides} floors={loaded.floors} worker={loaded.worker} mapSelect={mapSelect} />;
}
