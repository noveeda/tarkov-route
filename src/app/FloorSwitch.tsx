import type { FloorKey } from '../engine/layered.ts';
import { FLOOR_LABEL, FLOOR_ORDER } from '../maps/shoreline-resort.ts';

type Props = { floor: FloorKey; auto: boolean; onPick: (floor: FloorKey) => void; onToggleAuto: () => void };

// 지도 오른쪽 아래 층 버튼. 위에서부터 3층 → 지하(건물 모양 그대로), 맨 위에 "자동" 켜기/끄기.
// 층을 고르면 지도 전체가 그 층으로 바뀐다. 자동이 켜져 있으면 루트의 다음 정류장 층을 따라간다.
export function FloorSwitch({ floor, auto, onPick, onToggleAuto }: Props) {
  return (
    <div className="floor-switch" role="group" aria-label="층 전환" title="Ctrl+휠">
      <button
        type="button"
        className="floor-auto"
        aria-pressed={auto}
        title="루트의 다음 체크포인트 층을 따라갑니다"
        onClick={onToggleAuto}
      >
        자동
      </button>
      {FLOOR_ORDER.toReversed().map((key) => (
        <button key={key} type="button" aria-pressed={key === floor} onClick={() => onPick(key)}>
          {FLOOR_LABEL[key]}
        </button>
      ))}
    </div>
  );
}
