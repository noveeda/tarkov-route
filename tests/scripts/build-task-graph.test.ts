// tests/scripts/build-task-graph.test.ts
import type { RawBundle } from '../../scripts/build-quest-data';
import { buildTaskGraph } from '../../scripts/build-task-graph';

const dict = (data: Record<string, string>) => ({ data });
const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `${id} name`,
  normalizedName: id.toLowerCase(),
  trader: 'T1',
  map: null,
  minPlayerLevel: 1,
  kappaRequired: false,
  wikiLink: '',
  factionName: 'Any',
  taskRequirements: [],
  traderRequirements: [],
  objectives: [],
  ...extra,
});

// 작은 고정 데이터: A → B(complete), B → C(active|complete), C·Z(없는 id) → D, E는 BEAR 전용
const raw = {
  tasks: {
    data: {
      tasks: {
        A: task('A', { map: 'M1', kappaRequired: true, objectives: [{ id: 'o', maps: ['M2', 'M1'] }] }),
        B: task('B', { minPlayerLevel: 5, taskRequirements: [{ task: 'A', status: ['complete'] }] }),
        C: task('C', {
          trader: 'T2',
          taskRequirements: [{ task: 'B', status: ['active', 'complete'] }],
          traderRequirements: [
            { requirementType: 'level', compareMethod: '>=', value: 2, trader: 'T2' },
            { requirementType: 'reputation', compareMethod: '>=', value: 0.2, trader: 'T2' },
            { requirementType: 'level', compareMethod: '>=', value: 3, trader: 'T1' },
          ],
        }),
        D: task('D', {
          taskRequirements: [
            { task: 'C', status: ['complete', 'failed'] },
            { task: 'Z', status: ['complete'] },
          ],
        }),
        E: task('E', {
          factionName: 'BEAR',
          failConditions: [
            { type: 'taskStatus', task: 'A', status: ['complete'] },
            { type: 'taskStatus', task: 'Z', status: ['complete'] },
            { type: 'taskStatus', task: 'B', status: ['failed'] },
            { type: 'plantItem' },
          ],
        }),
      },
    },
  },
  tasks_ko: dict({ 'A name': '퀘스트 A' }),
  tasks_en: dict({ 'B name': 'Quest B' }),
  maps: { data: { maps: { M1: { id: 'M1', normalizedName: 'shoreline' }, M2: { id: 'M2', normalizedName: 'customs' } } } },
  traders: { data: { T1: { name: 'T1 Nickname' }, T2: { name: 'T2 Nickname' } } },
  traders_ko: dict({ 'T1 Nickname': '프라퍼', 'T2 Nickname': '테라피스트' }),
  traders_en: dict({}),
} as unknown as RawBundle;

const { graph, warnings } = buildTaskGraph(raw);
const t = graph.tasks;

test('모든 퀘스트를 id로 담는다', () => {
  expect(Object.keys(t).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
  expect(typeof graph.builtAt).toBe('string');
});

test('선행 조건과 필요한 상태를 그대로 옮긴다', () => {
  expect(t.B.requires).toEqual([{ taskId: 'A', status: ['complete'] }]);
  expect(t.C.requires).toEqual([{ taskId: 'B', status: ['active', 'complete'] }]);
  expect(t.A.requires).toEqual([]);
});

test('없는 선행 id는 빼고 경고 수를 센다', () => {
  expect(t.D.requires).toEqual([{ taskId: 'C', status: ['complete', 'failed'] }]);
  expect(warnings).toBe(1);
});

test('진영, 레벨, 카파를 옮긴다', () => {
  expect(t.E.faction).toBe('BEAR');
  expect(t.A.faction).toBe('Any');
  expect(t.B.minPlayerLevel).toBe(5);
  expect(t.A.kappa).toBe(true);
});

test('상인 조건은 우호도 레벨만 골라낸다(다른 상인 조건도 담는다)', () => {
  expect(t.C.loyalty).toEqual([
    { traderId: 'T2', trader: '테라피스트', level: 2 },
    { traderId: 'T1', trader: '프라퍼', level: 3 },
  ]);
  expect(t.A.loyalty).toEqual([]);
});

test('이름은 한국어 → 영어 → 키, 상인은 한국어 이름', () => {
  expect(t.A.name).toBe('퀘스트 A');
  expect(t.B.name).toBe('Quest B');
  expect(t.D.name).toBe('D name');
  expect(t.C.trader).toBe('테라피스트');
  expect(t.C.traderId).toBe('T2');
});

test('맵은 task.map과 목표 맵의 normalizedName(중복 없이), 없으면 빈 배열', () => {
  expect(t.A.maps).toEqual(['shoreline', 'customs']);
  expect(t.B.maps).toEqual([]);
});

test('failedBy: 실패 조건 중 다른 퀘스트 complete만(없는 id·다른 종류는 뺀다)', () => {
  expect(t.E.failedBy).toEqual(['A']);
  expect(t.A.failedBy).toEqual([]);
});
