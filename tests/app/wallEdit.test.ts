// tests/app/wallEdit.test.ts — 벽·문 편집 도구의 순수 도우미
import { emptyWalls } from '../../src/engine/walls';
import { axisLock, editReducer, initialEdit, pickSegment, placeEntrance } from '../../src/app/wallEdit';

const seg = (ax: number, ay: number, bx: number, by: number) => ({ a: { sx: ax, sy: ay }, b: { sx: bx, sy: by } });

describe('그리기 도우미', () => {
  test('Shift: 더 많이 움직인 축으로 수평·수직 고정', () => {
    expect(axisLock({ sx: 0, sy: 0 }, { sx: 5, sy: 1 })).toEqual({ sx: 5, sy: 0 });
    expect(axisLock({ sx: 0, sy: 0 }, { sx: 1, sy: -4 })).toEqual({ sx: 0, sy: -4 });
  });
  test('누른 점에서 허용 거리 안의 가장 가까운 선분(벽·문 모두)', () => {
    const fw = { status: 'draft' as const, walls: [seg(0, 0, 10, 0), seg(0, 5, 10, 5)], doors: [seg(0, 2, 0, 3)] };
    expect(pickSegment(fw, { sx: 5, sy: 0.4 }, 1)).toEqual({ kind: 'walls', index: 0 });
    expect(pickSegment(fw, { sx: 5, sy: 4.2 }, 1)).toEqual({ kind: 'walls', index: 1 });
    expect(pickSegment(fw, { sx: 0.3, sy: 2.5 }, 1)).toEqual({ kind: 'doors', index: 0 });
    expect(pickSegment(fw, { sx: 5, sy: 2.5 }, 1)).toBeNull();
    expect(pickSegment(fw, { sx: 12, sy: 0 }, 1)).toBeNull(); // 선분 끝 너머
  });
});

describe('출입구 찍기', () => {
  const exterior = [seg(0, 0, 10, 0), seg(10, 0, 10, 8)];

  test('클릭 위치에서 가장 가까운 외벽 선분 위에 폭 1.5m 출입구', () => {
    expect(placeEntrance(exterior, { sx: 4, sy: 1.2 })).toEqual(seg(3.25, 0, 4.75, 0));
    expect(placeEntrance(exterior, { sx: 9, sy: 5 })).toEqual(seg(10, 4.25, 10, 5.75));
  });
  test('선분 끝 가까이를 누르면 선분 안으로 당긴다', () => {
    expect(placeEntrance(exterior, { sx: 0.2, sy: -0.5 })).toEqual(seg(0, 0, 1.5, 0));
  });
  test('외벽에서 3m 넘게 떨어진 클릭은 무시한다', () => {
    expect(placeEntrance(exterior, { sx: 4, sy: 3.1 })).toBeNull();
    expect(placeEntrance([], { sx: 0, sy: 0 })).toBeNull();
  });
  test('외벽을 누르면 출입구가 생기고, 출입구를 다시 누르면 지운다(되돌리기 가능)', () => {
    const w = emptyWalls();
    w.floors['1'] = { status: 'auto', walls: [], doors: [], exterior, entrances: [] };
    let s = editReducer(initialEdit(w), { type: 'toggleEntrance', floor: '1', p: { sx: 4, sy: 1 } });
    expect(s.walls.floors['1'].entrances).toEqual([seg(3.25, 0, 4.75, 0)]);
    expect(s.dirty).toBe(true);
    s = editReducer(s, { type: 'toggleEntrance', floor: '1', p: { sx: 4.5, sy: 0.3 } });
    expect(s.walls.floors['1'].entrances).toEqual([]);
    s = editReducer(s, { type: 'undo' });
    expect(s.walls.floors['1'].entrances).toHaveLength(1);
    const far = editReducer(s, { type: 'toggleEntrance', floor: '1', p: { sx: 4, sy: 5 } });
    expect(far).toBe(s);
  });
});

describe('편집 상태', () => {
  const start = () => initialEdit(emptyWalls());

  test('선분 추가 → 되돌리기', () => {
    let s = editReducer(start(), { type: 'add', floor: '2', kind: 'walls', seg: seg(0, 0, 1, 0) });
    expect(s.walls.floors['2'].walls).toHaveLength(1);
    expect(s.dirty).toBe(true);
    s = editReducer(s, { type: 'undo' });
    expect(s.walls.floors['2'].walls).toHaveLength(0);
  });
  test('길이 0인 선분은 넣지 않는다', () => {
    const s = editReducer(start(), { type: 'add', floor: '2', kind: 'doors', seg: seg(1, 1, 1, 1) });
    expect(s.walls.floors['2'].doors).toHaveLength(0);
    expect(s.history).toHaveLength(0);
  });
  test('고른 선분 지우기, 고른 것이 없으면 그대로', () => {
    let s = editReducer(start(), { type: 'add', floor: '3', kind: 'walls', seg: seg(0, 0, 1, 0) });
    s = editReducer(s, { type: 'add', floor: '3', kind: 'walls', seg: seg(0, 1, 1, 1) });
    expect(editReducer(s, { type: 'removeSelected', floor: '3' })).toBe(s);
    s = editReducer(s, { type: 'select', pick: { kind: 'walls', index: 0 } });
    s = editReducer(s, { type: 'removeSelected', floor: '3' });
    expect(s.walls.floors['3'].walls).toEqual([seg(0, 1, 1, 1)]);
    expect(s.selected).toBeNull();
  });
  test('층별 확인 완료 토글도 되돌릴 수 있다', () => {
    let s = editReducer(start(), { type: 'toggleReviewed', floor: 'U' });
    expect(s.walls.floors.U.status).toBe('reviewed');
    s = editReducer(s, { type: 'toggleReviewed', floor: 'U' });
    expect(s.walls.floors.U.status).toBe('auto'); // 확인을 풀어도 벽은 계속 반영한다(자동 반영 상태)
    s = editReducer(editReducer(s, { type: 'undo' }), { type: 'undo' });
    expect(s.walls.floors.U.status).toBe('draft');
  });
  test('저장하면 dirty가 풀리고, 원본 객체는 바꾸지 않는다', () => {
    const w = emptyWalls();
    let s = editReducer(initialEdit(w), { type: 'add', floor: '1', kind: 'walls', seg: seg(0, 0, 2, 0) });
    s = editReducer(s, { type: 'saved' });
    expect(s.dirty).toBe(false);
    expect(w.floors['1'].walls).toHaveLength(0);
  });
});
