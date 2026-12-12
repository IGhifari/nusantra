/**
 * Simple binary min-heap for Dijkstra priority queue.
 * Uses an explicit comparator (defaults to ascending numeric comparison).
 */
export type Comparator<T> = (a: T, b: T) => number;

export class MinHeap<T> {
  private readonly _items: T[];
  private readonly _compare: Comparator<T>;

  constructor(compare: Comparator<T> = (a, b) => Number(a) - Number(b)) {
    this._items = [];
    this._compare = compare;
  }

  get size(): number {
    return this._items.length;
  }

  push(item: T): void {
    this._items.push(item);
    this._siftUp(this._items.length - 1);
  }

  pop(): T | undefined {
    const len = this._items.length;
    if (len === 0) return undefined;
    const top = this._items[0];
    const last = this._items[len - 1];
    this._items.length = len - 1;
    if (len > 1) {
      this._items[0] = last;
      this._siftDown(0);
    }
    return top;
  }

  private _siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this._compare(this._items[i], this._items[parent]) < 0) {
        [this._items[i], this._items[parent]] = [this._items[parent], this._items[i]];
        i = parent;
      } else {
        break;
      }
    }
  }

  private _siftDown(index: number): void {
    let i = index;
    const len = this._items.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;

      if (left < len && this._compare(this._items[left], this._items[smallest]) < 0) {
        smallest = left;
      }
      if (right < len && this._compare(this._items[right], this._items[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === i) break;

      [this._items[i], this._items[smallest]] = [this._items[smallest], this._items[i]];
      i = smallest;
    }
  }
}
