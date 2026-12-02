/**
 * C++ STL Container Models, Unified Iterator Implementation, and Reference Proxy
 * Supports: vector/array iterators, set, multiset, unordered_set, map, unordered_map,
 * stack, queue, deque, priority_queue, pairs, and pass-by-reference bindings.
 */

export function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;

  if (Array.isArray(a) && Array.isArray(b)) {
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      const cmp = compareValues(a[i], b[i]);
      if (cmp !== 0) return cmp;
    }
    return a.length - b.length;
  }

  if (typeof a === 'bigint' || typeof b === 'bigint') {
    const ba = typeof a === 'bigint' ? a : BigInt(Math.trunc(Number(a)));
    const bb = typeof b === 'bigint' ? b : BigInt(Math.trunc(Number(b)));
    return ba < bb ? -1 : ba > bb ? 1 : 0;
  }

  if (typeof a === 'number' && typeof b === 'number') {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  if (typeof a === 'string' && typeof b === 'string') {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

export function formatCompactValue(val: any, depth: number = 0): string {
  if (val === undefined) return 'uninitialized';
  if (val === null) return 'nullptr';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number' || typeof val === 'bigint') return String(val);
  if (typeof val === 'string') return depth > 0 ? `"${val}"` : `"${val}"`;

  if (val instanceof CppRef) {
    return formatCompactValue(val.get(), depth);
  }
  if (val instanceof CppIterator) {
    return val.format();
  }
  if (val instanceof CppSet) {
    const arr = val.toArray();
    const preview = arr.slice(0, 6).map((x) => formatCompactValue(x, depth + 1)).join(', ');
    const more = arr.length > 6 ? `, +${arr.length - 6}` : '';
    return `{${preview}${more}} (size ${arr.length})`;
  }
  if (val instanceof CppMap) {
    const entries = val.entries();
    const preview = entries
      .slice(0, 4)
      .map(([k, v]) => `${formatCompactValue(k, depth + 1)}:${formatCompactValue(v, depth + 1)}`)
      .join(', ');
    const more = entries.length > 4 ? `, +${entries.length - 4}` : '';
    return `{${preview}${more}} (size ${entries.length})`;
  }
  if (val instanceof CppStack || val instanceof CppQueue || val instanceof CppPriorityQueue || val instanceof CppDeque) {
    const arr = val.items;
    const preview = arr.slice(0, 6).map((x) => formatCompactValue(x, depth + 1)).join(', ');
    const more = arr.length > 6 ? `, +${arr.length - 6}` : '';
    return `[${preview}${more}] (size ${arr.length})`;
  }
  if (Array.isArray(val)) {
    if (val.length > 0 && Array.isArray(val[0]) && depth === 0) {
      if (val[0].length > 0 && Array.isArray(val[0][0])) {
        return `${val.length}x${val[0].length}x${val[0][0].length} 3D tensor`;
      }
      return `${val.length}x${val[0].length} matrix`;
    }
    const preview = val.slice(0, 8).map((x) => formatCompactValue(x, depth + 1)).join(', ');
    const more = val.length > 8 ? `, +${val.length - 8}` : '';
    return `[${preview}${more}]`;
  }
  if (typeof val === 'object') {
    if (val.__isLambda) return '<lambda>';
    if (val.__structName) {
      const fields = Object.entries(val)
        .filter(([k]) => !k.startsWith('__'))
        .map(([k, v]) => `${k}:${formatCompactValue(v, depth + 1)}`)
        .join(', ');
      return `${val.__structName}{${fields}}`;
    }
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

export class CppRef {
  public readonly __isRef = true;
  public get: () => any;
  public set: (val: any) => void;
  public label?: string;

  constructor(get: () => any, set: (val: any) => void, label?: string) {
    this.get = get;
    this.set = set;
    this.label = label;
  }
}

export function unwrapRef(val: any): any {
  return val instanceof CppRef ? val.get() : val;
}

export type IterableContainer = any[] | CppSet | CppMap | CppDeque | string;

export class CppIterator {
  public readonly __isIterator = true;
  public container: IterableContainer;
  public containerName: string;
  public index: number;
  public isReverse: boolean;

  constructor(
    container: IterableContainer,
    containerName: string,
    index: number,
    isReverse: boolean = false
  ) {
    this.container = container;
    this.containerName = containerName;
    this.index = index;
    this.isReverse = isReverse;
  }

  public size(): number {
    if (Array.isArray(this.container) || typeof this.container === 'string') {
      return this.container.length;
    }
    if (this.container instanceof CppDeque) {
      return this.container.items.length;
    }
    return this.container.size();
  }

  public isEnd(): boolean {
    return this.index >= this.size() || this.index < 0;
  }

  public getLogicalIndex(): number {
    const len = this.size();
    return this.isReverse ? len - 1 - this.index : this.index;
  }

  public deref(): any {
    const idx = this.getLogicalIndex();
    if (idx < 0 || idx >= this.size()) return undefined;

    if (Array.isArray(this.container) || typeof this.container === 'string') {
      return this.container[idx];
    }
    if (this.container instanceof CppDeque) {
      return this.container.items[idx];
    }
    if (this.container instanceof CppSet) {
      return this.container.at(idx);
    }
    if (this.container instanceof CppMap) {
      return this.container.entryAt(idx);
    }
    return undefined;
  }

  public setDeref(val: any): void {
    const idx = this.getLogicalIndex();
    if (idx < 0 || idx >= this.size()) return;
    if (Array.isArray(this.container)) {
      this.container[idx] = val;
    } else if (this.container instanceof CppDeque) {
      this.container.items[idx] = val;
    }
  }

  public equals(other: CppIterator): boolean {
    if (this.container !== other.container) return false;
    if (this.isReverse !== other.isReverse) return false;
    if (this.isEnd() && other.isEnd()) return true;
    return this.index === other.index;
  }

  public compare(other: CppIterator): number {
    return this.index - other.index;
  }

  public clone(delta: number = 0): CppIterator {
    return new CppIterator(this.container, this.containerName, this.index + delta, this.isReverse);
  }

  public advance(delta: number): void {
    this.index += delta;
  }

  public format(): string {
    if (this.isEnd()) {
      return `${this.containerName}.${this.isReverse ? 'rend()' : 'end()'}`;
    }
    const idx = this.getLogicalIndex();
    const val = this.deref();
    if (this.container instanceof CppMap && Array.isArray(val)) {
      return `${this.containerName}[${idx}] (${formatCompactValue(val[0])} -> ${formatCompactValue(val[1])})`;
    }
    return `${this.containerName}[${idx}] (-> ${formatCompactValue(val)})`;
  }
}

export class CppStack {
  public items: any[] = [];
  public lastAction: 'push' | 'pop' | 'top' | 'idle' = 'idle';

  public push(val: any): void {
    this.items.push(val);
    this.lastAction = 'push';
  }
  public emplace(...args: any[]): void {
    this.push(args.length === 1 ? args[0] : args);
  }
  public pop(): any {
    this.lastAction = 'pop';
    return this.items.pop();
  }
  public top(): any {
    this.lastAction = 'top';
    return this.items[this.items.length - 1];
  }
  public empty(): boolean {
    return this.items.length === 0;
  }
  public size(): number {
    return this.items.length;
  }
  public clear(): void {
    this.items = [];
    this.lastAction = 'idle';
  }
}

export class CppQueue {
  public items: any[] = [];
  public lastAction: 'push' | 'pop' | 'front' | 'idle' = 'idle';

  public push(val: any): void {
    this.items.push(val);
    this.lastAction = 'push';
  }
  public emplace(...args: any[]): void {
    this.push(args.length === 1 ? args[0] : args);
  }
  public pop(): any {
    this.lastAction = 'pop';
    return this.items.shift();
  }
  public front(): any {
    this.lastAction = 'front';
    return this.items[0];
  }
  public back(): any {
    return this.items[this.items.length - 1];
  }
  public empty(): boolean {
    return this.items.length === 0;
  }
  public size(): number {
    return this.items.length;
  }
  public clear(): void {
    this.items = [];
    this.lastAction = 'idle';
  }
}

export class CppPriorityQueue {
  public items: any[] = [];
  public isMinHeap: boolean = false;
  public lastAction: 'push' | 'pop' | 'top' | 'idle' = 'idle';

  constructor(isMinHeap: boolean = false) {
    this.isMinHeap = isMinHeap;
  }

  public push(val: any): void {
    this.items.push(val);
    this.sort();
    this.lastAction = 'push';
  }

  public emplace(...args: any[]): void {
    this.push(args.length === 1 ? args[0] : args);
  }

  public pop(): any {
    this.lastAction = 'pop';
    return this.items.shift();
  }

  public top(): any {
    this.lastAction = 'top';
    return this.items[0];
  }

  public empty(): boolean {
    return this.items.length === 0;
  }

  public size(): number {
    return this.items.length;
  }

  public clear(): void {
    this.items = [];
    this.lastAction = 'idle';
  }

  private sort(): void {
    this.items.sort((a, b) => {
      const cmp = compareValues(a, b);
      return this.isMinHeap ? cmp : -cmp;
    });
  }
}

export class CppDeque {
  public items: any[] = [];
  public lastAction: string = 'idle';

  public push_back(val: any): void {
    this.items.push(val);
    this.lastAction = 'push_back';
  }
  public emplace_back(...args: any[]): void {
    this.push_back(args.length === 1 ? args[0] : args);
  }
  public push_front(val: any): void {
    this.items.unshift(val);
    this.lastAction = 'push_front';
  }
  public emplace_front(...args: any[]): void {
    this.push_front(args.length === 1 ? args[0] : args);
  }
  public pop_back(): any {
    this.lastAction = 'pop_back';
    return this.items.pop();
  }
  public pop_front(): any {
    this.lastAction = 'pop_front';
    return this.items.shift();
  }
  public front(): any {
    return this.items[0];
  }
  public back(): any {
    return this.items[this.items.length - 1];
  }
  public empty(): boolean {
    return this.items.length === 0;
  }
  public size(): number {
    return this.items.length;
  }
  public clear(): void {
    this.items = [];
  }
  public begin(name: string): CppIterator {
    return new CppIterator(this, name, 0, false);
  }
  public end(name: string): CppIterator {
    return new CppIterator(this, name, this.items.length, false);
  }
  public rbegin(name: string): CppIterator {
    return new CppIterator(this, name, 0, true);
  }
  public rend(name: string): CppIterator {
    return new CppIterator(this, name, this.items.length, true);
  }
}

export class CppSet {
  public kind: 'set' | 'multiset' | 'unordered_set';
  public isMulti: boolean;
  public descending: boolean;
  public items: any[] = [];
  public lastAction: 'insert' | 'erase' | 'find' | 'idle' = 'idle';
  public lastActiveIndex: number | undefined = undefined;

  constructor(
    kind: 'set' | 'multiset' | 'unordered_set' = 'set',
    descending: boolean = false
  ) {
    this.kind = kind;
    this.isMulti = kind === 'multiset';
    this.descending = descending;
  }

  private cmp(a: any, b: any): number {
    const base = compareValues(a, b);
    return this.descending ? -base : base;
  }

  public insert(val: any, containerName: string = 'set'): CppIterator {
    if (this.kind === 'unordered_set') {
      const existing = this.items.findIndex((x) => compareValues(x, val) === 0);
      if (existing !== -1) {
        this.lastActiveIndex = existing;
        this.lastAction = 'find';
        return new CppIterator(this, containerName, existing, false);
      }
      this.items.push(val);
      const idx = this.items.length - 1;
      this.lastActiveIndex = idx;
      this.lastAction = 'insert';
      return new CppIterator(this, containerName, idx, false);
    }

    if (this.kind === 'set') {
      let lo = 0;
      let hi = this.items.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.cmp(this.items[mid], val) < 0) lo = mid + 1;
        else hi = mid;
      }
      if (lo < this.items.length && this.cmp(this.items[lo], val) === 0) {
        this.lastActiveIndex = lo;
        this.lastAction = 'find';
        return new CppIterator(this, containerName, lo, false);
      }
      this.items.splice(lo, 0, val);
      this.lastActiveIndex = lo;
      this.lastAction = 'insert';
      return new CppIterator(this, containerName, lo, false);
    }

    // multiset: insert at upper_bound so equal elements stay stable in insertion order
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cmp(this.items[mid], val) <= 0) lo = mid + 1;
      else hi = mid;
    }
    this.items.splice(lo, 0, val);
    this.lastActiveIndex = lo;
    this.lastAction = 'insert';
    return new CppIterator(this, containerName, lo, false);
  }

  public emplace(containerName: string, ...args: any[]): CppIterator {
    return this.insert(args.length === 1 ? args[0] : args, containerName);
  }

  public lower_bound(val: any, containerName: string = 'set'): CppIterator {
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cmp(this.items[mid], val) < 0) lo = mid + 1;
      else hi = mid;
    }
    this.lastActiveIndex = lo < this.items.length ? lo : undefined;
    this.lastAction = 'find';
    return new CppIterator(this, containerName, lo, false);
  }

  public upper_bound(val: any, containerName: string = 'set'): CppIterator {
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cmp(this.items[mid], val) <= 0) lo = mid + 1;
      else hi = mid;
    }
    this.lastActiveIndex = lo < this.items.length ? lo : undefined;
    this.lastAction = 'find';
    return new CppIterator(this, containerName, lo, false);
  }

  public find(val: any, containerName: string = 'set'): CppIterator {
    if (this.kind === 'unordered_set') {
      const idx = this.items.findIndex((x) => compareValues(x, val) === 0);
      const resIdx = idx === -1 ? this.items.length : idx;
      this.lastActiveIndex = idx === -1 ? undefined : idx;
      this.lastAction = 'find';
      return new CppIterator(this, containerName, resIdx, false);
    }

    const lb = this.lower_bound(val, containerName);
    if (!lb.isEnd() && this.cmp(this.items[lb.index], val) === 0) {
      this.lastActiveIndex = lb.index;
      this.lastAction = 'find';
      return lb;
    }
    this.lastActiveIndex = undefined;
    this.lastAction = 'find';
    return this.end(containerName);
  }

  public count(val: any): number {
    return this.items.filter((x) => compareValues(x, val) === 0).length;
  }

  public contains(val: any): boolean {
    return this.count(val) > 0;
  }

  public erase(
    arg: any,
    endArg?: any,
    containerName: string = 'set'
  ): { removedCount: number; removedVal?: any; nextIter?: CppIterator } {
    if (arg instanceof CppIterator) {
      if (endArg instanceof CppIterator) {
        const startIdx = Math.max(0, arg.getLogicalIndex());
        const endIdx = Math.min(this.items.length, endArg.getLogicalIndex());
        const count = Math.max(0, endIdx - startIdx);
        this.items.splice(startIdx, count);
        this.lastAction = 'erase';
        this.lastActiveIndex = undefined;
        return {
          removedCount: count,
          nextIter: new CppIterator(this, containerName, Math.min(startIdx, this.items.length), false),
        };
      }

      const idx = arg.getLogicalIndex();
      if (idx >= 0 && idx < this.items.length) {
        const [removedVal] = this.items.splice(idx, 1);
        this.lastAction = 'erase';
        this.lastActiveIndex = undefined;
        return {
          removedCount: 1,
          removedVal,
          nextIter: new CppIterator(this, containerName, Math.min(idx, this.items.length), false),
        };
      }
      return { removedCount: 0, nextIter: this.end(containerName) };
    }

    // Erase by value removes ALL matching elements (matching C++ set & multiset semantics)
    const before = this.items.length;
    this.items = this.items.filter((x) => compareValues(x, arg) !== 0);
    const removedCount = before - this.items.length;
    this.lastAction = 'erase';
    this.lastActiveIndex = undefined;
    return { removedCount, removedVal: removedCount > 0 ? arg : undefined };
  }

  public at(index: number): any {
    return this.items[index];
  }

  public size(): number {
    return this.items.length;
  }

  public empty(): boolean {
    return this.items.length === 0;
  }

  public clear(): void {
    this.items = [];
    this.lastAction = 'idle';
    this.lastActiveIndex = undefined;
  }

  public toArray(): any[] {
    return [...this.items];
  }

  public begin(containerName: string = 'set'): CppIterator {
    return new CppIterator(this, containerName, 0, false);
  }

  public end(containerName: string = 'set'): CppIterator {
    return new CppIterator(this, containerName, this.items.length, false);
  }

  public rbegin(containerName: string = 'set'): CppIterator {
    return new CppIterator(this, containerName, 0, true);
  }

  public rend(containerName: string = 'set'): CppIterator {
    return new CppIterator(this, containerName, this.items.length, true);
  }
}

export class CppMap {
  public data: Map<any, any> = new Map();
  public isOrdered: boolean;
  public descending: boolean;
  public activeKey: any = undefined;

  constructor(isOrdered: boolean = true, descending: boolean = false) {
    this.isOrdered = isOrdered;
    this.descending = descending;
  }

  private cmp(a: any, b: any): number {
    const base = compareValues(a, b);
    return this.descending ? -base : base;
  }

  private findRawKey(key: any): { found: boolean; rawKey: any } {
    if (this.data.has(key)) return { found: true, rawKey: key };
    if (Array.isArray(key)) {
      for (const k of this.data.keys()) {
        if (compareValues(k, key) === 0) return { found: true, rawKey: k };
      }
    }
    return { found: false, rawKey: key };
  }

  public get(key: any): any {
    const { found, rawKey } = this.findRawKey(key);
    return found ? this.data.get(rawKey) : 0;
  }

  public set(key: any, val: any): void {
    const { found, rawKey } = this.findRawKey(key);
    this.activeKey = found ? rawKey : key;
    this.data.set(this.activeKey, val);
  }

  public has(key: any): boolean {
    return this.findRawKey(key).found;
  }

  public count(key: any): number {
    return this.has(key) ? 1 : 0;
  }

  public contains(key: any): boolean {
    return this.has(key);
  }

  public size(): number {
    return this.data.size;
  }

  public empty(): boolean {
    return this.data.size === 0;
  }

  public clear(): void {
    this.data.clear();
    this.activeKey = undefined;
  }

  public entries(): [any, any][] {
    const arr = Array.from(this.data.entries());
    if (this.isOrdered) {
      arr.sort((a, b) => this.cmp(a[0], b[0]));
    }
    return arr;
  }

  public entryAt(index: number): [any, any] | undefined {
    const arr = this.entries();
    return arr[index];
  }

  public find(key: any, containerName: string = 'map'): CppIterator {
    const arr = this.entries();
    const idx = arr.findIndex(([k]) => compareValues(k, key) === 0);
    if (idx !== -1) {
      this.activeKey = arr[idx][0];
      return new CppIterator(this, containerName, idx, false);
    }
    return this.end(containerName);
  }

  public lower_bound(key: any, containerName: string = 'map'): CppIterator {
    const arr = this.entries();
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cmp(arr[mid][0], key) < 0) lo = mid + 1;
      else hi = mid;
    }
    if (lo < arr.length) this.activeKey = arr[lo][0];
    return new CppIterator(this, containerName, lo, false);
  }

  public upper_bound(key: any, containerName: string = 'map'): CppIterator {
    const arr = this.entries();
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cmp(arr[mid][0], key) <= 0) lo = mid + 1;
      else hi = mid;
    }
    if (lo < arr.length) this.activeKey = arr[lo][0];
    return new CppIterator(this, containerName, lo, false);
  }

  public erase(arg: any): number {
    if (arg instanceof CppIterator) {
      const entry = arg.deref();
      if (Array.isArray(entry)) {
        const { found, rawKey } = this.findRawKey(entry[0]);
        if (found) {
          this.data.delete(rawKey);
          return 1;
        }
      }
      return 0;
    }
    const { found, rawKey } = this.findRawKey(arg);
    if (found) {
      this.data.delete(rawKey);
      return 1;
    }
    return 0;
  }

  public begin(containerName: string = 'map'): CppIterator {
    return new CppIterator(this, containerName, 0, false);
  }

  public end(containerName: string = 'map'): CppIterator {
    return new CppIterator(this, containerName, this.data.size, false);
  }

  public rbegin(containerName: string = 'map'): CppIterator {
    return new CppIterator(this, containerName, 0, true);
  }

  public rend(containerName: string = 'map'): CppIterator {
    return new CppIterator(this, containerName, this.data.size, true);
  }
}

export interface CppLambda {
  readonly __isLambda: true;
  params: { type: string; name: string; isRef?: boolean }[];
  body: any;
  closureScope: any;
}
