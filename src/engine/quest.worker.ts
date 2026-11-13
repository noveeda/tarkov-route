import { dataDir, ROUTE_MAPS } from '../maps/route-maps.ts';
import { createHandler, loadData, type PlanRequest, type WorkerRequest, type WorkerResponse } from './questWorkerCore.ts';

// 첫 메시지(init)로 맵을 받아 그 맵의 데이터를 한 번 받고, 이후 plan 요청마다 루트를 계산한다.
let onPlan: ((req: PlanRequest) => void) | null = null;

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const m = e.data;
  if (m.type === 'init') {
    onPlan = createHandler(
      (msg: WorkerResponse) => self.postMessage(msg),
      loadData(fetch, `${import.meta.env.BASE_URL}${dataDir(m.mapId)}`, undefined, ROUTE_MAPS[m.mapId]?.hasFloors ?? true),
    );
  } else {
    onPlan?.(m);
  }
};
