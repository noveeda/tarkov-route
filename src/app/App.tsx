import { useEffect, useState, type ReactNode } from 'react';
import type { GuideData, MapData } from '../data/types.ts';
import type { FloorsMeta } from '../engine/layered.ts';
import type { InitRequest, WorkerResponse } from '../engine/questWorkerCore.ts';
import type { RouteMap } from '../maps/route-maps.ts';
import { Planner } from './Planner.tsx';
import './app.css';

type Loaded = { worker: Worker; data: MapData; guides: GuideData | null; floors: FloorsMeta | null };

// Worker를 띄우고 데이터가 오기를 기다린다. 데이터가 오면 Planner가 저장된 상태를 복원한다.
export function App({ routeMap, mapSelect }: { routeMap: RouteMap; mapSelect: ReactNode }) {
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

  if (loadError) {
    return (
      <div className="screen-msg">
        <div className="screen-msg-title">데이터를 불러오지 못했습니다</div>
        <div className="screen-msg-detail">{loadError}</div>
        {/* 파일이 없거나 서로 다른 빌드면 데이터를 다시 만들어야 한다. 오류 문장에 이미 있으면 되풀이하지 않는다. */}
        {!loadError.includes('npm run build:data') && (
          <div className="screen-msg-detail">데이터 파일이 없거나 서로 맞지 않으면 npm run build:data로 다시 만드세요.</div>
        )}
        {/* 이 맵의 데이터가 없어도 다른 맵 지도는 볼 수 있게 한다. */}
        <div className="screen-msg-detail">{mapSelect}</div>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className="screen-msg">
        <div className="screen-msg-detail">데이터 불러오는 중</div>
        <div className="screen-msg-detail">{mapSelect}</div>
      </div>
    );
  }
  return <Planner routeMap={routeMap} data={loaded.data} guides={loaded.guides} floors={loaded.floors} worker={loaded.worker} mapSelect={mapSelect} />;
}
