import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { GuideData, MapData, TaskGraph } from '../data/types.ts';
import type { FloorsMeta } from '../engine/layered.ts';
import { buildKit } from '../engine/questRoute.ts';
import type { WorkerResponse } from '../engine/questWorkerCore.ts';
import type { RouteMap } from '../maps/route-maps.ts';
import { effectiveTab, panelTabs, PORTRAIT_QUERY, toggleInSet, useMediaQuery, type Tab } from './layout.ts';
import { MapView } from './MapView.tsx';
import { MissionBar } from './MissionBar.tsx';
import { ProgressSettings } from './ProgressSettings.tsx';
import { QuestPanel } from './QuestPanel.tsx';
import { LogPreview, LogSection } from './LogSync.tsx';
import { loadFilter, saveFilter } from './questFilter.ts';
import { Completion, KitInfo, RaidPanel } from './RaidPanel.tsx';
import { loadState, loadTracker, nextStopIndex, reducer, saveState, saveTracker, type Progress, type TrackerSettings } from './state.ts';
import { errorText, fetchProgress, type TrackerProgress } from './tarkovTracker.ts';
import { Toast, TrackerPreview, TrackerSection } from './TrackerSync.tsx';
import { useGameLog } from './useGameLog.ts';
import { applyFollow, applyMerge, diffProgress, hasChanges, type SyncDiff } from './trackerSync.ts';
import { buildIndex, needsReplan, planRequest } from './view.ts';

// 저장소 속성을 읽기만 해도 예외가 날 수 있다(차단된 쿠키 등). 못 쓰면 null.
function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// 모든 맵의 퀘스트 연결 정보(task-graph.json). 맵을 바꿔도 다시 받지 않는다.
// 없거나 깨졌으면 null이고, 그때는 선행 조건 없이 판정한다(모두 수락 가능, 받은·끝낸 표시는 그대로).
let taskGraphP: Promise<TaskGraph | null> | null = null;
function loadTaskGraph(): Promise<TaskGraph | null> {
  taskGraphP ??= fetch(`${import.meta.env.BASE_URL}data/task-graph.json`)
    .then((res) => (res.ok ? (res.json() as Promise<TaskGraph>) : null))
    .catch(() => null);
  return taskGraphP;
}
const EMPTY_GRAPH: TaskGraph = { builtAt: '', tasks: {} };

// 자동 가져오기는 사이트를 열 때 한 번뿐이다(맵을 바꿔 Planner가 다시 만들어져도 다시 부르지 않는다).
let autoImportTried = false;

type Props = { routeMap: RouteMap; data: MapData; guides: GuideData | null; floors: FloorsMeta | null; worker: Worker; mapSelect: ReactNode };

export function Planner({ routeMap, data, guides, floors, worker, mapSelect }: Props) {
  const index = useMemo(() => buildIndex(data, floors, !routeMap.hasFloors), [data, floors, routeMap.hasFloors]);
  const storage = useMemo(() => getStorage(), []);
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    loadState(
      storage,
      routeMap.id,
      new Set(index.quests.keys()),
      new Set(index.objectives.keys()),
      new Set(data.pois.filter((p) => p.kind === 'spawn').map((p) => p.id)),
    ),
  );
  // 스폰을 고르면 루트 화면으로, 스폰이 풀리면 퀘스트 화면으로 간다. 사용자가 고른 탭은 스폰 상태가 바뀔 때까지 유지한다.
  const hasSpawn = state.spawnPoiId !== null;
  const [tabChoice, setTabChoice] = useState<Tab | null>(null);
  const [tabFor, setTabFor] = useState(hasSpawn);
  if (tabFor !== hasSpawn) {
    setTabFor(hasSpawn);
    setTabChoice(null);
  }
  // 세로 모니터에서는 다음 미션 띠, 지도, 탭 패널(퀘스트 | 루트 | 준비물)을 위아래로 쌓는다.
  const portrait = useMediaQuery(PORTRAIT_QUERY);
  const tab = effectiveTab(tabChoice, hasSpawn, portrait);
  const [kitChecked, setKitChecked] = useState<Set<string>>(() => new Set());
  const toggleKit = (rowId: string) => setKitChecked((prev) => toggleInSet(prev, rowId));
  const [stats, setStats] = useState<{ ms: number } | null>(null);
  const [planError, setPlanError] = useState<{ requestId: number; message: string } | null>(null);
  const lastRequestId = useRef(0);
  const [graph, setGraph] = useState<TaskGraph | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void loadTaskGraph().then((g) => live && setGraph(g));
    return () => {
      live = false;
    };
  }, []);
  const [filter, setFilterState] = useState(() => loadFilter(storage));
  const setFilter = (next: typeof filter) => {
    setFilterState(next);
    saveFilter(storage, next);
  };
  const [progressOpen, setProgressOpen] = useState(false);
  const closeProgress = useCallback(() => setProgressOpen(false), []);

  // TarkovTracker 연동. 토큰은 이 브라우저의 로컬 저장소에만 둔다.
  const [tracker, setTrackerState] = useState(() => loadTracker(storage));
  const setTracker = useCallback(
    (next: TrackerSettings) => {
      setTrackerState(next);
      saveTracker(storage, next);
    },
    [storage],
  );
  const [ttBusy, setTtBusy] = useState(false);
  const [ttMessage, setTtMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ diff: SyncDiff; theirs: TrackerProgress; etag?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const closePreview = useCallback(() => setPreview(null), []);
  // 비동기 결과가 도착했을 때의 최신 상태(차이는 그때의 진행 기록과 비교한다).
  const latest = useRef({ state, tracker, graph });
  useEffect(() => {
    latest.current = { state, tracker, graph };
  }, [state, tracker, graph]);

  // 게임 로그 연결(로그 폴더를 이 브라우저 안에서만 읽음). 결과는 진행 기록에 합치고 자동 읽기 결과는 작은 알림으로.
  const getProgress = useCallback((): Progress => latest.current.state, []);
  const applyProgress = useCallback((progress: Progress) => dispatch({ type: 'applyProgress', progress }), []);
  const gameLog = useGameLog({ storage, graph, getProgress, onApply: applyProgress, onToast: setToast });

  // auto: 자동 가져오기(ETag로 바뀐 것이 없으면 건너뜀, 바뀐 점이 없으면 미리보기를 띄우지 않음, 결과는 알림으로).
  // 수동 가져오기는 ETag 없이 부르고 미리보기를 늘 보인다(취소한 뒤 다시 눌러도 같은 미리보기가 나와야 한다).
  const runImport = useCallback(async (auto: boolean) => {
    const { tracker: t } = latest.current;
    if (t.token === '') return;
    setTtBusy(true);
    setTtMessage(null);
    const r = await fetchProgress(t.token, auto ? t.etag : undefined);
    setTtBusy(false);
    // 기다리는 사이 토큰을 바꾸거나 지웠으면 이전 토큰의 결과는 버린다.
    if (latest.current.tracker.token !== t.token) return;
    const say = (text: string) => (auto ? setToast(`TarkovTracker: ${text}`) : setTtMessage(text));
    if (!r.ok) return say(errorText(r.error));
    if ('notModified' in r) return say('바뀐 것이 없습니다');
    const { state: s, graph: g } = latest.current;
    const diff = diffProgress(
      { completed: new Set(s.completedTaskIds), failed: new Set(s.failedTaskIds), profile: s.profile },
      r.progress,
      g ?? EMPTY_GRAPH,
    );
    if (auto && !hasChanges(diff)) return say('바뀐 것이 없습니다');
    setPreview({ diff, theirs: r.progress, etag: r.etag });
  }, []);

  useEffect(() => {
    // 그래프를 못 읽었으면(null) 가져오지 않는다(따르기가 우리 기록을 모두 풀게 된다).
    if (autoImportTried || !graph || !tracker.autoImport || tracker.token === '') return;
    autoImportTried = true;
    void runImport(true);
  }, [graph, tracker.autoImport, tracker.token, runImport]);

  const applyImport = (mode: 'merge' | 'follow') => {
    if (!preview) return;
    const progress = mode === 'merge' ? applyMerge(state, preview.diff) : applyFollow(state, preview.theirs, graph ?? EMPTY_GRAPH);
    dispatch({ type: 'applyProgress', progress });
    setTracker({ ...tracker, etag: preview.etag, lastImportedAt: new Date().toISOString() });
    setTtMessage(mode === 'merge' ? '합쳤습니다' : 'TarkovTracker 기록을 따랐습니다');
    setPreview(null);
  };

  const setCompleted = (taskIds: string[], completed: boolean) => dispatch({ type: 'setCompleted', taskIds, completed });

  useEffect(() => {
    const onMessage = (e: MessageEvent<WorkerResponse>) => {
      const m = e.data;
      if (m.type === 'result') {
        // 리듀서가 대기 중인 요청과 다른 결과는 버린다(Review Focus 1).
        dispatch({ type: 'routeResult', requestId: m.requestId, route: m.route });
        setStats({ ms: m.ms });
      } else if (m.type === 'error' && m.requestId !== undefined) {
        setPlanError({ requestId: m.requestId, message: m.message });
      }
    };
    worker.addEventListener('message', onMessage);
    return () => worker.removeEventListener('message', onMessage);
  }, [worker]);

  // 루트 계산 기준(퀘스트, 이미 끝낸 목표)을 상태에 담고 같은 기준으로 Worker에 요청한다.
  const plan = useCallback(
    (poiId: number, plannedTaskIds: string[], plannedDoneIds: string[], restore = false) => {
      const requestId = ++lastRequestId.current;
      dispatch({ type: 'pickSpawn', poiId, requestId, plannedTaskIds, plannedDoneIds, restore });
      worker.postMessage(planRequest(requestId, poiId, plannedTaskIds, plannedDoneIds));
    },
    [worker],
  );
  // 스폰을 누르면 그 순간의 선택과 완료 목표가 기준이 된다.
  const pickSpawn = (poiId: number) => plan(poiId, state.selectedTaskIds, state.doneObjectiveIds);

  // 루트는 저장하지 않으므로, 새로고침으로 스폰만 복원된 상태면 저장해 둔 기준으로 바로 다시 계산한다(Review Focus 4).
  // 퀘스트 완료 기록과 레이드 중 목표 완료는 루트를 그대로 두므로 여기서 다시 계산하지 않는다.
  useEffect(() => {
    if (needsReplan(state) && state.spawnPoiId !== null && state.plannedTaskIds && state.plannedDoneIds) {
      plan(state.spawnPoiId, state.plannedTaskIds, state.plannedDoneIds, true);
    }
  }, [state, plan]);

  useEffect(() => {
    saveState(storage, routeMap.id, state);
  }, [storage, routeMap.id, state]);

  // 레이드 중에는 루트를 계산한 기준의 완료 목표로 세어, 정류장을 체크해도 준비물이 바뀌지 않게 한다.
  const kitDoneIds = state.spawnPoiId !== null && state.plannedDoneIds ? state.plannedDoneIds : state.doneObjectiveIds;
  const kit = useMemo(
    () => buildKit(data, state.selectedTaskIds, kitDoneIds),
    [data, state.selectedTaskIds, kitDoneIds],
  );
  const nextIdx = nextStopIndex(state);
  // 지금 기다리는 요청이 실패했으면 그 메시지를 보여 준다. 이전 요청의 오류는 이미 의미가 없다.
  const currentError =
    planError && planError.requestId === state.pendingRequestId ? planError.message : null;
  // Worker는 요청 순서대로 답하므로, 루트가 있을 때 마지막에 온 결과가 그 루트의 결과다.
  const ms = state.route ? (stats?.ms ?? null) : null;
  const toggleDone = (objectiveId: string) => dispatch({ type: 'toggleObjectiveDone', objectiveId });
  const completeMany = (objectiveIds: string[]) => dispatch({ type: 'completeObjectives', objectiveIds });
  const skipMany = (objectiveIds: string[]) => dispatch({ type: 'skipObjectives', objectiveIds });
  const unskip = (objectiveId: string) => dispatch({ type: 'unskipObjective', objectiveId });
  const markCompleted = (taskId: string) => {
    dispatch({
      type: 'markTaskCompleted',
      taskId,
      objectiveIds: index.quests.get(taskId)?.objectives.map((o) => o.id) ?? [],
    });
  };

  // 배치가 바뀌어도 자식 자리는 그대로 두어 지도(Leaflet)를 다시 만들지 않는다. 자리 배치는 CSS(.is-portrait)가 한다.
  return (
    <div className={portrait ? 'app is-portrait' : 'app'}>
      {portrait && (
        <MissionBar index={index} state={state} nextIdx={nextIdx} error={currentError} onComplete={completeMany} onSkip={skipMany} />
      )}
      <QuestPanel
        data={data}
        index={index}
        state={state}
        tabs={panelTabs(portrait)}
        tab={tab}
        // 세로 배치에는 오른쪽 패널이 없으므로 완료 기록은 탭과 상관없이 탭 바로 아래에 둔다.
        completion={portrait && <Completion index={index} state={state} onMarkCompleted={markCompleted} />}
        kit={
          portrait ? (
            <KitInfo index={index} state={state} kit={kit} ms={ms} kitChecked={kitChecked} onToggleKit={toggleKit} />
          ) : undefined
        }
        nextIdx={nextIdx}
        error={currentError}
        mapSelect={mapSelect}
        onTab={setTabChoice}
        onSearch={(text) => dispatch({ type: 'setSearch', text })}
        onToggleTask={(taskId) => dispatch({ type: 'toggleTask', taskId })}
        onToggleDone={toggleDone}
        onUnskip={unskip}
        graph={graph ?? EMPTY_GRAPH}
        filter={filter}
        onFilter={setFilter}
        onOpenProgress={() => setProgressOpen(true)}
        onAccept={(taskId) => dispatch({ type: 'acceptTask', taskId })}
        onUnaccept={(taskId) => dispatch({ type: 'unacceptTask', taskId })}
        onComplete={markCompleted}
        onUncomplete={(taskId) => setCompleted([taskId], false)}
        onSelectTasks={(taskIds) => dispatch({ type: 'selectTasks', taskIds })}
      />
      <MapView
        routeMap={routeMap}
        data={data}
        guides={guides}
        index={index}
        state={state}
        nextIdx={nextIdx}
        error={currentError}
        onPickSpawn={pickSpawn}
        onResetSpawn={() => dispatch({ type: 'resetSpawn' })}
        onEndRaid={() => dispatch({ type: 'endRaid' })}
      />
      {!portrait && (
        <RaidPanel
          index={index}
          state={state}
          kit={kit}
          nextIdx={nextIdx}
          ms={ms}
          error={currentError}
          onComplete={completeMany}
          onSkip={skipMany}
          onMarkCompleted={markCompleted}
          kitChecked={kitChecked}
          onToggleKit={toggleKit}
        />
      )}
      {progressOpen && (
        <ProgressSettings
          graph={graph ?? EMPTY_GRAPH}
          graphMissing={graph === null}
          progress={state}
          onProfile={(profile) => dispatch({ type: 'setProfile', profile })}
          onSetCompleted={setCompleted}
          onAccept={(taskId) => dispatch({ type: 'acceptTask', taskId })}
          onUnaccept={(taskId) => dispatch({ type: 'unacceptTask', taskId })}
          onClose={closeProgress}
          tracker={
            <TrackerSection
              settings={tracker}
              busy={ttBusy}
              message={ttMessage}
              canImport={!!graph}
              onChange={setTracker}
              onImport={() => void runImport(false)}
            />
          }
          gameLog={<LogSection {...gameLog.section} />}
        />
      )}
      {preview && (
        <TrackerPreview diff={preview.diff} onMerge={() => applyImport('merge')} onFollow={() => applyImport('follow')} onCancel={closePreview} />
      )}
      {gameLog.preview && (
        <LogPreview diff={gameLog.preview.diff} title={gameLog.preview.title} onMerge={gameLog.preview.onMerge} onCancel={gameLog.preview.onCancel} />
      )}
      {toast && <Toast text={toast} onDone={clearToast} />}
    </div>
  );
}
