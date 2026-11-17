import { missionBarView } from './layout.ts';
import { NextBlock } from './RaidPanel.tsx';
import type { AppState } from './state.ts';
import type { DataIndex } from './view.ts';

type Props = {
  index: DataIndex;
  state: AppState;
  nextIdx: number | null;
  error: string | null;
  onToggleDone: (objectiveId: string) => void;
  onSkip: (objectiveId: string) => void;
};

// 세로 배치 맨 위 띠: 다음 미션과 [ 완료 ] [ 패스 ]. 루트가 없으면 스폰 안내와 선택한 퀘스트 수.
export function MissionBar({ index, state, nextIdx, error, onToggleDone, onSkip }: Props) {
  const view = missionBarView(state, error);
  return (
    <div className="mission-bar">
      {view.kind === 'route' ? (
        <NextBlock index={index} state={state} nextIdx={nextIdx} onToggleDone={onToggleDone} onSkip={onSkip} />
      ) : (
        <section className="next">
          <h4>다음 미션</h4>
          {view.kind === 'error' && <div className="next-title warn">계산 실패: {view.message}</div>}
          {view.kind === 'planning' && <div className="next-title">루트 계산 중</div>}
          {view.kind === 'pickSpawn' && (
            <>
              <div className="next-title">스폰한 위치를 클릭하세요</div>
              <div className="next-sub">선택한 퀘스트 {view.selected}개</div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
