// 현재 체크포인트(다음 미션)의 수행 방법 카드를 자동으로 여는 순수 규칙.

export const AUTO_CARD_KEY = 'tarkov-route.v1.autoCard';

// 저장값이 없거나 알 수 없으면 켠다.
export const parseAutoCard = (raw: string | null): boolean => raw !== 'false';

// 체크포인트를 가리키는 키. 루트가 없거나 다 마쳤으면 null.
export function checkpointKey(
  route: { stops: Array<{ objectiveId: string; poiId: number }> } | null,
  nextIdx: number | null,
): string | null {
  const s = route && nextIdx !== null ? route.stops[nextIdx] : undefined;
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
