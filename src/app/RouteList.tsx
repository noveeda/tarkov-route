import { doneInRaid, type AppState } from './state.ts';
import { groupCheckpoints } from './checkpoints.ts';
import { roughLegText, stopStairText } from './floorView.ts';
import { conditionalOnlyExits, stopNumber, stopPlaceText, type DataIndex } from './view.ts';

type Props = {
  index: DataIndex;
  state: AppState;
  nextIdx: number | null;
  error: string | null;
  onToggleDone: (objectiveId: string) => void;
  onUnskip: (objectiveId: string) => void;
};

// 조건부 탈출구만 있는 맵(리저브)에서 루트 끝에 보이는 탈출구별 조건 목록. 비어 있으면 그리지 않는다.
export function ConditionalExitList({ exits }: { exits: Array<{ label: string; condition: string }> }) {
  if (exits.length === 0) return null;
  return (
    <ul className="cond-exits">
      {exits.map((e) => (
        <li key={e.label}>
          <span className="cond-exit-name">{e.label}</span> · {e.condition}
        </li>
      ))}
    </ul>
  );
}

// 루트 화면: 정류장 → 탈출구 → 가는 길에 → 도달 불가 → 레이드 밖(접힘). 행을 누르면 완료를 바꾸고, 패스한 행은 패스를 취소한다.
export function RouteList({ index, state, nextIdx, error, onToggleDone, onUnskip }: Props) {
  const route = state.route;
  if (state.spawnPoiId === null) return <p className="note">지도에서 스폰한 위치를 고르면 루트가 나옵니다.</p>;
  if (error) return <p className="note warn">계산 실패: {error}</p>;
  if (!route) return <p className="note">루트 계산 중</p>;

  const skipped = new Set(state.skippedObjectiveIds);
  const cps = groupCheckpoints(route, index.pois, index.objectives);
  const done = doneInRaid(state, (id) => index.objectives.get(id)?.taskId);
  const questName = (taskId: string) => index.quests.get(taskId)?.name ?? taskId;
  const exit = route.exitPoiId !== null ? index.pois.get(route.exitPoiId) : undefined;
  const condExits = conditionalOnlyExits(index.pois.values(), route.exitPoiId);

  return (
    <div className="route-list">
      <ul className="list">
        {cps.map((cp, c) => {
          const i0 = cp.stops[0];
          const stop = route.stops[i0];
          const o = index.objectives.get(stop.objectiveId);
          const poi = index.pois.get(stop.poiId);
          const stair = stopStairText(route, i0, index.stairs);
          const rough = roughLegText(route.legs[i0] ?? [], index.wallStatus);
          const stateOf = (id: string) => (done.has(id) ? 'done' : skipped.has(id) ? 'skipped' : 'todo');
          const states = cp.stops.map((i) => stateOf(route.stops[i].objectiveId));
          const cls = states.every((s) => s === 'done')
            ? 'stop is-done'
            : states.every((s) => s !== 'todo')
              ? 'stop is-skipped'
              : nextIdx !== null && cp.stops.includes(nextIdx)
                ? 'stop is-next'
                : 'stop';
          const details = (
            <>
              <span className="stop-floor">{poi && stopPlaceText(o, poi, stop.approx, index.roughFloors)}</span>
              {stair && <span className="stop-stair">{stair}</span>}
              {rough && <span className="stop-rough">{rough}</span>}
            </>
          );
          if (cp.stops.length === 1) {
            const isSkipped = states[0] === 'skipped';
            return (
              <li key={stop.objectiveId} className={cls}>
                <button
                  type="button"
                  title={isSkipped ? '패스 취소' : undefined}
                  onClick={() => (isSkipped ? onUnskip(stop.objectiveId) : onToggleDone(stop.objectiveId))}
                >
                  <span className="stop-n">{stopNumber(c)}</span>
                  <span className="stop-body">
                    <span className="stop-quest">{questName(stop.taskId)}</span>
                    <span className="stop-desc">
                      {o?.description}
                      {o?.optional && <span className="tag"> 선택</span>}
                      {isSkipped && <span className="skip-tag">패스 · 눌러서 취소</span>}
                    </span>
                    {details}
                  </span>
                </button>
              </li>
            );
          }
          // 같은 자리 미션이 여럿인 체크포인트: 번호 하나에 미션 줄을 모두 보이고, 줄을 누르면 그 미션만 완료를 바꾼다.
          return (
            <li key={stop.objectiveId} className={cls}>
              <div className="stop-static">
                <span className="stop-n">{stopNumber(c)}</span>
                <span className="stop-body">
                  <ul className="cp-missions">
                    {cp.stops.map((i, k) => {
                      const s = route.stops[i];
                      const so = index.objectives.get(s.objectiveId);
                      const st = states[k];
                      return (
                        <li key={s.objectiveId} className={`cp-mission is-${st}`}>
                          <button
                            type="button"
                            title={st === 'skipped' ? '패스 취소' : undefined}
                            onClick={() => (st === 'skipped' ? onUnskip(s.objectiveId) : onToggleDone(s.objectiveId))}
                          >
                            <span className="cp-box">{st === 'done' ? '[x]' : st === 'skipped' ? '[-]' : '[ ]'}</span>
                            <span className="stop-body">
                              <span className="stop-quest">{questName(s.taskId)}</span>
                              <span className="stop-desc">
                                {so?.description}
                                {so?.optional && <span className="tag"> 선택</span>}
                                {st === 'skipped' && <span className="skip-tag">패스 · 눌러서 취소</span>}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {details}
                </span>
              </div>
            </li>
          );
        })}
        <li className={nextIdx === null ? 'stop stop-exit is-next' : 'stop stop-exit'}>
          <div className="stop-static">
            <span className="stop-n">EX</span>
            <span className="stop-body">
              {exit ? `탈출: ${exit.label}` : condExits.length > 0 ? '조건부 탈출구만 있음' : '탈출구 없음'}
              <ConditionalExitList exits={condExits} />
            </span>
          </div>
        </li>
      </ul>

      {route.onTheWay.length > 0 && (
        <>
          <h4>가는 길에</h4>
          <ul className="list">
            {route.onTheWay.map((id) => {
              const o = index.objectives.get(id);
              return (
                <li key={id} className={done.has(id) ? 'stop is-done' : 'stop'}>
                  <button type="button" onClick={() => onToggleDone(id)}>
                    <span className="stop-n stop-box">{done.has(id) ? '[x]' : '[ ]'}</span>
                    <span className="stop-body">
                      <span className="stop-quest">{o && questName(o.taskId)}</span>
                      <span className="stop-desc">
                        {o?.description}
                        {o?.optional && <span className="tag"> 선택</span>}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {route.unreachable.length > 0 && (
        <>
          <h4 className="warn">도달 불가</h4>
          <ul className="list">
            {route.unreachable.map((id) => {
              const o = index.objectives.get(id);
              return (
                <li key={id} className="stop is-unreachable">
                  <div className="stop-static">
                    <span className="stop-n">!!</span>
                    <span className="stop-body">
                      <span className="stop-quest">{o && questName(o.taskId)}</span>
                      <span className="stop-desc">{o?.description}</span>
                      {o?.noWalk && <span className="nowalk">{o.noWalk}</span>}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {route.offRaid.length > 0 && (
        <details className="offraid">
          <summary>레이드 밖 {route.offRaid.length}</summary>
          <ul className="list">
            {route.offRaid.map((id) => {
              const o = index.objectives.get(id);
              return (
                <li key={id} className="stop">
                  <div className="stop-static">
                    <span className="stop-n">--</span>
                    <span className="stop-body">
                      <span className="stop-quest">{o && questName(o.taskId)}</span>
                      <span className="stop-desc">
                        {o?.description}
                        {o?.optional && <span className="tag"> 선택</span>}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
