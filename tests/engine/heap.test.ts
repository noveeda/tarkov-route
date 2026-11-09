// tests/engine/heap.test.ts
import { MinHeap } from '../../src/engine/heap';

test('우선순위 순서대로 꺼낸다', () => {
  const h = new MinHeap();
  const priorities = [5, 1, 4, 1, 3];
  priorities.forEach((p, id) => h.push(id, p));
  const out: number[] = [];
  while (h.size > 0) out.push(priorities[h.pop()]);
  expect(out).toEqual([1, 1, 3, 4, 5]);
  expect(h.size).toBe(0);
});
