import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { TaskGraph, TaskNode } from '../data/types.ts';
import { prerequisitesToComplete, questState, type Faction, type Profile } from './availability.ts';
import { STATE_LABEL, STATE_ORDER, stateCounts, type ProgressInput } from './questFilter.ts';

type Props = {
  graph: TaskGraph;
  graphMissing: boolean;
  progress: ProgressInput;
  onProfile: (profile: Profile) => void;
  onSetCompleted: (taskIds: string[], completed: boolean) => void;
  onAccept: (taskId: string) => void;
  onUnaccept: (taskId: string) => void;
  onClose: () => void;
  // TarkovTracker 연동 칸(TrackerSection)
  tracker?: ReactNode;
  // 게임 로그 연결 칸(LogSection)
  gameLog?: ReactNode;
};

type TraderGroup = { traderId: string; trader: string; tasks: TaskNode[] };

// 게임 속 상인 순서(프라퍼, 테라피스트, 펜스, 스키어, 피스키퍼, 메카닉, 래그맨, 예거, 레프). 목록에 없는 상인은 뒤에 둔다.
// 상인별 묶음(끝낸 퀘스트)과 우호도 입력 칸이 같이 쓴다.
const TRADER_ORDER = ['프라퍼', '테라피스트', '펜스', '스키어', '피스키퍼', '메카닉', '래그맨', '예거', '레프'];

const traderRank = (name: string) => {
  const i = TRADER_ORDER.indexOf(name);
  return i < 0 ? TRADER_ORDER.length : i;
};
const byTrader = (a: { trader: string }, b: { trader: string }) => traderRank(a.trader) - traderRank(b.trader) || a.trader.localeCompare(b.trader, 'ko');

// 상인별 묶음. 게임 속 상인 순서, 상인 안에서는 최소 레벨, 다음 이름 순서.
function traderGroups(g: TaskGraph): TraderGroup[] {
  const groups = new Map<string, TraderGroup>();
  for (const t of Object.values(g.tasks)) {
    const group = groups.get(t.traderId) ?? { traderId: t.traderId, trader: t.trader, tasks: [] };
    group.tasks.push(t);
    groups.set(t.traderId, group);
  }
  for (const group of groups.values()) {
    group.tasks.sort((a, b) => a.minPlayerLevel - b.minPlayerLevel || a.name.localeCompare(b.name, 'ko'));
  }
  return [...groups.values()].sort(byTrader);
}

// 우호도를 입력할 상인: 우호도 조건에 나오는 상인 전부, 게임 속 순서.
function loyaltyTraders(g: TaskGraph): Array<{ traderId: string; trader: string }> {
  const used = new Map<string, string>();
  for (const t of Object.values(g.tasks)) for (const l of t.loyalty) used.set(l.traderId, l.trader);
  return [...used].map(([traderId, trader]) => ({ traderId, trader })).sort(byTrader);
}

const LEVELS = [1, 2, 3, 4];

// 진행 상황 설정 창: 레벨, 진영, 상인 우호도, 받은(진행 중)·끝낸 퀘스트를 모든 맵 기준으로 입력한다.
export function ProgressSettings({ graph, graphMissing, progress, onProfile, onSetCompleted, onAccept, onUnaccept, onClose, tracker, gameLog }: Props) {
  const [search, setSearch] = useState('');
  const [cascade, setCascade] = useState(true);
  const groups = useMemo(() => traderGroups(graph), [graph]);
  const traders = useMemo(() => loyaltyTraders(graph), [graph]);
  const { profile } = progress;
  const counts = stateCounts(Object.keys(graph.tasks), graph, progress);
  const completed = new Set(progress.completedTaskIds);
  const accepted = new Set(progress.acceptedTaskIds);
  const failed = new Set(progress.failedTaskIds);
  const q = search.trim().toLowerCase();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setLevel = (text: string) => {
    const n = Number(text);
    const { level: _drop, ...rest } = profile;
    onProfile(text.trim() !== '' && Number.isInteger(n) && n >= 1 ? { ...rest, level: n } : rest);
  };
  const setFaction = (value: string) => {
    const { faction: _drop, ...rest } = profile;
    onProfile(value === 'USEC' || value === 'BEAR' ? { ...rest, faction: value as Faction } : rest);
  };
  const setLoyalty = (traderId: string, value: string) => {
    const loyalty = { ...profile.loyalty };
    if (value === '') delete loyalty[traderId];
    else loyalty[traderId] = Number(value);
    const { loyalty: _drop, ...rest } = profile;
    onProfile(Object.keys(loyalty).length > 0 ? { ...rest, loyalty } : rest);
  };
  // 끝낸 퀘스트 체크: 켜면 complete 조건으로 이어진 선행 퀘스트도 함께(옵션), 끄면 그 퀘스트만 푼다.
  const toggleCompleted = (taskId: string) => {
    if (completed.has(taskId)) onSetCompleted([taskId], false);
    else onSetCompleted(cascade ? [taskId, ...prerequisitesToComplete(taskId, graph)] : [taskId], true);
  };

  return (
    <div className="lightbox ps" role="dialog" aria-modal="true" aria-label="진행 상황" onClick={onClose}>
      <div className="lb-panel ps-panel" onClick={(e) => e.stopPropagation()}>
        <div className="lb-bar">
          <span className="ps-title">진행 상황</span>
          <button type="button" className="lb-btn" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className="ps-counts">
          {STATE_ORDER.map((k) => `${STATE_LABEL[k]} ${counts[k]}`).join(' · ')}
          <span className="muted"> (전체 맵)</span>
        </div>
        {graphMissing && <div className="note warn">퀘스트 연결 데이터(task-graph.json)가 없습니다. npm run build:data로 만드세요.</div>}

        <div className="ps-profile">
          <label>
            레벨
            <input
              type="number"
              min={1}
              max={79}
              placeholder="미입력"
              value={profile.level ?? ''}
              onChange={(e) => setLevel(e.target.value)}
            />
          </label>
          <label>
            진영
            <select value={profile.faction ?? ''} onChange={(e) => setFaction(e.target.value)}>
              <option value="">미입력</option>
              <option value="USEC">USEC</option>
              <option value="BEAR">BEAR</option>
            </select>
          </label>
        </div>
        <div className="ps-loyalty">
          {traders.map((t) => (
            <label key={t.traderId}>
              {t.trader}
              <select value={profile.loyalty?.[t.traderId] ?? ''} onChange={(e) => setLoyalty(t.traderId, e.target.value)}>
                <option value="">-</option>
                {LEVELS.map((n) => (
                  <option key={n} value={n}>
                    LL{n}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        {gameLog}
        {tracker}

        <h4>받은 퀘스트 · 끝낸 퀘스트</h4>
        <input className="search" type="search" placeholder="퀘스트 검색" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="ps-cascade">
          <input type="checkbox" checked={cascade} onChange={(e) => setCascade(e.target.checked)} />
          완료로 체크하면 이전 퀘스트도 모두 완료로 표시
        </label>
        <div className="ps-list">
          {groups.map((group) => {
            const tasks = group.tasks.filter((t) => {
              if (q && !t.name.toLowerCase().includes(q)) return false;
              // 진영을 입력했으면 반대 진영 퀘스트는 숨긴다(퀘스트 목록과 같다).
              return !questState(t.id, graph, completed, accepted, profile, failed).reasons.some((r) => r.kind === 'faction');
            });
            if (tasks.length === 0) return null;
            const done = tasks.filter((t) => completed.has(t.id)).length;
            return (
              <details key={group.traderId} open={q !== ''}>
                <summary>
                  {group.trader} <span className="muted">완료 {done}/{tasks.length}</span>
                </summary>
                <ul className="ps-tasks">
                  {tasks.map((t) => {
                    const st = questState(t.id, graph, completed, accepted, profile, failed).state;
                    return (
                      <li key={t.id} className={`ps-task is-${st}`}>
                        <span className="ps-task-name">
                          {t.name}
                          <span className="muted"> · Lv{t.minPlayerLevel}</span>
                          <span className={`qs-state qs-${st}`}> · {STATE_LABEL[st]}</span>
                        </span>
                        <button
                          type="button"
                          aria-pressed={accepted.has(t.id)}
                          disabled={completed.has(t.id)}
                          onClick={() => (accepted.has(t.id) ? onUnaccept(t.id) : onAccept(t.id))}
                        >
                          진행 중
                        </button>
                        <button type="button" aria-pressed={completed.has(t.id)} onClick={() => toggleCompleted(t.id)}>
                          완료
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </div>
      </div>
    </div>
  );
}
