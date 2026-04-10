import type { ExecutionContext } from './ExecutionContext';
import type { RuntimeFunction, RuntimePromise, RuntimeValue, QueuedTaskSnapshot, EventLoopPhase, StepEvent } from './types';

export interface QueuedTask {
  label: string;
  callback: RuntimeFunction;
}

export interface SuspendedAsync {
  label: string;
  generator: Generator<StepEvent, unknown, unknown>;
  resolvedValue: RuntimeValue;
  promise: RuntimePromise;
  execCtx: ExecutionContext;
}

export class EventLoop {
  private macrotasks: QueuedTask[] = [];
  private microtasks: QueuedTask[] = [];
  private readyAsyncs: SuspendedAsync[] = [];
  private pendingAsyncs: Map<RuntimePromise, SuspendedAsync[]> = new Map();
  private _phase: EventLoopPhase = 'executing';

  get phase(): EventLoopPhase {
    return this._phase;
  }

  setPhase(phase: EventLoopPhase): void {
    this._phase = phase;
  }

  addMacrotask(label: string, callback: RuntimeFunction): void {
    this.macrotasks.push({ label, callback });
  }

  addMicrotask(label: string, callback: RuntimeFunction): void {
    this.microtasks.push({ label, callback });
  }

  addReadyAsync(suspended: SuspendedAsync): void {
    this.readyAsyncs.push(suspended);
  }

  addPendingAsync(awaitedPromise: RuntimePromise, suspended: SuspendedAsync): void {
    const list = this.pendingAsyncs.get(awaitedPromise) ?? [];
    list.push(suspended);
    this.pendingAsyncs.set(awaitedPromise, list);
  }

  /** Fulfill a promise: set state, schedule .then callbacks, wake pending asyncs */
  fulfillPromise(promise: RuntimePromise, value: RuntimeValue): void {
    promise.state = 'fulfilled';
    promise.value = value;

    // Schedule .then callbacks
    for (const cb of promise.thenCallbacks) {
      const fn = cb as RuntimeFunction & { _thenResolvedValue?: RuntimeValue };
      if (fn._thenResolvedValue === undefined) {
        fn._thenResolvedValue = value;
      }
      this.addMicrotask('Promise.then', cb);
    }
    promise.thenCallbacks = [];

    // Wake suspended asyncs waiting on this promise
    const waiting = this.pendingAsyncs.get(promise);
    if (waiting) {
      for (const suspended of waiting) {
        suspended.resolvedValue = value;
        this.readyAsyncs.push(suspended);
      }
      this.pendingAsyncs.delete(promise);
    }
  }

  hasMicrotasks(): boolean {
    return this.microtasks.length > 0;
  }

  hasMacrotasks(): boolean {
    return this.macrotasks.length > 0;
  }

  hasReadyAsyncs(): boolean {
    return this.readyAsyncs.length > 0;
  }

  hasWork(): boolean {
    return this.hasMicrotasks() || this.hasMacrotasks() || this.hasReadyAsyncs();
  }

  dequeueMicrotask(): QueuedTask | undefined {
    return this.microtasks.shift();
  }

  dequeueMacrotask(): QueuedTask | undefined {
    return this.macrotasks.shift();
  }

  dequeueReadyAsync(): SuspendedAsync | undefined {
    return this.readyAsyncs.shift();
  }

  snapshotMacrotasks(): QueuedTaskSnapshot[] {
    return this.macrotasks.map(t => ({
      label: t.label,
      callback: t.callback.name || 'anonymous',
    }));
  }

  snapshotMicrotasks(): QueuedTaskSnapshot[] {
    const regular = this.microtasks.map(t => ({
      label: t.label,
      callback: t.callback.name || 'anonymous',
    }));
    const asyncs = this.readyAsyncs.map(t => ({
      label: t.label,
      callback: 'async resume',
    }));
    return [...regular, ...asyncs];
  }

  reset(): void {
    this.macrotasks = [];
    this.microtasks = [];
    this.readyAsyncs = [];
    this.pendingAsyncs = new Map();
    this._phase = 'executing';
  }
}
