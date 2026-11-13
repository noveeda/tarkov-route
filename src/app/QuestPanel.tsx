import type { ReactNode } from 'react';
import type { MapData, Quest } from '../data/types.ts';
import { TAB_LABEL, type Tab } from './layout.ts';
import { RouteList } from './RouteList.tsx';
import type { AppState } from './state.ts';
import { objectiveGroups, objectiveProgress, questList, questMetaText, type DataIndex } from './view.ts';

type Props = {
  data: MapData;
  index: DataIndex;
  state: AppState;
  tabs: Tab[];
  tab: Tab;
  // 세로 배치에서만: 어느 탭에서나 탭 바로 아래 보일 퀘스트 완료 기록, 준비물 탭 내용.
  completion?: ReactNode;
  kit?: ReactNode;
  nextIdx: number | null;
  error: string | null;
  mapSelect: ReactNode;
  onTab: (tab: Tab) => void;
  onSearch: (text: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleDone: (objectiveId: string) => void;
};

// 왼쪽 패널: 퀘스트 고르기 | 루트 정류장 목록. 세로 배치에서는 지도 아래 탭 패널이 되고 준비물 탭이 붙는다.
export function QuestPanel(props: Props) {
  const { data, index, state, tabs, tab, completion, kit, nextIdx, error, mapSelect, onTab, onSearch, onToggleTask, onToggleDone } = props;
  return (
    <aside className="panel panel-left">
      <div className="panel-top">
        <div className="panel-head">
          <span className="panel-head-map">
            {mapSelect}
            <span>· PMC</span>
          </span>
          <span className="panel-head-count">선택 {state.selectedTaskIds.length}</span>
        </div>
        <div className="tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => onTab(t)}>
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>
      </div>
      {completion}
      {tab === 'quests' && (
        <QuestList data={data} state={state} onSearch={onSearch} onToggleTask={onToggleTask} onToggleDone={onToggleDone} />
      )}
      {tab === 'route' && (
        <RouteList index={index} state={state} nextIdx={nextIdx} error={error} onToggleDone={onToggleDone} />
      )}
      {tab === 'kit' && kit}
    </aside>
  );
}

type ListProps = Pick<Props, 'data' | 'state' | 'onSearch' | 'onToggleTask' | 'onToggleDone'>;

function QuestList({ data, state, onSearch, onToggleTask, onToggleDone }: ListProps) {
  const selected = new Set(state.selectedTaskIds);
  const completed = new Set(state.completedTaskIds);
  const done = new Set(state.doneObjectiveIds);
  const quests = questList(data.quests, state.search, state.completedTaskIds);
  return (
    <>
      <input
        className="search"
        type="search"
        placeholder="퀘스트 검색"
        value={state.search}
        onChange={(e) => onSearch(e.target.value)}
      />
      <ul className="list">
        {quests.map((q) => (
          <li key={q.id} className={completed.has(q.id) ? 'quest is-completed' : 'quest'}>
            <label>
              <input type="checkbox" checked={selected.has(q.id)} onChange={() => onToggleTask(q.id)} />
              <span className="quest-body">
                <span className="quest-name">{q.name}</span>
                <span className="quest-meta">
                  {questMetaText(q)}
                  {q.kappa && <span className="quest-kappa"> · K</span>}
                  {completed.has(q.id) && ' · 완료'}
                  {[...new Set(q.objectives.flatMap((o) => (o.noWalk ? [o.noWalk] : [])))].map((note) => (
                    <span key={note} className="nowalk">
                      {note}
                    </span>
                  ))}
                </span>
              </span>
            </label>
            {/* 고른 퀘스트는 무엇을 해야 하는지 스폰 전에 펼쳐 보인다. */}
            {/* 지난 레이드에서 이미 한 목표는 여기서 완료로 표시해 두면 다음 루트에서 빠진다. */}
            {selected.has(q.id) && (
              <div className="quest-objs">
                <QuestProgress quest={q} doneObjectiveIds={state.doneObjectiveIds} />
                {objectiveGroups(q).map((g) => (
                  <div key={g.kind}>
                    <div className="quest-objs-title">{g.title}</div>
                    <ul>
                      {g.objectives.map((o) =>
                        g.kind === 'offRaid' ? (
                          <li key={o.id}>
                            {o.description}
                            {o.optional && <span className="tag"> 선택</span>}
                          </li>
                        ) : (
                          <li key={o.id} className={done.has(o.id) ? 'quest-obj-toggle is-done' : 'quest-obj-toggle'}>
                            <button type="button" aria-pressed={done.has(o.id)} onClick={() => onToggleDone(o.id)}>
                              <span className="quest-obj-box">{done.has(o.id) ? '[x]' : '[ ]'}</span>
                              <span className="quest-obj-text">
                                {o.description}
                                {o.optional && <span className="tag"> 선택</span>}
                                {o.noWalk && <span className="nowalk">{o.noWalk}</span>}
                              </span>
                            </button>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </li>
        ))}
        {quests.length === 0 && <li className="list-empty">일치하는 퀘스트 없음</li>}
      </ul>
    </>
  );
}

function QuestProgress({ quest, doneObjectiveIds }: { quest: Quest; doneObjectiveIds: string[] }) {
  const { done, total } = objectiveProgress(quest, doneObjectiveIds);
  if (total === 0) return null;
  return (
    <div className="quest-objs-progress">
      레이드 안 완료 {done}/{total}
    </div>
  );
}
