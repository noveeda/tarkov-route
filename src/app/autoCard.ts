// 현재 체크포인트(다음 미션)의 수행 방법 카드를 자동으로 여는 순수 규칙.
import type { Checkpoint } from './checkpoints.ts';

export const AUTO_CARD_KEY = 'tarkov-route.v1.autoCard';

// 저장값이 없거나 알 수 없으면 켠다.
export const parseAutoCard = (raw: string | null): boolean => raw !== 'false';

// 체크포인트(획득 → 두기 순으로 정렬됨)에서 아직 안 한 미션 중 가이드가 있는 첫 미션의 정류장 번호. 없으면 undefined.
export const firstOpenGuidedStop = (
  cp: Checkpoint,
  stops: Array<{ objectiveId: string }>,
  finished: Set<string>,
  hasGuide: (stopIdx: number) => boolean,
): number | undefined => cp.stops.find((i) => !finished.has(stops[i].objectiveId) && hasGuide(i));

// 체크포인트를 가리키는 키: 그 체크포인트의 첫 미션(같은 자리 미션을 묶었으면 묶음의 첫 정류장). 루트가 없거나 다 마쳤으면 null.
// 묶음 안에서 미션을 하나씩 완료해도 키가 바뀌지 않으므로 같은 체크포인트에서는 카드를 다시 열지 않는다.
export function checkpointKey(
  route: { stops: Array<{ objectiveId: string; poiId: number }> } | null,
  nextIdx: number | null,
  checkpoints: Checkpoint[] = [],
): string | null {
  if (!route || nextIdx === null) return null;
  const first = checkpoints.find((c) => c.stops.includes(nextIdx))?.stops[0] ?? nextIdx;
  const s = route.stops[first];
  return s ? `${s.objectiveId}@${s.poiId}` : null;
}

// seen: 지난번에 본 체크포인트. handled: 카드를 자동으로 연 체크포인트(사용자가 닫아도 그 동안은 다시 열지 않는다).
export type AutoCardMemo = { seen: string | null; handled: string | null };

// 체크포인트가 바뀐 순간에는 고정 카드가 있어도 연다. 바뀌지 않은 때(자동 열기를 다시 켠 경우 등)에는 고정 카드를 존중한다.
export function decideAutoCard(
  memo: AutoCardMemo,
  input: { key: string | null; enabled: boolean; hasGuide: boolean; pinned: boolean },
): { memo: AutoCardMemo; open: boolean } {
  const { key, enabled, hasGuide, pinned } = input;
  if (key === null) return { memo: { seen: null, handled: null }, open: false };
  const changed = key !== memo.seen;
  const open = enabled && hasGuide && key !== memo.handled && (changed || !pinned);
  return { memo: { seen: key, handled: open ? key : memo.handled }, open };
}
