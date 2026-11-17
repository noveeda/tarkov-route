import type { Kit } from '../engine/questRoute.ts';
import { doneInRaid, type AppState } from './state.ts';
import { checkpointIndexOf, checkpointObjectivesToComplete, checkpointObjectivesToSkip, groupCheckpoints } from './checkpoints.ts';
import { roughLegText, stopStairText } from './floorView.ts';
import { ConditionalExitList } from './RouteList.tsx';
import { carryText, conditionalOnlyExits, exitNoteText, kitSections, nextLegMeters, questCompletion, stopNumber, stopPlaceText, type DataIndex } from './view.ts';

type Props = {
  index: DataIndex;
  state: AppState;
  kit: Kit;
  nextIdx: number | null;
  ms: number | null;
  error: string | null;
  // 준비물 체크 표시. 저장하지 않지만 세로 ↔ 가로 배치가 바뀌어도 남도록 Planner가 들고 있다.
  kitChecked: Set<string>;
  onToggleKit: (rowId: string) => void;
  // 체크포인트의 미션 전부를 완료·패스한다.
  onComplete: (objectiveIds: string[]) => void;
  onSkip: (objectiveIds: string[]) => void;
  onMarkCompleted: (taskId: string) => void;
};

// 오른쪽 패널: 다음 목표와 [ 완료 ], 퀘스트 완료 기록, 준비물, 계산 정보.
export function RaidPanel(props: Props) {
  const { index, state, nextIdx, error, onComplete, onSkip, onMarkCompleted } = props;
  const route = state.route;

  return (
    <aside className="panel panel-right">
      {error && <div className="error-box">계산 실패: {error}</div>}
      {route && <NextBlock index={index} state={state} nextIdx={nextIdx} onComplete={onComplete} onSkip={onSkip} />}
      <Completion index={index} state={state} onMarkCompleted={onMarkCompleted} />
      <KitInfo {...props} />
    </aside>
  );
}

// 준비물 체크리스트와 계산 정보. 세로 배치에서는 "준비물" 탭에 들어간다.
type KitInfoProps = Pick<Props, 'index' | 'state' | 'kit' | 'ms' | 'kitChecked' | 'onToggleKit'>;

export function KitInfo({ index, state, kit, ms, kitChecked, onToggleKit }: KitInfoProps) {
  const route = state.route;
  const questName = (taskId: string) => index.quests.get(taskId)?.name ?? taskId;
  return (
    <>
      <KitList kit={kit} questName={questName} checked={kitChecked} onToggle={onToggleKit} />
      {route && (
        <div className="calc">
          계산 {ms === null ? '-' : Math.round(ms)} ms · 총 {Math.round(route.totalMeters)} m
        </div>
      )}
    </>
  );
}

type NextProps = Pick<Props, 'index' | 'state' | 'nextIdx' | 'onComplete' | 'onSkip'>;

// 다음 미션과 [ 완료 ]. 세로 배치에서는 맨 위 띠에 들어간다.
export function NextBlock({ index, state, nextIdx, onComplete, onSkip }: NextProps) {
  const route = state.route!;
  const meters = nextLegMeters(route, nextIdx);
  const distance = meters === null ? null : `다음 체크포인트까지 ${Math.round(meters)} m`;
  const exit = route.exitPoiId !== null ? index.pois.get(route.exitPoiId) : undefined;
  // 퀘스트가 지정해서 고른 조건부 탈출구라면 그 조건을, 조건 없는 탈출구에 안내 문구가 있으면 그 문구를 알려 준다.
  const exitNote = exitNoteText(exit);
  // 맵의 탈출구가 모두 조건부라 탈출구를 고르지 않았으면 탈출구별 조건을 보여 준다.
  const condExits = conditionalOnlyExits(index.pois.values(), route.exitPoiId);

  if (nextIdx === null) {
    return (
      <section className="next">
        <h4>다음</h4>
        <div className="next-title">
          {exit ? `EX 탈출: ${exit.label}` : condExits.length > 0 ? 'EX 조건부 탈출구만 있음' : '탈출구 없음'}
        </div>
        {exit && <div className="next-sub">{exit.floor}</div>}
        {distance && <div className="next-dist">{distance}</div>}
        {exitNote && <div className="next-sub exit-note">{exitNote}</div>}
        <ConditionalExitList exits={condExits} />
      </section>
    );
  }

  const stop = route.stops[nextIdx];
  // 같은 자리 미션은 체크포인트 하나로 묶어 줄로 모두 보이고, [완료]·[패스]는 그 체크포인트 전체에 적용한다.
  const cps = groupCheckpoints(route, index.pois, index.objectives);
  const cpIdx = checkpointIndexOf(cps, nextIdx);
  const cp = cps[cpIdx];
  const done = doneInRaid(state, (id) => route.stops.find((x) => x.objectiveId === id)?.taskId);
  const skipped = new Set(state.skippedObjectiveIds);
  const o = index.objectives.get(stop.objectiveId);
  const poi = index.pois.get(stop.poiId);
  const stair = stopStairText(route, nextIdx, index.stairs);
  const rough = roughLegText(route.legs[nextIdx] ?? [], index.wallStatus);
  const carry = carryText(o);
  return (
    <section className="next">
      <h4>다음 미션</h4>
      <div className="next-title">
        <span className="next-n">{stopNumber(cpIdx)}</span>{' '}
        {cp.stops.length > 1 ? `미션 ${cp.stops.length}개` : o?.description}
        {cp.stops.length === 1 && o?.optional && <span className="tag"> 선택</span>}
      </div>
      {cp.stops.length > 1 && (
        <ul className="next-missions">
          {cp.stops.map((i) => {
            const s = route.stops[i];
            const so = index.objectives.get(s.objectiveId);
            return (
              <li key={s.objectiveId} className={done.has(s.objectiveId) ? 'is-done' : skipped.has(s.objectiveId) ? 'is-skipped' : undefined}>
                <span className="nm-quest">{index.quests.get(s.taskId)?.name}</span> {so?.description}
                {so?.optional && <span className="tag"> 선택</span>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="next-sub">
        {cp.stops.length === 1 && `${index.quests.get(stop.taskId)?.name} · `}
        {poi && stopPlaceText(o, poi, stop.approx, index.roughFloors)}
      </div>
      {stair && <div className="next-sub next-stair">{stair}</div>}
      {rough && <div className="next-sub next-rough">{rough}</div>}
      {carry && <div className="next-sub next-carry">{carry}</div>}
      {distance && <div className="next-dist">{distance}</div>}
      <div className="next-actions">
        <button type="button" className="done-btn" onClick={() => onComplete(checkpointObjectivesToComplete(cp, route.stops, done))}>
          [ 완료 ]
        </button>
        <button type="button" className="done-btn skip-btn" onClick={() => onSkip(checkpointObjectivesToSkip(cp, route.stops, done, skipped))}>
          [ 패스 ]
        </button>
      </div>
      {exit && (
        <div className="next-sub">
          탈출: {exit.label}
          {exitNote && <span className="exit-note"> · {exitNote}</span>}
        </div>
      )}
      {/* 정류장이 남은 동안은 한 줄만 둔다(세로 띠가 지도를 가리지 않게). 조건 목록은 루트 끝과 루트 목록 EX 행에서 보인다. */}
      {condExits.length > 0 && <div className="next-sub">탈출: 조건부 탈출구만 있음</div>}
    </section>
  );
}

// 퀘스트 완료 기록. 세로 배치에서는 "루트" 탭의 정류장 목록 아래에 들어간다.
export function Completion({ index, state, onMarkCompleted }: Pick<Props, 'index' | 'state' | 'onMarkCompleted'>) {
  const rows = state.selectedTaskIds.flatMap((taskId) => {
    const q = index.quests.get(taskId);
    if (!q) return [];
    const c = questCompletion(q, state.doneObjectiveIds);
    return c.kind === 'pending' ? [] : [{ q, c }];
  });
  if (rows.length === 0) return null;
  return (
    <section>
      <h4>퀘스트 완료</h4>
      <ul className="list">
        {rows.map(({ q, c }) => (
          <li key={q.id} className="complete-row">
            <span>{q.name}</span>
            {c.kind === 'ready' ? (
              <button type="button" className="line-btn" onClick={() => onMarkCompleted(q.id)}>
                퀘스트 완료로 기록
              </button>
            ) : (
              c.kind === 'otherMap' && <span className="muted">다른 맵 미션 {c.remaining}개 남음</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// 체크 상태는 이 화면 안에서만 쓰고 저장하지 않는다.
type KitListProps = {
  kit: Kit;
  questName: (taskId: string) => string;
  checked: Set<string>;
  onToggle: (rowId: string) => void;
};

function KitList({ kit, questName, checked, onToggle: toggle }: KitListProps) {
  const sections = kitSections(kit, questName);
  return (
    <section>
      <h4>준비물</h4>
      {sections.length === 0 && <p className="note">필요한 준비물 없음</p>}
      {sections.map((s) => (
        <div key={s.title} className="kit-section">
          <div className="kit-title">{s.title}</div>
          <ul className="list">
            {s.rows.map((r) => (
              <li key={r.id} className={checked.has(r.id) ? 'kit-row is-checked' : 'kit-row'}>
                <button type="button" aria-pressed={checked.has(r.id)} title={r.detail} onClick={() => toggle(r.id)}>
                  <span className="kit-box">{checked.has(r.id) ? '[x]' : '[ ]'}</span>
                  <span>
                    {r.text}
                    <span className="kit-quests">{r.quests}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
