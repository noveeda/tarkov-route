import type { GuideData, MapData, MatrixMeta } from '../data/types.ts';
import { parseCostGrid, type CostGrid, type CostGridMeta } from './grid.ts';
import { planQuestRoute, type QuestRoute } from './questRoute.ts';

// quest.worker.ts가 쓰는 부수 효과 없는 부분. 테스트는 이 모듈만 불러온다.

export type PlanRequest = { type: 'plan'; requestId: number; spawnPoiId: number; taskIds: string[]; doneObjectiveIds: string[] };
export type WorkerResponse =
  | { type: 'ready'; data: MapData; guides: GuideData | null }
  | { type: 'result'; requestId: number; route: QuestRoute; ms: number }
  | { type: 'error'; requestId?: number; message: string };

export type LoadedData = { data: MapData; meta: MatrixMeta; dist: Float32Array; grid: CostGrid; guides: GuideData | null };

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

const REBUILD_HINT = 'npm run build:data로 데이터를 다시 만드세요';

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
// guides.json(미션 카드의 위키 가이드)은 없거나 깨져도 앱이 돌아가야 하므로 guides를 null로 두고 경고만 한 번 남긴다.
export async function loadData(fetchFn: typeof fetch, baseUrl: string, warn: (msg: string) => void = console.warn): Promise<LoadedData> {
  const json = <T>(name: string) => fetchFile(fetchFn, baseUrl, name, (r) => r.json() as Promise<T>);
  const bin = (name: string) => fetchFile(fetchFn, baseUrl, name, (r) => r.arrayBuffer());
  const guidesP = json<GuideData>('guides.json').catch((err: unknown) => {
    warn(`${errorMessage(err)}. 미션 카드에 가이드 없이 진행합니다`);
    return null;
  });
  const [data, meta, distBuf, gridMeta, gridBuf, guides] = await Promise.all([
    json<MapData>('quests.json'),
    json<MatrixMeta>('distance-matrix.json'),
    bin('distance-matrix.bin'),
    json<CostGridMeta>('cost-grid.json'),
    bin('cost-grid.bin'),
    guidesP,
  ]);
  // 맵 이동(transits)이 생기기 전에 만든 quests.json. 행렬 검사는 통과하지만 지도를 그리다 멈춘다.
  if (!Array.isArray(data.transits)) {
    throw new Error(`quests.json에 맵 이동(transits)이 없음: 예전 빌드. ${REBUILD_HINT}`);
  }
  // 행렬 인덱스 = Poi id이므로, quests.json만 다시 만들고 행렬을 안 만들면 엉뚱한 지점끼리 거리를 읽는다.
  if (meta.n !== data.pois.length) {
    throw new Error(`distance-matrix.json이 quests.json과 맞지 않음: 지점 ${meta.n}개, quests.json은 ${data.pois.length}개. ${REBUILD_HINT}`);
  }
  if (meta.questsBuiltAt !== data.builtAt) {
    throw new Error(
      `distance-matrix.json이 다른 quests.json 빌드에서 나옴: ${meta.questsBuiltAt ?? '기록 없음'}, quests.json은 ${data.builtAt}. ${REBUILD_HINT}`,
    );
  }
  // Float32 리틀 엔디언, n × n.
  if (distBuf.byteLength !== meta.n * meta.n * 4) {
    throw new Error(`distance-matrix.bin 크기 불일치: ${distBuf.byteLength} 바이트, 기대값 ${meta.n * meta.n * 4}. ${REBUILD_HINT}`);
  }
  let grid: CostGrid;
  try {
    grid = parseCostGrid(gridMeta, gridBuf);
  } catch (err) {
    throw new Error(`cost-grid.bin: ${errorMessage(err)}. ${REBUILD_HINT}`);
  }
  return { data, meta, dist: new Float32Array(distBuf), grid, guides };
}

export function handlePlan(state: LoadedData, req: PlanRequest): QuestRoute {
  return planQuestRoute(state.data, state.meta, state.dist, state.grid, req.spawnPoiId, req.taskIds, req.doneObjectiveIds);
}

// 메시지 처리. 로드가 끝나면 ready(또는 requestId 없는 error)를 한 번 보낸다.
// 돌려주는 함수는 plan 요청을 받는다. 로드 전에 온 요청은 같은 Promise에 순서대로 걸어 두므로 로드 뒤 순서대로 답한다.
export function createHandler(post: (msg: WorkerResponse) => void, load: Promise<LoadedData>): (req: PlanRequest) => void {
  load.then(
    (state) => post({ type: 'ready', data: state.data, guides: state.guides }),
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
