// tests/engine/quest.worker.test.ts
import { buildDistanceMatrix } from '../../scripts/build-distance-matrix';
import type { GuideData, MapData, Poi } from '../../src/data/types';
import type { CostGridMeta } from '../../src/engine/grid';
import type { FloorsMeta, LayeredGrid } from '../../src/engine/layered';
import { planQuestRoute } from '../../src/engine/questRoute';
import {
  createHandler,
  handlePlan,
  loadData,
  type LoadedData,
  type PlanRequest,
  type WorkerResponse,
} from '../../src/engine/questWorkerCore';
import { gridFrom } from './helpers';

// 9 × 3 빈 격자. 스폰(왼쪽) → 목표 두 개 → 탈출구(오른쪽).
const grid = gridFrom(['.........', '.........', '.........']);
const poi = (id: number, kind: Poi['kind'], col: number): Poi => ({
  id, kind, sx: col + 0.5, sy: 1.5, floor: '지상', label: `p${id}`,
});
const pois: Poi[] = [poi(0, 'spawn', 0), poi(1, 'objective', 3), poi(2, 'objective', 6), poi(3, 'exit', 8)];
const data: MapData = {
  mapId: 'shoreline',
  builtAt: '2026-11-10T00:00:00.000Z',
  source: '',
  pois,
  transits: [],
  quests: [
    {
      id: 'q1', name: 'q1', trader: 't', minPlayerLevel: 1, kappa: false, wikiLink: '', otherMapObjectives: 0,
      objectives: [
        { id: 'o1', taskId: 'q1', type: 'visit', kind: 'route', description: '', optional: false, candidates: [1], keys: [] },
        { id: 'o2', taskId: 'q1', type: 'visit', kind: 'route', description: '', optional: false, candidates: [2], keys: [] },
      ],
    },
  ],
};
const { meta, dist } = buildDistanceMatrix(grid, pois, data.builtAt);
const gridMeta: CostGridMeta = { mapId: 'shoreline', width: 9, height: 3, cellSize: 1, builtAt: '', paintOrder: [] };

const BASE = '/data/shoreline/';

const guides: GuideData = {
  builtAt: '2026-11-10T00:00:00.000Z',
  quests: { q1: { taskId: 'q1', pageTitle: 'Q1', pageUrl: 'https://escapefromtarkov.fandom.com/wiki/Q1', text: 'Go.', images: [] } },
  objectiveImages: { o1: { images: [], exact: false } },
};

function files(): Record<string, BodyInit> {
  return {
    'guides.json': JSON.stringify(guides),
    'quests.json': JSON.stringify(data),
    'distance-matrix.json': JSON.stringify(meta),
    'distance-matrix.bin': dist.slice().buffer,
    'cost-grid.json': JSON.stringify(gridMeta),
    'cost-grid.bin': grid.costs.slice().buffer,
  };
}

// baseUrl 아래 파일만 내주고, 없는 파일은 404.
function fakeFetch(served: Record<string, BodyInit>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const name = url.startsWith(BASE) ? url.slice(BASE.length) : null;
    if (name === null || !(name in served)) return new Response('not found', { status: 404 });
    return new Response(served[name]);
  }) as typeof fetch;
}

const loaded = (): LoadedData => ({ data, meta, dist, grid, guides, floors: null });

describe('loadData', () => {
  test('다섯 파일을 받아 MapData·행렬·격자로 만든다', async () => {
    const state = await loadData(fakeFetch(files()), BASE);
    expect(state.data).toEqual(data);
    expect(state.meta).toEqual(meta);
    expect(state.dist).toEqual(dist);
    expect(state.grid).toEqual(grid);
    expect(state.floors).toBeNull();
  });

  test('층 격자가 없는 맵은 floors.json을 받지 않는다(개발 서버는 없는 파일에 index.html을 200으로 준다)', async () => {
    const served = { ...files(), 'floors.json': '<!doctype html><html></html>' };
    const state = await loadData(fakeFetch(served), BASE, undefined, false);
    expect(state.floors).toBeNull();
    expect(state.grid).toEqual(grid);
  });

  test('floors.json이 있으면 층 파일까지 받아 층 격자 묶음으로 만든다', async () => {
    const floors: FloorsMeta = {
      mapId: 'shoreline', builtAt: '', cellSize: 1, stairs: [], walls: { U: 'draft', 1: 'draft', 2: 'draft', 3: 'draft' },
      layers: [
        { key: '1', file: null, originCol: 0, originRow: 0, width: 9, height: 3 },
        { key: '2', file: 'floor-2.bin', originCol: 2, originRow: 0, width: 2, height: 2 },
      ],
      links: [{ a: { layer: 0, col: 2, row: 0 }, b: { layer: 1, col: 0, row: 0 }, cost: 2, stair: 's' }],
    };
    const served = { ...files(), 'floors.json': JSON.stringify(floors), 'floor-2.bin': new Uint8Array([10, 10, 10, 10]).buffer };
    const state = await loadData(fakeFetch(served), BASE);
    const lg = state.grid as LayeredGrid;
    expect(lg.layers.map((l) => l.key)).toEqual(['1', '2']);
    expect(lg.layers[0].grid).toEqual(grid);
    expect(lg.links).toHaveLength(1);
    expect(state.floors).toEqual(floors); // 계단 안내용으로 화면에 넘긴다
  });

  test('층 파일이 없으면 그 파일 이름을 담아 거부한다', async () => {
    const floors: FloorsMeta = {
      mapId: 'shoreline', builtAt: '', cellSize: 1, stairs: [], walls: { U: 'draft', 1: 'draft', 2: 'draft', 3: 'draft' }, links: [],
      layers: [
        { key: '1', file: null, originCol: 0, originRow: 0, width: 9, height: 3 },
        { key: '2', file: 'floor-2.bin', originCol: 2, originRow: 0, width: 2, height: 2 },
      ],
    };
    await expect(loadData(fakeFetch({ ...files(), 'floors.json': JSON.stringify(floors) }), BASE)).rejects.toThrow(/floor-2\.bin/);
  });

  test('guides.json도 받아 함께 돌려준다', async () => {
    const state = await loadData(fakeFetch(files()), BASE, () => {});
    expect(state.guides).toEqual(guides);
  });

  test('guides.json이 없으면(404) guides는 null이고 경고를 한 번 남긴다. 나머지는 정상', async () => {
    const served = files();
    delete served['guides.json'];
    const warnings: string[] = [];
    const state = await loadData(fakeFetch(served), BASE, (m) => warnings.push(m));
    expect(state.guides).toBeNull();
    expect(state.data).toEqual(data);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/guides\.json.*404/);
  });

  test('guides.json이 깨져 있으면 guides는 null이고 경고를 한 번 남긴다', async () => {
    const warnings: string[] = [];
    const state = await loadData(fakeFetch({ ...files(), 'guides.json': '{' }), BASE, (m) => warnings.push(m));
    expect(state.guides).toBeNull();
    expect(warnings).toHaveLength(1);
  });

  test('파일 하나가 404면 그 파일 이름을 담아 거부한다', async () => {
    const served = files();
    delete served['cost-grid.bin'];
    await expect(loadData(fakeFetch(served), BASE)).rejects.toThrow(/cost-grid\.bin.*404/);
  });

  test('JSON이 깨져 있으면 그 파일 이름을 담아 거부한다', async () => {
    await expect(loadData(fakeFetch({ ...files(), 'quests.json': '{' }), BASE)).rejects.toThrow(/quests\.json/);
  });

  test('행렬의 지점 수가 quests.json과 다르면 build:data 안내와 함께 거부한다', async () => {
    const other = { ...meta, n: meta.n + 1 };
    const bigger = new Float32Array(other.n * other.n).buffer;
    const served = { ...files(), 'distance-matrix.json': JSON.stringify(other), 'distance-matrix.bin': bigger };
    await expect(loadData(fakeFetch(served), BASE)).rejects.toThrow(/distance-matrix\.json.*quests\.json.*npm run build:data/);
  });

  test('행렬이 다른 quests.json 빌드에서 나왔으면 build:data 안내와 함께 거부한다', async () => {
    const stale = { ...meta, questsBuiltAt: '2026-11-01T00:00:00.000Z' };
    const served = { ...files(), 'distance-matrix.json': JSON.stringify(stale) };
    await expect(loadData(fakeFetch(served), BASE)).rejects.toThrow(/distance-matrix\.json.*quests\.json.*npm run build:data/);
  });

  test('맵 이동(transits)이 없는 예전 quests.json이면 build:data 안내와 함께 거부한다', async () => {
    const { transits: _, ...old } = data;
    await expect(loadData(fakeFetch({ ...files(), 'quests.json': JSON.stringify(old) }), BASE)).rejects.toThrow(
      /transits.*npm run build:data/,
    );
  });

  test('격자 바이트 수가 맞지 않으면 cost-grid.bin 이름과 build:data 안내를 담아 거부한다', async () => {
    const short = grid.costs.slice(1).buffer;
    await expect(loadData(fakeFetch({ ...files(), 'cost-grid.bin': short }), BASE)).rejects.toThrow(
      /cost-grid\.bin.*npm run build:data/,
    );
  });

  test('행렬 바이트 수가 n·n·4가 아니면 거부한다', async () => {
    const short = dist.slice(0, dist.length - 1).buffer;
    await expect(loadData(fakeFetch({ ...files(), 'distance-matrix.bin': short }), BASE)).rejects.toThrow(
      /distance-matrix\.bin/,
    );
  });
});

describe('handlePlan', () => {
  test('인자를 그대로 넘겨 planQuestRoute 결과를 돌려준다', () => {
    const req: PlanRequest = { type: 'plan', requestId: 7, spawnPoiId: 0, taskIds: ['q1'], doneObjectiveIds: ['o1'] };
    const route = handlePlan(loaded(), req);
    expect(route).toEqual(planQuestRoute(data, meta, dist, grid, 0, ['q1'], ['o1']));
    // 완료한 o1은 빠지고 o2만 간다.
    expect(route.spawnPoiId).toBe(0);
    expect(route.stops.map((s) => s.objectiveId)).toEqual(['o2']);
    expect(route.exitPoiId).toBe(3);
  });
});

describe('createHandler', () => {
  function deferred() {
    let resolve!: (s: LoadedData) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<LoadedData>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const req = (requestId: number, extra?: Partial<PlanRequest>): PlanRequest => ({
    type: 'plan', requestId, spawnPoiId: 0, taskIds: ['q1'], doneObjectiveIds: [], ...extra,
  });

  test('로드 전 요청은 모아 두었다가 ready 다음에 순서대로 답한다', async () => {
    const posted: WorkerResponse[] = [];
    const load = deferred();
    const onPlan = createHandler((m) => posted.push(m), load.promise);
    onPlan(req(1));
    onPlan(req(2, { doneObjectiveIds: ['o1'] }));
    await flush();
    expect(posted).toEqual([]);

    load.resolve(loaded());
    await flush();
    expect(posted.map((m) => m.type)).toEqual(['ready', 'result', 'result']);
    const [ready, r1, r2] = posted;
    expect(ready).toEqual({ type: 'ready', data, guides, floors: null });
    if (r1.type !== 'result' || r2.type !== 'result') throw new Error('unreachable');
    expect(r1.requestId).toBe(1);
    expect(r1.route.stops.map((s) => s.objectiveId)).toEqual(['o1', 'o2']);
    expect(r1.ms).toBeGreaterThanOrEqual(0);
    expect(r2.requestId).toBe(2);
    expect(r2.route.stops.map((s) => s.objectiveId)).toEqual(['o2']);

    // 로드 뒤에 온 요청도 답한다.
    onPlan(req(3));
    await flush();
    expect(posted).toHaveLength(4);
    expect(posted[3]).toMatchObject({ type: 'result', requestId: 3 });
  });

  test('handlePlan이 던지면 requestId를 담은 error로 답하고 다음 요청을 계속 받는다', async () => {
    const posted: WorkerResponse[] = [];
    // 행렬은 도달 가능하다는데 격자는 전부 막혀서 A*가 실패한다(빌드 불일치).
    const blocked = gridFrom(['#########', '#########', '#########']);
    const load = deferred();
    const onPlan = createHandler((m) => posted.push(m), load.promise);
    load.resolve({ ...loaded(), grid: blocked });
    await flush();
    onPlan(req(5));
    onPlan(req(6, { taskIds: [] }));
    await flush();
    expect(posted[1]).toEqual({ type: 'error', requestId: 5, message: expect.stringContaining('경로 없음') });
    // 퀘스트 없이 탈출구로만 가는 요청도 같은 이유로 실패한다. 중요한 건 응답이 온다는 것.
    expect(posted[2]).toMatchObject({ type: 'error', requestId: 6 });
  });

  test('로드가 실패하면 requestId 없는 error를 보내고, 이후 요청에는 "데이터를 불러오지 못했습니다"로 답한다', async () => {
    const posted: WorkerResponse[] = [];
    const load = deferred();
    const onPlan = createHandler((m) => posted.push(m), load.promise);
    onPlan(req(1));
    load.reject(new Error('cost-grid.bin 불러오기 실패: HTTP 404'));
    await flush();
    onPlan(req(2));
    await flush();
    expect(posted).toEqual([
      { type: 'error', message: 'cost-grid.bin 불러오기 실패: HTTP 404' },
      { type: 'error', requestId: 1, message: '데이터를 불러오지 못했습니다' },
      { type: 'error', requestId: 2, message: '데이터를 불러오지 못했습니다' },
    ]);
  });
});
