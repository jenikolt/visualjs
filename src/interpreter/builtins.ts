import type { RuntimeValue, RuntimeFunction, RuntimePromise } from './types';
import type { EventLoop } from './EventLoop';
import { formatValue } from './evaluate';

export function createBuiltins(
  consoleOutput: string[],
  eventLoop: EventLoop,
): Map<string, (...args: RuntimeValue[]) => RuntimeValue> {
  const builtins = new Map<string, (...args: RuntimeValue[]) => RuntimeValue>();

  // ---- Console ----

  builtins.set('console.log', (...args: RuntimeValue[]): RuntimeValue => {
    const line = args.map(formatValue).join(' ');
    consoleOutput.push(line);
    return undefined;
  });

  builtins.set('console.warn', (...args: RuntimeValue[]): RuntimeValue => {
    const line = '[warn] ' + args.map(formatValue).join(' ');
    consoleOutput.push(line);
    return undefined;
  });

  builtins.set('console.error', (...args: RuntimeValue[]): RuntimeValue => {
    const line = '[error] ' + args.map(formatValue).join(' ');
    consoleOutput.push(line);
    return undefined;
  });

  // ---- Timers ----

  builtins.set('setTimeout', (...args: RuntimeValue[]): RuntimeValue => {
    const callback = args[0];
    if (isRuntimeFunction(callback)) {
      const delay = typeof args[1] === 'number' ? args[1] : 0;
      eventLoop.addMacrotask(`setTimeout(${delay}ms)`, callback);
    }
    return undefined;
  });

  // ---- Microtasks ----

  builtins.set('queueMicrotask', (...args: RuntimeValue[]): RuntimeValue => {
    const callback = args[0];
    if (isRuntimeFunction(callback)) {
      eventLoop.addMicrotask('queueMicrotask', callback);
    }
    return undefined;
  });

  // ---- Promise ----

  builtins.set('Promise.resolve', (...args: RuntimeValue[]): RuntimeValue => {
    const value = args[0] ?? undefined;
    const promise: RuntimePromise = {
      __type: 'promise',
      state: 'fulfilled',
      value,
      thenCallbacks: [],
    };
    return promise;
  });

  builtins.set('Promise.reject', (...args: RuntimeValue[]): RuntimeValue => {
    const value = args[0] ?? undefined;
    const promise: RuntimePromise = {
      __type: 'promise',
      state: 'rejected',
      value,
      thenCallbacks: [],
    };
    return promise;
  });

  return builtins;
}

function isRuntimeFunction(v: RuntimeValue): v is RuntimeFunction {
  return typeof v === 'object' && v !== null && '__type' in v && v.__type === 'function';
}
