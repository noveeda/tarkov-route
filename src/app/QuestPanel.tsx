import type { ReactNode } from 'react';
import type { MapData, Quest, TaskGraph } from '../data/types.ts';
import type { QuestStateKind } from './availability.ts';
import { TAB_LABEL, type Tab } from './layout.ts';
import { activeTaskIds, profileHints, questRows, reasonChips, selectActive, STATE_LABEL, STATE_ORDER, type Row } from './questFilter.ts';
import { RouteList } from './RouteList.tsx';
import type { AppState } from './state.ts';
import { objectiveGroups, objectiveProgress, questMetaText, type DataIndex } from './view.ts';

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
  onUnskip: (objectiveId: string) => void;
  graph: TaskGraph;
  filter: QuestStateKind[];
  onFilter: (filter: QuestStateKind[]) => void;
  onOpenProgress: () => void;
  onAccept: (taskId: string) => void;
  onUnaccept: (taskId: string) => void;
  onComplete: (taskId: string) => void;
  onUncomplete: (taskId: string) => void;
  // 이 맵 진행 중 퀘스트를 한 번에 루트에 더한다(이미 고른 것은 그대로).
  onSelectTasks: (taskIds: string[]) => void;
};

// 왼쪽 패널: 퀘스트 고르기 | 루트 정류장 목록. 세로 배치에서는 지도 아래 탭 패널이 되고 준비물 탭이 붙는다.
export function QuestPanel(props: Props) {
  const { index, state, tabs, tab, completion, kit, nextIdx, error, mapSelect, onTab, onToggleDone, onUnskip } = props;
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
      {tab === 'quests' && <QuestList {...props} />}
      {tab === 'route' && (
        <RouteList index={index} state={state} nextIdx={nextIdx} error={error} onToggleDone={onToggleDone} onUnskip={onUnskip} />
      )}
      {tab === 'kit' && kit}
    </aside>
  );
}

// 켜고 끈 뒤에도 필터 순서는 목록 순서(진행 중 → 수락 가능 → 잠김 → 완료)로 둔다.
const toggleKind = (filter: QuestStateKind[], kind: QuestStateKind) =>
  filter.includes(kind) ? filter.filter((k) => k !== kind) : STATE_ORDER.filter((k) => k === kind || filter.includes(k));

function QuestList(props: Props) {
  const { data, state, graph, filter, onFilter, onOpenProgress, onSearch, onToggleTask, onToggleDone, onSelectTasks } = props;
  const selected = new Set(state.selectedTaskIds);
  const done = new Set(state.doneObjectiveIds);
  const { rows, counts } = questRows(data.quests, state.search, filter, graph, state, selected);
  const hints = profileHints(state.profile);
  const active = selectActive(activeTaskIds(data.quests, graph, state), selected);
  return (
    <>
      <div className="qs-bar">
        <button type="button" className="qs-progress" onClick={onOpenProgress}>
          진행 상황
        </button>
        <button type="button" className="qs-progress qs-select-active" disabled={active.toAdd.length === 0} onClick={() => onSelectTasks(active.toAdd)}>
          이 맵 진행 중 {active.count}개 전부 선택
        </button>
        {hints.length > 0 && <span className="qs-hints">{hints.join(' · ')}</span>}
      </div>
      <div className="qs-filter" role="group" aria-label="퀘스트 상태 필터">
        {STATE_ORDER.map((k) => (
          <button key={k} type="button" aria-pressed={filter.includes(k)} onClick={() => onFilter(toggleKind(filter, k))}>
            {STATE_LABEL[k]} <span className="qs-count">{counts[k]}</span>
          </button>
        ))}
      </div>
      <input
        className="search"
        type="search"
        placeholder="퀘스트 검색"
        value={state.search}
        onChange={(e) => onSearch(e.target.value)}
      />
      <ul className="list">
        {rows.map((row) => {
          const q = row.quest;
          return (
          <li key={q.id} className={`quest is-${row.status.state}`}>
            <div className="quest-row">
            <label>
              <input type="checkbox" checked={selected.has(q.id)} onChange={() => onToggleTask(q.id)} />
              <span className="quest-body">
                <span className="quest-name">{q.name}</span>
                <span className="quest-meta">
                  <span className={`qs-state qs-${row.status.state}`}>{STATE_LABEL[row.status.state]}</span>
                  {row.status.state === 'active' && row.lockedReasons.length > 0 && <span className="qs-state qs-locked"> · 잠김</span>}
                  {' · '}
                  {questMetaText(q)}
                  {q.kappa && <span className="quest-kappa"> · K</span>}
                  {[...new Set(q.objectives.flatMap((o) => (o.noWalk ? [o.noWalk] : [])))].map((note) => (
                    <span key={note} className="nowalk">
                      {note}
                    </span>
                  ))}
                </span>
                <ReasonChips row={row} />
              </span>
            </label>
            <RowActions row={row} {...props} />
            </div>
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
                                {o.approximate && <span className="tag"> 근사 위치</span>}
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
          );
        })}
        {rows.length === 0 && <li className="list-empty">{filter.length === 0 ? '상태 필터를 하나 이상 켜세요' : '일치하는 퀘스트 없음'}</li>}
      </ul>
    </>
  );
}

// 잠긴 이유(최대 3개, 나머지는 +n). 받았지만 조건이 안 맞는 진행 중 퀘스트에도 붙인다.
function ReasonChips({ row }: { row: Row<Quest> }) {
  if (row.lockedReasons.length === 0) return null;
  const { chips, more } = reasonChips(row.lockedReasons);
  return (
    <span className="qs-chips">
      {chips.map((c) => (
        <span key={c} className="qs-chip">
          {c}
        </span>
      ))}
      {more > 0 && <span className="qs-chip">+{more}</span>}
    </span>
  );
}

// 상태를 바꾸는 작은 버튼: 수락 가능·잠김 → 받음, 진행 중 → 받음 취소·완료, 완료 → 완료 취소.
function RowActions({ row, onAccept, onUnaccept, onComplete, onUncomplete }: { row: Row<Quest> } & Props) {
  const id = row.quest.id;
  const s = row.status.state;
  return (
    <span className="qs-actions">
      {(s === 'available' || s === 'locked') && (
        <button type="button" onClick={() => onAccept(id)}>
          받음
        </button>
      )}
      {s === 'active' && (
        <>
          <button type="button" onClick={() => onUnaccept(id)}>
            받음 취소
          </button>
          <button type="button" onClick={() => onComplete(id)}>
            완료
          </button>
        </>
      )}
      {s === 'completed' && (
        <button type="button" onClick={() => onUncomplete(id)}>
          완료 취소
        </button>
      )}
    </span>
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
