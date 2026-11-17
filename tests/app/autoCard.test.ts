// tests/app/autoCard.test.ts
import { AUTO_CARD_KEY, checkpointKey, decideAutoCard, firstOpenGuidedStop, parseAutoCard, type AutoCardMemo } from '../../src/app/autoCard';

const start: AutoCardMemo = { seen: null, handled: null };
const on = { enabled: true, hasGuide: true, pinned: false };

describe('autoCard', () => {
  it('체크포인트가 처음 정해지면 연다', () => {
    const r = decideAutoCard(start, { ...on, key: 'a@1' });
    expect(r.open).toBe(true);
    expect(r.memo).toEqual({ seen: 'a@1', handled: 'a@1' });
  });

  it('같은 체크포인트에서는 다시 열지 않는다(사용자가 닫은 뒤에도)', () => {
    const first = decideAutoCard(start, { ...on, key: 'a@1' });
    expect(decideAutoCard(first.memo, { ...on, key: 'a@1' }).open).toBe(false);
  });

  it('다음 체크포인트로 넘어가면 다시 연다', () => {
    const first = decideAutoCard(start, { ...on, key: 'a@1' });
    expect(decideAutoCard(first.memo, { ...on, key: 'b@2' }).open).toBe(true);
  });

  it('체크포인트가 바뀔 때는 고정 카드가 있어도 연다', () => {
    const first = decideAutoCard(start, { ...on, key: 'a@1' });
    expect(decideAutoCard(first.memo, { ...on, key: 'b@2', pinned: true }).open).toBe(true);
  });

  it('바뀌지 않은 체크포인트에서는 수동 고정을 덮어쓰지 않는다', () => {
    const off = decideAutoCard(start, { ...on, key: 'a@1', enabled: false });
    expect(off.open).toBe(false);
    expect(decideAutoCard(off.memo, { ...on, key: 'a@1', pinned: true }).open).toBe(false);
    expect(decideAutoCard(off.memo, { ...on, key: 'a@1' }).open).toBe(true); // 고정이 없으면 켠 뒤에 연다
  });

  it('가이드 없는 미션은 열지 않고 다음 체크포인트에서 다시 본다', () => {
    const r = decideAutoCard(start, { ...on, key: 'a@1', hasGuide: false });
    expect(r.open).toBe(false);
    expect(decideAutoCard(r.memo, { ...on, key: 'b@2' }).open).toBe(true);
  });

  it('루트 계산 전(키 없음)에는 열지 않고, 루트가 다시 생기면 같은 체크포인트도 연다', () => {
    const first = decideAutoCard(start, { ...on, key: 'a@1' });
    const gone = decideAutoCard(first.memo, { ...on, key: null });
    expect(gone.open).toBe(false);
    expect(decideAutoCard(gone.memo, { ...on, key: 'a@1' }).open).toBe(true);
  });

  it('끄면 열지 않는다', () => {
    expect(decideAutoCard(start, { ...on, key: 'a@1', enabled: false }).open).toBe(false);
  });

  it('체크포인트 키와 저장값', () => {
    expect(checkpointKey(null, 0)).toBeNull();
    expect(checkpointKey({ stops: [{ objectiveId: 'o1', poiId: 4 }] }, null)).toBeNull();
    expect(checkpointKey({ stops: [{ objectiveId: 'o1', poiId: 4 }] }, 0)).toBe('o1@4');
    // 같은 자리 미션을 묶은 체크포인트는 첫 미션이 키다(묶음 안 미션을 하나 마쳐 다음 번호가 바뀌어도 키는 그대로).
    const two = { stops: [{ objectiveId: 'o1', poiId: 4 }, { objectiveId: 'o2', poiId: 4 }] };
    expect(checkpointKey(two, 1, [{ stops: [0, 1] }])).toBe('o1@4');
    expect(checkpointKey(two, 0, [{ stops: [0, 1] }])).toBe('o1@4');
    expect(parseAutoCard(null)).toBe(true);
    expect(parseAutoCard('false')).toBe(false);
    expect(AUTO_CARD_KEY).toBe('tarkov-route.v1.autoCard');
  });
});

describe('firstOpenGuidedStop', () => {
  // 정렬된 체크포인트: 획득(1) → 숨기기(0)
  const cp = { stops: [1, 0] };
  const stops = [{ objectiveId: 'plant' }, { objectiveId: 'find' }];
  it('정렬된 순서의 첫 미션(획득)을 고른다', () => {
    expect(firstOpenGuidedStop(cp, stops, new Set(), () => true)).toBe(1);
  });
  it('획득을 마쳤으면 다음(숨기기)', () => {
    expect(firstOpenGuidedStop(cp, stops, new Set(['find']), () => true)).toBe(0);
  });
  it('가이드 없는 미션은 건너뛴다', () => {
    expect(firstOpenGuidedStop(cp, stops, new Set(), (i) => i === 0)).toBe(0);
  });
});
