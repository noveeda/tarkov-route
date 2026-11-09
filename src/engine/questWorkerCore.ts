import type { MapData, MatrixMeta } from '../data/types.ts';
import { parseCostGrid, type CostGrid, type CostGridMeta } from './grid.ts';
import { planQuestRoute, type QuestRoute } from './questRoute.ts';

// quest.worker.ts가 쓰는 부수 효과 없는 부분. 테스트는 이 모듈만 불러온다.

export type PlanRequest = { type: 'plan'; requestId: number; spawnPoiId: number; taskIds: string[]; doneObjectiveIds: string[] };
export type WorkerResponse =
  | { type: 'ready'; data: MapData }
  | { type: 'result'; requestId: number; route: QuestRoute; ms: number }
  | { type: 'error'; requestId?: number; message: string };

export type LoadedData = { data: MapData; meta: MatrixMeta; dist: Float32Array; grid: CostGrid };

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

// 받기·읽기 실패를 파일 이름을 붙인 오류로 바꾼다.
async function fetchFile<T>(fetchFn: typeof fetch, baseUrl: string, name: string, read: (res: Response) => Promise<T>): Promise<T> {
  try {
    const res = await fetchFn(baseUrl + name);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await read(res);
  } catch (err) {
    throw new Error(`${name} 불러오기 실패: ${errorMessage(err)}`);
  }
}

// baseUrl은 '/'로 끝난다(예: '/data/shoreline/').
export async function loadData(fetchFn: typeof fetch, baseUrl: string): Promise<LoadedData> {
  const json = <T>(name: string) => fetchFile(fetchFn, baseUrl, name, (r) => r.json() as Promise<T>);
  const bin = (name: string) => fetchFile(fetchFn, baseUrl, name, (r) => r.arrayBuffer());
  const [data, meta, distBuf, gridMeta, gridBuf] = await Promise.all([
    json<MapData>('quests.json'),
    json<MatrixMeta>('distance-matrix.json'),
    bin('distance-matrix.bin'),
    json<CostGridMeta>('cost-grid.json'),
    bin('cost-grid.bin'),
  ]);
  // Float32 리틀 엔디언, n × n.
  if (distBuf.byteLength !== meta.n * meta.n * 4) {
    throw new Error(`distance-matrix.bin 크기 불일치: ${distBuf.byteLength} 바이트, 기대값 ${meta.n * meta.n * 4}`);
  }
  return { data, meta, dist: new Float32Array(distBuf), grid: parseCostGrid(gridMeta, gridBuf) };
}

export function handlePlan(state: LoadedData, req: PlanRequest): QuestRoute {
  return planQuestRoute(state.data, state.meta, state.dist, state.grid, req.spawnPoiId, req.taskIds, req.doneObjectiveIds);
}

// 메시지 처리. 로드가 끝나면 ready(또는 requestId 없는 error)를 한 번 보낸다.
// 돌려주는 함수는 plan 요청을 받는다. 로드 전에 온 요청은 같은 Promise에 순서대로 걸어 두므로 로드 뒤 순서대로 답한다.
export function createHandler(post: (msg: WorkerResponse) => void, load: Promise<LoadedData>): (req: PlanRequest) => void {
  load.then(
    (state) => post({ type: 'ready', data: state.data }),
    (err) => post({ type: 'error', message: errorMessage(err) }),
  );
  return (req) => {
    load.then(
      (state) => {
        try {
          const t0 = performance.now();
          const route = handlePlan(state, req);
          post({ type: 'result', requestId: req.requestId, route, ms: performance.now() - t0 });
        } catch (err) {
          post({ type: 'error', requestId: req.requestId, message: errorMessage(err) });
        }
      },
      () => post({ type: 'error', requestId: req.requestId, message: '데이터를 불러오지 못했습니다' }),
    );
  };
}
