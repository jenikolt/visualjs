import type * as acorn from 'acorn';

// ---- Runtime values ----

export type RuntimeValue =
  | undefined
  | null
  | boolean
  | number
  | string
  | RuntimeObject
  | RuntimeArray
  | RuntimeFunction
  | RuntimePromise;

export interface RuntimeObject {
  __type: 'object';
  properties: Map<string, RuntimeValue>;
}

export interface RuntimeArray {
  __type: 'array';
  elements: RuntimeValue[];
}

export interface RuntimeFunction {
  __type: 'function';
  name: string;
  params: acorn.Pattern[];
  body: acorn.Statement;
  closure: import('./Environment').Environment;
  isArrow: boolean;
  isAsync?: boolean;
  thisBinding?: RuntimeValue;
}

export type PromiseState = 'pending' | 'fulfilled' | 'rejected';

export interface RuntimePromise {
  __type: 'promise';
  state: PromiseState;
  value: RuntimeValue;
  thenCallbacks: RuntimeFunction[];
}

// ---- Snapshots (serializable, for UI) ----

export interface StackFrameSnapshot {
  name: string;
  args: SerializedValue[];
  thisBinding: SerializedValue;
  scopes: ScopeSnapshot[];
}

export interface ScopeSnapshot {
  label: string;
  variables: Record<string, SerializedValue>;
}

export type SerializedValue =
  | { type: 'undefined' }
  | { type: 'null' }
  | { type: 'boolean'; value: boolean }
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'object'; preview: string }
  | { type: 'array'; preview: string }
  | { type: 'function'; name: string };

export interface QueuedTaskSnapshot {
  label: string;
  callback: string;
}

export type EventLoopPhase =
  | 'executing'
  | 'draining-microtasks'
  | 'picking-macrotask'
  | 'idle';

export interface RuntimeSnapshot {
  callStack: StackFrameSnapshot[];
  macrotaskQueue: QueuedTaskSnapshot[];
  microtaskQueue: QueuedTaskSnapshot[];
  currentLine: number;
  eventLoopPhase: EventLoopPhase;
  consoleOutput: string[];
  finished: boolean;
}

// ---- Step events (yielded by evaluator) ----

export interface StepEvent {
  type: string;
  line: number;
  description: string;
  node: acorn.Node;
}

// ---- Execution context ----

export interface ExecutionContextData {
  name: string;
  thisBinding: RuntimeValue;
  args: RuntimeValue[];
}
