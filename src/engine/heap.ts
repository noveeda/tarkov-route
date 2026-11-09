// 타입 배열 기반 이진 최소 힙. 같은 id를 여러 번 넣어도 된다(lazy deletion은 호출 쪽 몫).
export class MinHeap {
  private ids: Int32Array;
  private priorities: Float64Array;
  private count = 0;

  constructor(capacity = 1024) {
    this.ids = new Int32Array(capacity);
    this.priorities = new Float64Array(capacity);
  }

  get size(): number {
    return this.count;
  }

  push(id: number, priority: number): void {
    if (this.count === this.ids.length) this.grow();
    const ids = this.ids;
    const pr = this.priorities;
    let i = this.count++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (pr[parent] <= priority) break;
      ids[i] = ids[parent];
      pr[i] = pr[parent];
      i = parent;
    }
    ids[i] = id;
    pr[i] = priority;
  }

  // 우선순위가 가장 작은 id를 꺼낸다. 비어 있으면 예외.
  pop(): number {
    if (this.count === 0) throw new Error('빈 힙에서 pop');
    const ids = this.ids;
    const pr = this.priorities;
    const top = ids[0];
    const n = --this.count;
    if (n > 0) {
      const lastId = ids[n];
      const lastPr = pr[n];
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= n) break;
        if (child + 1 < n && pr[child + 1] < pr[child]) child++;
        if (pr[child] >= lastPr) break;
        ids[i] = ids[child];
        pr[i] = pr[child];
        i = child;
      }
      ids[i] = lastId;
      pr[i] = lastPr;
    }
    return top;
  }

  private grow(): void {
    const ids = new Int32Array(this.ids.length * 2);
    const pr = new Float64Array(this.priorities.length * 2);
    ids.set(this.ids);
    pr.set(this.priorities);
    this.ids = ids;
    this.priorities = pr;
  }
}
