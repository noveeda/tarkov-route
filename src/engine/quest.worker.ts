import { createHandler, loadData, type PlanRequest, type WorkerResponse } from './questWorkerCore.ts';

// 뜰 때 데이터를 한 번 받고, 이후 plan 요청마다 루트를 계산한다.
const onPlan = createHandler(
  (msg: WorkerResponse) => self.postMessage(msg),
  loadData(fetch, `${import.meta.env.BASE_URL}data/shoreline/`),
);

self.onmessage = (e: MessageEvent<PlanRequest>) => onPlan(e.data);
