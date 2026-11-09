import type { MapData } from '../data/types.ts';
import { RouteList } from './RouteList.tsx';
import type { AppState } from './state.ts';
import { objectiveGroups, questList, type DataIndex } from './view.ts';

export type Tab = 'quests' | 'route';

type Props = {
  data: MapData;
  index: DataIndex;
  state: AppState;
  tab: Tab;
  nextIdx: number | null;
  error: string | null;
  onTab: (tab: Tab) => void;
  onSearch: (text: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleDone: (objectiveId: string) => void;
};

// 왼쪽 패널: 퀘스트 고르기 | 루트 정류장 목록.
export function QuestPanel({ data, index, state, tab, nextIdx, error, onTab, onSearch, onToggleTask, onToggleDone }: Props) {
  return (
    <aside className="panel panel-left">
      <div className="panel-top">
        <div className="panel-head">
          <span>SHORELINE · PMC</span>
          <span className="panel-head-count">선택 {state.selectedTaskIds.length}</span>
        </div>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'quests'} onClick={() => onTab('quests')}>
            퀘스트
          </button>
          <button type="button" role="tab" aria-selected={tab === 'route'} onClick={() => onTab('route')}>
            루트
          </button>
        </div>
      </div>
      {tab === 'quests' ? (
        <QuestList data={data} state={state} onSearch={onSearch} onToggleTask={onToggleTask} />
      ) : (
        <RouteList index={index} state={state} nextIdx={nextIdx} error={error} onToggleDone={onToggleDone} />
      )}
    </aside>
  );
}

type ListProps = Pick<Props, 'data' | 'state' | 'onSearch' | 'onToggleTask'>;

function QuestList({ data, state, onSearch, onToggleTask }: ListProps) {
  const selected = new Set(state.selectedTaskIds);
  const completed = new Set(state.completedTaskIds);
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
                  {q.trader} · Lv{q.minPlayerLevel}
                  {q.kappa && <span className="quest-kappa"> · K</span>} · 목표 {q.objectives.length}
                  {completed.has(q.id) && ' · 완료'}
                </span>
              </span>
            </label>
            {/* 고른 퀘스트는 무엇을 해야 하는지 스폰 전에 펼쳐 보인다. */}
            {selected.has(q.id) && (
              <div className="quest-objs">
                {objectiveGroups(q).map((g) => (
                  <div key={g.kind}>
                    <div className="quest-objs-title">{g.title}</div>
                    <ul>
                      {g.objectives.map((o) => (
                        <li key={o.id}>
                          {o.description}
                          {o.optional && <span className="tag"> 선택</span>}
                        </li>
                      ))}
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
