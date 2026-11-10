// tests/app/layout.test.ts
import type { QuestRoute } from '../../src/engine/questRoute';
import type { AppState } from '../../src/app/state';
import { effectiveTab, missionBarView, panelTabs, PORTRAIT_QUERY } from '../../src/app/layout';

function state(over: Partial<AppState> = {}): AppState {
  return {
    selectedTaskIds: [],
    spawnPoiId: null,
    doneObjectiveIds: [],
    completedTaskIds: [],
    route: null,
    pendingRequestId: null,
    search: '',
    plannedTaskIds: null,
    plannedDoneIds: null,
    ...over,
  };
}

const ROUTE = { stops: [], legs: [], totalMeters: 0 } as unknown as QuestRoute;

describe('PORTRAIT_QUERY', () => {
  it('세로 방향이고 폭 1200px 이하일 때만 세로 배치를 쓴다', () => {
    expect(PORTRAIT_QUERY).toBe('(orientation: portrait) and (max-width: 1200px)');
  });
});

describe('panelTabs', () => {
  it('가로 배치는 퀘스트 | 루트, 세로 배치는 준비물 탭을 더한다', () => {
    expect(panelTabs(false)).toEqual(['quests', 'route']);
    expect(panelTabs(true)).toEqual(['quests', 'route', 'kit']);
  });
});

describe('effectiveTab', () => {
  it('고른 탭이 없으면 스폰 전에는 퀘스트, 스폰 뒤에는 루트', () => {
    expect(effectiveTab(null, false, false)).toBe('quests');
    expect(effectiveTab(null, true, true)).toBe('route');
  });

  it('고른 탭은 그대로 쓴다', () => {
    expect(effectiveTab('route', false, false)).toBe('route');
    expect(effectiveTab('quests', true, true)).toBe('quests');
    expect(effectiveTab('kit', true, true)).toBe('kit');
  });

  it('가로 배치에는 준비물 탭이 없으므로 기본 탭으로 돌아간다(준비물은 오른쪽 패널에 있다)', () => {
    expect(effectiveTab('kit', false, false)).toBe('quests');
    expect(effectiveTab('kit', true, false)).toBe('route');
  });
});

describe('missionBarView', () => {
  it('스폰 전에는 스폰 안내와 선택한 퀘스트 수', () => {
    expect(missionBarView(state({ selectedTaskIds: ['a', 'b'] }), null)).toEqual({ kind: 'pickSpawn', selected: 2 });
  });

  it('스폰을 골랐고 루트가 아직 없으면 계산 중', () => {
    expect(missionBarView(state({ spawnPoiId: 1, pendingRequestId: 3 }), null)).toEqual({ kind: 'planning' });
  });

  it('루트가 있으면 다음 미션', () => {
    expect(missionBarView(state({ spawnPoiId: 1, route: ROUTE }), null)).toEqual({ kind: 'route' });
  });

  it('계산이 실패하면 다른 상태보다 오류를 먼저 보인다', () => {
    expect(missionBarView(state({ spawnPoiId: 1, route: ROUTE }), '시간 초과')).toEqual({ kind: 'error', message: '시간 초과' });
  });
});
