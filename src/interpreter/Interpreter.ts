import * as acorn from 'acorn';
import { Environment } from './Environment';
import { ExecutionContext } from './ExecutionContext';
import { EventLoop } from './EventLoop';
import { evaluate, isReturn, isThrow, isRuntimePromise, type EvalContext } from './evaluate';
import { createBuiltins } from './builtins';
import type { RuntimeSnapshot, StepEvent, RuntimeValue, RuntimeFunction, RuntimePromise } from './types';

const MAX_STEPS = 10000;

export class Interpreter {
  private ast: acorn.Program | null = null;
  private stepper: Generator<StepEvent, RuntimeValue, unknown> | null = null;
  private evalCtx: EvalContext | null = null;
  private eventLoop: EventLoop = new EventLoop();
  private lastEvent: StepEvent | null = null;
  private finished = false;
  private source = '';
  /** After main script done, we switch to event loop processing mode */
  private mainScriptDone = false;
  /** Current task callback being executed in event loop */
  private currentTaskStepper: Generator<StepEvent, unknown, unknown> | null = null;
  /** The callback that started the current task stepper (for chained promise resolution) */
  private currentTaskCallback: RuntimeFunction | null = null;
  /** Metadata for async function being resumed via event loop */
  private currentAsyncMeta: { promise: RuntimePromise; execCtx: ExecutionContext } | null = null;
  /** Value to pass to .next() when resuming an async generator */
  private asyncResumeValue: RuntimeValue = undefined;

  parse(source: string): void {
    this.source = source;
    this.ast = acorn.parse(source, {
      ecmaVersion: 2020,
      sourceType: 'script',
      locations: true,
    });
    this.reset();
  }

  reset(): void {
    if (!this.ast) return;

    const consoleOutput: string[] = [];
    const globalEnv = new Environment(null, 'Global');
    const globalCtx = new ExecutionContext('global', undefined, [], globalEnv, 'Global');

    this.eventLoop = new EventLoop();
    const builtins = createBuiltins(consoleOutput, this.eventLoop);

    this.evalCtx = {
      callStack: [globalCtx],
      globalEnv,
      consoleOutput,
      builtins,
      eventLoop: this.eventLoop,
      stepCount: 0,
      maxSteps: MAX_STEPS,
    };

    this.stepper = evaluate(this.ast as acorn.AnyNode, this.evalCtx);
    this.lastEvent = null;
    this.finished = false;
    this.mainScriptDone = false;
    this.currentTaskStepper = null;
    this.currentTaskCallback = null;
    this.currentAsyncMeta = null;
    this.asyncResumeValue = undefined;
  }

  step(): RuntimeSnapshot {
    if (!this.stepper || !this.evalCtx || this.finished) {
      return this.snapshot();
    }

    try {
      if (!this.mainScriptDone) {
        // Still executing main script
        const result = this.stepper.next();
        if (result.done) {
          this.mainScriptDone = true;
          // Don't mark finished yet — event loop may have work
          if (!this.eventLoop.hasWork()) {
            this.finished = true;
            this.eventLoop.setPhase('idle');
          }
        } else {
          this.lastEvent = result.value;
        }
      } else {
        // Event loop processing
        this.stepEventLoop();
      }
    } catch (err) {
      this.finished = true;
      this.evalCtx.consoleOutput.push(
        `[Error] ${err instanceof Error ? err.message : String(err)}`
      );
    }

    return this.snapshot();
  }

  private stepEventLoop(): void {
    if (!this.evalCtx) return;

    // If we're currently executing a task callback or async body, continue it
    if (this.currentTaskStepper) {
      const resumeVal = this.asyncResumeValue;
      this.asyncResumeValue = undefined;
      const result = this.currentTaskStepper.next(resumeVal);

      if (result.done) {
        const returnValue = result.value;
        this.currentTaskStepper = null;

        // Pop the execution context for this callback
        if (this.evalCtx.callStack.length > 1) {
          this.evalCtx.callStack.pop();
        }

        // If this was an async function resumption, fulfill its promise
        if (this.currentAsyncMeta) {
          const value = isReturn(returnValue)
            ? (returnValue as { value: RuntimeValue }).value
            : returnValue as RuntimeValue;
          this.eventLoop.fulfillPromise(this.currentAsyncMeta.promise, value);
          this.currentAsyncMeta = null;
        }

        // If this was a .then callback, resolve the chained promise
        if (this.currentTaskCallback) {
          const fn = this.currentTaskCallback as RuntimeFunction & {
            _chainedPromise?: RuntimePromise;
          };
          if (fn._chainedPromise) {
            const value = isReturn(returnValue)
              ? (returnValue as { value: RuntimeValue }).value
              : returnValue as RuntimeValue;
            this.eventLoop.fulfillPromise(fn._chainedPromise, value);
          }
          this.currentTaskCallback = null;
        }

        // After callback completes, continue draining or pick next
      } else {
        const event = result.value as StepEvent;

        // Check if the async function hit another await
        if (event.type === 'await:suspend' && this.currentAsyncMeta) {
          const awaitedValue = (event as StepEvent & { _awaitedValue: RuntimeValue })._awaitedValue;

          if (this.evalCtx.callStack.length > 1) {
            this.evalCtx.callStack.pop();
          }

          const meta = this.currentAsyncMeta;
          const suspended = {
            label: 'async resume',
            generator: this.currentTaskStepper!,
            resolvedValue: undefined as RuntimeValue,
            promise: meta.promise,
            execCtx: meta.execCtx,
          };

          if (isRuntimePromise(awaitedValue) && awaitedValue.state === 'pending') {
            this.eventLoop.addPendingAsync(awaitedValue, suspended);
          } else {
            suspended.resolvedValue = isRuntimePromise(awaitedValue)
              ? awaitedValue.value
              : awaitedValue;
            this.eventLoop.addReadyAsync(suspended);
          }

          this.currentTaskStepper = null;
          this.currentAsyncMeta = null;
          this.lastEvent = {
            type: 'EventLoop:async-suspend',
            line: event.line,
            description: 'Suspend at await',
            node: event.node,
          };
          return;
        }

        this.lastEvent = event;
        return;
      }
    }

    // Phase: drain microtasks
    if (this.eventLoop.hasMicrotasks()) {
      this.eventLoop.setPhase('draining-microtasks');
      const task = this.eventLoop.dequeueMicrotask()!;
      this.executeTask(task.callback, task.label);
      this.lastEvent = {
        type: 'EventLoop:microtask',
        line: 0,
        description: `Execute microtask: ${task.label}`,
        node: this.ast! as unknown as acorn.Node,
      };
      return;
    }

    // Phase: resume ready async functions (microtask priority)
    if (this.eventLoop.hasReadyAsyncs()) {
      this.eventLoop.setPhase('draining-microtasks');
      const suspended = this.eventLoop.dequeueReadyAsync()!;

      // Push execution context back onto call stack
      this.evalCtx.callStack.push(suspended.execCtx);

      // Set as current stepper — next step() will call .next(resolvedValue)
      this.currentTaskStepper = suspended.generator;
      this.currentAsyncMeta = {
        promise: suspended.promise,
        execCtx: suspended.execCtx,
      };
      this.asyncResumeValue = suspended.resolvedValue;

      this.lastEvent = {
        type: 'EventLoop:async-resume',
        line: 0,
        description: `Resume ${suspended.label}`,
        node: this.ast! as unknown as acorn.Node,
      };
      return;
    }

    // Phase: pick macrotask
    if (this.eventLoop.hasMacrotasks()) {
      this.eventLoop.setPhase('picking-macrotask');
      const task = this.eventLoop.dequeueMacrotask()!;
      this.executeTask(task.callback, task.label);
      this.lastEvent = {
        type: 'EventLoop:macrotask',
        line: 0,
        description: `Execute macrotask: ${task.label}`,
        node: this.ast! as unknown as acorn.Node,
      };
      return;
    }

    // Nothing left
    this.eventLoop.setPhase('idle');
    this.finished = true;
  }

  private executeTask(callback: RuntimeFunction, label: string): void {
    if (!this.evalCtx) return;

    const fn = callback as RuntimeFunction & {
      _thenResolvedValue?: RuntimeValue;
      _chainedPromise?: RuntimePromise;
    };

    // Save callback reference for chained promise resolution on completion
    this.currentTaskCallback = callback;

    // Create execution context for this callback
    const args: RuntimeValue[] = [];
    if (fn._thenResolvedValue !== undefined) {
      args.push(fn._thenResolvedValue);
    }

    const execCtx = new ExecutionContext(
      label,
      fn.isArrow ? fn.thisBinding : undefined,
      args,
      fn.closure,
      `${label}`,
    );

    // Bind params
    for (let i = 0; i < fn.params.length; i++) {
      const param = fn.params[i] as acorn.Identifier;
      execCtx.env.define(param.name, args[i] ?? undefined);
    }

    this.evalCtx.callStack.push(execCtx);

    // Create a generator to step through this callback's body
    this.currentTaskStepper = evaluate(fn.body as acorn.AnyNode, this.evalCtx);
  }

  snapshot(): RuntimeSnapshot {
    if (!this.evalCtx) {
      return {
        callStack: [],
        macrotaskQueue: [],
        microtaskQueue: [],
        currentLine: 0,
        eventLoopPhase: 'idle',
        consoleOutput: [],
        finished: true,
      };
    }

    return {
      callStack: this.evalCtx.callStack.map(ctx => ctx.snapshot()),
      macrotaskQueue: this.eventLoop.snapshotMacrotasks(),
      microtaskQueue: this.eventLoop.snapshotMicrotasks(),
      currentLine: this.lastEvent?.line ?? 0,
      eventLoopPhase: this.eventLoop.phase,
      consoleOutput: [...this.evalCtx.consoleOutput],
      finished: this.finished,
    };
  }

  isFinished(): boolean {
    return this.finished;
  }

  getSource(): string {
    return this.source;
  }
}
