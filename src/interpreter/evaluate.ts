import type * as acorn from 'acorn';
import { Environment } from './Environment';
import { ExecutionContext } from './ExecutionContext';
import type { EventLoop } from './EventLoop';
import type { RuntimeValue, RuntimeFunction, RuntimeObject, RuntimeArray, RuntimePromise, StepEvent } from './types';

// Sentinel for control flow signals
const RETURN = Symbol('RETURN');
const BREAK = Symbol('BREAK');
const CONTINUE = Symbol('CONTINUE');
const THROW = Symbol('THROW');
interface ReturnSignal { [RETURN]: true; value: RuntimeValue }
interface BreakSignal { [BREAK]: true }
interface ContinueSignal { [CONTINUE]: true }
interface ThrowSignal { [THROW]: true; value: RuntimeValue }
type Signal = ReturnSignal | BreakSignal | ContinueSignal | ThrowSignal;

function isReturn(v: unknown): v is ReturnSignal {
  return typeof v === 'object' && v !== null && RETURN in v;
}
function isBreak(v: unknown): v is BreakSignal {
  return typeof v === 'object' && v !== null && BREAK in v;
}
function isContinue(v: unknown): v is ContinueSignal {
  return typeof v === 'object' && v !== null && CONTINUE in v;
}
function isThrow(v: unknown): v is ThrowSignal {
  return typeof v === 'object' && v !== null && THROW in v;
}

function isRuntimeFunction(v: RuntimeValue): v is RuntimeFunction {
  return typeof v === 'object' && v !== null && '__type' in v && v.__type === 'function';
}

function isRuntimePromise(v: RuntimeValue): v is RuntimePromise {
  return typeof v === 'object' && v !== null && '__type' in v && v.__type === 'promise';
}

export { isReturn, isThrow, isRuntimePromise };

type Node = acorn.AnyNode;

export interface EvalContext {
  callStack: ExecutionContext[];
  globalEnv: Environment;
  consoleOutput: string[];
  builtins: Map<string, (...args: RuntimeValue[]) => RuntimeValue>;
  eventLoop: EventLoop;
  stepCount: number;
  maxSteps: number;
}

function line(node: acorn.Node): number {
  return (node as acorn.Node & { loc?: acorn.SourceLocation }).loc?.start.line ?? 0;
}

function step(type: string, node: acorn.Node, description: string): StepEvent {
  return { type, line: line(node), description, node };
}

/** Main generator: evaluates a node, yields StepEvents */
export function* evaluate(
  node: Node,
  ctx: EvalContext,
): Generator<StepEvent, RuntimeValue | Signal, unknown> {
  ctx.stepCount++;
  if (ctx.stepCount > ctx.maxSteps) {
    throw new Error('Maximum step count exceeded (possible infinite loop)');
  }

  switch (node.type) {
    case 'Program': {
      const n = node as acorn.Program;
      let result: RuntimeValue = undefined;
      for (const stmt of n.body) {
        result = yield* evaluate(stmt as Node, ctx);
        if (isReturn(result)) return result;
        if (isThrow(result)) {
          throw new Error(`Uncaught ${formatValue(result.value)}`);
        }
      }
      return result;
    }

    case 'ExpressionStatement': {
      const n = node as acorn.ExpressionStatement;
      return yield* evaluate(n.expression as Node, ctx);
    }

    case 'BlockStatement': {
      const n = node as acorn.BlockStatement;
      const currentCtx = ctx.callStack[ctx.callStack.length - 1];
      const blockEnv = new Environment(currentCtx.env, 'Block');
      const saved = currentCtx.env;
      (currentCtx as { env: Environment }).env = blockEnv;
      let result: RuntimeValue | Signal = undefined;
      for (const stmt of n.body) {
        result = yield* evaluate(stmt as Node, ctx);
        if (isReturn(result) || isBreak(result) || isContinue(result) || isThrow(result)) {
          (currentCtx as { env: Environment }).env = saved;
          return result;
        }
      }
      (currentCtx as { env: Environment }).env = saved;
      return result as RuntimeValue;
    }

    case 'VariableDeclaration': {
      const n = node as acorn.VariableDeclaration;
      yield step('VariableDeclaration', node, `Declare ${n.kind}`);
      const env = ctx.callStack[ctx.callStack.length - 1].env;
      for (const decl of n.declarations) {
        const d = decl as acorn.VariableDeclarator;
        const name = (d.id as acorn.Identifier).name;
        const value = d.init ? yield* evaluate(d.init as Node, ctx) : undefined;
        if (isReturn(value) || isThrow(value)) return value;
        env.define(name, value as RuntimeValue);
      }
      return undefined;
    }

    case 'FunctionDeclaration': {
      const n = node as acorn.FunctionDeclaration;
      const env = ctx.callStack[ctx.callStack.length - 1].env;
      const funcName = n.id?.name ?? 'anonymous';
      const isAsync = (n as unknown as { async: boolean }).async === true;
      yield step('FunctionDeclaration', node, `Declare ${isAsync ? 'async ' : ''}function ${funcName}`);
      const fn: RuntimeFunction = {
        __type: 'function',
        name: funcName,
        params: n.params,
        body: n.body,
        closure: env,
        isArrow: false,
        isAsync,
      };
      env.define(funcName, fn);
      return undefined;
    }

    case 'ReturnStatement': {
      const n = node as acorn.ReturnStatement;
      yield step('ReturnStatement', node, 'Return');
      const value = n.argument ? yield* evaluate(n.argument as Node, ctx) : undefined;
      if (isReturn(value) || isThrow(value)) return value;
      return { [RETURN]: true as const, value: value as RuntimeValue };
    }

    case 'IfStatement': {
      const n = node as acorn.IfStatement;
      yield step('IfStatement', node, 'If condition');
      const test = yield* evaluate(n.test as Node, ctx);
      if (isReturn(test) || isThrow(test)) return test;
      if (test) {
        return yield* evaluate(n.consequent as Node, ctx);
      } else if (n.alternate) {
        return yield* evaluate(n.alternate as Node, ctx);
      }
      return undefined;
    }

    case 'WhileStatement': {
      const n = node as acorn.WhileStatement;
      while (true) {
        yield step('WhileStatement', node, 'While condition');
        const test = yield* evaluate(n.test as Node, ctx);
        if (isReturn(test) || isThrow(test)) return test;
        if (!test) break;
        const body = yield* evaluate(n.body as Node, ctx);
        if (isReturn(body) || isThrow(body)) return body;
        if (isBreak(body)) break;
        if (isContinue(body)) continue;
      }
      return undefined;
    }

    case 'ForStatement': {
      const n = node as acorn.ForStatement;
      if (n.init) {
        const initRes = yield* evaluate(n.init as Node, ctx);
        if (isReturn(initRes) || isThrow(initRes)) return initRes;
      }
      while (true) {
        if (n.test) {
          yield step('ForStatement', node, 'For condition');
          const test = yield* evaluate(n.test as Node, ctx);
          if (isReturn(test) || isThrow(test)) return test;
          if (!test) break;
        }
        const body = yield* evaluate(n.body as Node, ctx);
        if (isReturn(body) || isThrow(body)) return body;
        if (isBreak(body)) break;
        if (isContinue(body)) {
          if (n.update) {
            const upd = yield* evaluate(n.update as Node, ctx);
            if (isReturn(upd) || isThrow(upd)) return upd;
          }
          continue;
        }
        if (n.update) {
          const upd = yield* evaluate(n.update as Node, ctx);
          if (isReturn(upd) || isThrow(upd)) return upd;
        }
      }
      return undefined;
    }

    case 'BreakStatement': {
      return { [BREAK]: true as const };
    }

    case 'ContinueStatement': {
      return { [CONTINUE]: true as const };
    }

    case 'AssignmentExpression': {
      const n = node as acorn.AssignmentExpression;
      yield step('AssignmentExpression', node, 'Assignment');
      const env = ctx.callStack[ctx.callStack.length - 1].env;

      if (n.left.type === 'Identifier') {
        const right = yield* evaluate(n.right as Node, ctx);
        if (isReturn(right) || isThrow(right)) return right;
        let newValue = right as RuntimeValue;
        if (n.operator !== '=') {
          const current = env.get((n.left as acorn.Identifier).name) as number;
          newValue = applyCompoundOp(n.operator, current, right as number);
        }
        env.set((n.left as acorn.Identifier).name, newValue);
        return newValue;
      }

      if (n.left.type === 'MemberExpression') {
        const memb = n.left as acorn.MemberExpression;
        const obj = yield* evaluate(memb.object as Node, ctx);
        if (isReturn(obj) || isThrow(obj)) return obj;
        const prop = memb.computed
          ? yield* evaluate(memb.property as Node, ctx)
          : (memb.property as acorn.Identifier).name;
        if (isReturn(prop) || isThrow(prop)) return prop;
        const right = yield* evaluate(n.right as Node, ctx);
        if (isReturn(right) || isThrow(right)) return right;
        setProperty(obj as RuntimeValue, prop as string | number, right as RuntimeValue);
        return right as RuntimeValue;
      }

      return undefined;
    }

    case 'UpdateExpression': {
      const n = node as acorn.UpdateExpression;
      const env = ctx.callStack[ctx.callStack.length - 1].env;
      const name = (n.argument as acorn.Identifier).name;
      const old = env.get(name) as number;
      const newVal = n.operator === '++' ? old + 1 : old - 1;
      env.set(name, newVal);
      return n.prefix ? newVal : old;
    }

    case 'CallExpression': {
      const n = node as acorn.CallExpression;
      yield step('CallExpression:enter', node, 'Call function');

      // Check for builtin member calls like console.log, Promise.resolve
      if (n.callee.type === 'MemberExpression') {
        const builtinKey = getCalleeKey(n.callee as acorn.MemberExpression);
        if (builtinKey && ctx.builtins.has(builtinKey)) {
          const args: RuntimeValue[] = [];
          for (const arg of n.arguments) {
            const val = yield* evaluate(arg as Node, ctx);
            if (isReturn(val) || isThrow(val)) return val;
            args.push(val as RuntimeValue);
          }
          const result = ctx.builtins.get(builtinKey)!(...args);
          yield step('CallExpression:exit', node, `Return from ${builtinKey}`);
          return result;
        }
      }

      let fn: RuntimeValue;
      let thisVal: RuntimeValue = undefined;

      // obj.method() → this = obj
      if (n.callee.type === 'MemberExpression') {
        const memb = n.callee as acorn.MemberExpression;
        thisVal = yield* evaluate(memb.object as Node, ctx) as RuntimeValue;
        if (isReturn(thisVal) || isThrow(thisVal)) return thisVal;
        const prop = memb.computed
          ? yield* evaluate(memb.property as Node, ctx)
          : (memb.property as acorn.Identifier).name;
        if (isReturn(prop) || isThrow(prop)) return prop;

        // Handle promise.then(cb)
        if (isRuntimePromise(thisVal) && prop === 'then') {
          const args: RuntimeValue[] = [];
          for (const arg of n.arguments) {
            const val = yield* evaluate(arg as Node, ctx);
            if (isReturn(val) || isThrow(val)) return val;
            args.push(val as RuntimeValue);
          }
          const callback = args[0];
          const newPromise: RuntimePromise = {
            __type: 'promise',
            state: 'pending',
            value: undefined,
            thenCallbacks: [],
          };
          if (isRuntimeFunction(callback)) {
            if (thisVal.state === 'fulfilled') {
              // Already resolved — schedule microtask immediately
              ctx.eventLoop.addMicrotask(
                `Promise.then`,
                wrapThenCallback(callback, thisVal.value, newPromise),
              );
            } else {
              // Pending — store for later
              thisVal.thenCallbacks.push(
                wrapThenCallback(callback, undefined, newPromise),
              );
            }
          }
          yield step('CallExpression:exit', node, 'Return from .then()');
          return newPromise;
        }

        // Handle promise.catch(cb) — sugar for .then(undefined, cb)
        if (isRuntimePromise(thisVal) && prop === 'catch') {
          const args: RuntimeValue[] = [];
          for (const arg of n.arguments) {
            const val = yield* evaluate(arg as Node, ctx);
            if (isReturn(val) || isThrow(val)) return val;
            args.push(val as RuntimeValue);
          }
          const callback = args[0];
          const newPromise: RuntimePromise = {
            __type: 'promise',
            state: 'pending',
            value: undefined,
            thenCallbacks: [],
          };
          if (isRuntimeFunction(callback) && thisVal.state === 'rejected') {
            ctx.eventLoop.addMicrotask(
              `Promise.catch`,
              wrapThenCallback(callback, thisVal.value, newPromise),
            );
          }
          yield step('CallExpression:exit', node, 'Return from .catch()');
          return newPromise;
        }

        // Handle fn.call(), fn.apply(), fn.bind()
        if (isRuntimeFunction(thisVal) && (prop === 'call' || prop === 'apply' || prop === 'bind')) {
          const args: RuntimeValue[] = [];
          for (const arg of n.arguments) {
            const val = yield* evaluate(arg as Node, ctx);
            if (isReturn(val) || isThrow(val)) return val;
            args.push(val as RuntimeValue);
          }

          if (prop === 'call') {
            const callThis = args[0] ?? undefined;
            const callArgs = args.slice(1);
            const result = yield* callFunction(thisVal, callThis, callArgs, ctx, node);
            return result;
          }

          if (prop === 'apply') {
            const applyThis = args[0] ?? undefined;
            const argArray = args[1];
            const applyArgs: RuntimeValue[] = [];
            if (typeof argArray === 'object' && argArray !== null && '__type' in argArray && argArray.__type === 'array') {
              applyArgs.push(...argArray.elements);
            }
            const result = yield* callFunction(thisVal, applyThis, applyArgs, ctx, node);
            return result;
          }

          // bind — return new function with bound this and partial args
          if (prop === 'bind') {
            const boundThis = args[0] ?? undefined;
            const boundArgs = args.slice(1);
            const bound: RuntimeFunction = {
              __type: 'function',
              name: `bound ${thisVal.name}`,
              params: thisVal.params.slice(boundArgs.length),
              body: thisVal.body,
              closure: thisVal.closure,
              isArrow: false,
              thisBinding: boundThis,
              _boundArgs: boundArgs,
            } as RuntimeFunction & { _boundArgs: RuntimeValue[] };
            yield step('CallExpression:exit', node, `Return from ${thisVal.name}.bind()`);
            return bound;
          }
        }

        fn = getProperty(thisVal, prop as string | number);
      } else {
        fn = yield* evaluate(n.callee as Node, ctx) as RuntimeValue;
        if (isReturn(fn) || isThrow(fn)) return fn;
      }

      // Evaluate arguments
      const args: RuntimeValue[] = [];
      for (const arg of n.arguments) {
        const val = yield* evaluate(arg as Node, ctx);
        if (isReturn(val) || isThrow(val)) return val;
        args.push(val as RuntimeValue);
      }

      // Check builtins (simple identifiers like setTimeout)
      if (typeof fn === 'string' && ctx.builtins.has(fn)) {
        const result = ctx.builtins.get(fn)!(...args);
        yield step('CallExpression:exit', node, 'Return from builtin');
        return result;
      }

      // Check runtime function
      if (isRuntimeFunction(fn)) {
        // Handle bound functions — prepend bound args, use bound this
        const boundFn = fn as RuntimeFunction & { _boundArgs?: RuntimeValue[] };
        const effectiveThis = boundFn._boundArgs !== undefined
          ? fn.thisBinding
          : (fn.isArrow ? fn.thisBinding : thisVal);
        const effectiveArgs = boundFn._boundArgs
          ? [...boundFn._boundArgs, ...args]
          : args;

        if (fn.isAsync) {
          const result = yield* callAsyncFunction(fn, effectiveThis, effectiveArgs, ctx, node);
          return result;
        }

        const result = yield* callFunction(fn, effectiveThis, effectiveArgs, ctx, node);
        return result;
      }

      throw new TypeError(`${formatValue(fn)} is not a function`);
    }

    case 'NewExpression': {
      const n = node as acorn.NewExpression;
      yield step('NewExpression:enter', node, 'new constructor');

      const fn = yield* evaluate(n.callee as Node, ctx) as RuntimeValue;
      if (isReturn(fn) || isThrow(fn)) return fn;

      const args: RuntimeValue[] = [];
      for (const arg of n.arguments) {
        const val = yield* evaluate(arg as Node, ctx);
        if (isReturn(val) || isThrow(val)) return val;
        args.push(val as RuntimeValue);
      }

      if (!isRuntimeFunction(fn)) {
        throw new TypeError(`${formatValue(fn)} is not a constructor`);
      }

      // Create new object for 'this'
      const newObj: RuntimeObject = { __type: 'object', properties: new Map() };

      const execCtx = new ExecutionContext(
        `new ${fn.name}`,
        newObj,
        args,
        fn.closure,
        `new ${fn.name}()`,
      );

      for (let i = 0; i < fn.params.length; i++) {
        const param = fn.params[i] as acorn.Identifier;
        execCtx.env.define(param.name, args[i] ?? undefined);
      }

      ctx.callStack.push(execCtx);
      const result = yield* evaluate(fn.body as Node, ctx);
      ctx.callStack.pop();

      yield step('NewExpression:exit', node, `Return from new ${fn.name}`);

      // If constructor returned an object, use that; otherwise use newObj
      if (isReturn(result)) {
        const retVal = result.value;
        if (typeof retVal === 'object' && retVal !== null && '__type' in retVal && retVal.__type === 'object') {
          return retVal;
        }
        return newObj;
      }
      return newObj;
    }

    case 'ArrowFunctionExpression': {
      const n = node as acorn.ArrowFunctionExpression;
      const env = ctx.callStack[ctx.callStack.length - 1].env;
      const currentCtx = ctx.callStack[ctx.callStack.length - 1];
      const fn: RuntimeFunction = {
        __type: 'function',
        name: 'arrow',
        params: n.params,
        body: n.body as acorn.Statement,
        closure: env,
        isArrow: true,
        isAsync: (n as unknown as { async: boolean }).async === true,
        thisBinding: currentCtx.thisBinding,
      };
      return fn;
    }

    case 'FunctionExpression': {
      const n = node as acorn.FunctionExpression;
      const env = ctx.callStack[ctx.callStack.length - 1].env;
      const fn: RuntimeFunction = {
        __type: 'function',
        name: n.id?.name ?? 'anonymous',
        params: n.params,
        body: n.body,
        closure: env,
        isArrow: false,
        isAsync: (n as unknown as { async: boolean }).async === true,
      };
      return fn;
    }

    // ---- Expressions ----

    case 'Identifier': {
      const n = node as acorn.Identifier;
      const env = ctx.callStack[ctx.callStack.length - 1].env;
      // Handle special identifiers
      if (n.name === 'undefined') return undefined;
      if (n.name === 'null') return null;
      if (n.name === 'true') return true;
      if (n.name === 'false') return false;
      // Check builtins first
      if (ctx.builtins.has(n.name)) return n.name;
      // Promise is a special global object — return a sentinel so MemberExpression
      // resolves Promise.resolve / Promise.reject to builtin keys
      if (n.name === 'Promise') return n.name;
      return env.get(n.name);
    }

    case 'Literal': {
      const n = node as acorn.Literal;
      return n.value as RuntimeValue;
    }

    case 'BinaryExpression': {
      const n = node as acorn.BinaryExpression;
      const left = yield* evaluate(n.left as Node, ctx);
      if (isReturn(left) || isThrow(left)) return left;
      const right = yield* evaluate(n.right as Node, ctx);
      if (isReturn(right) || isThrow(right)) return right;
      return applyBinaryOp(n.operator, left as RuntimeValue, right as RuntimeValue);
    }

    case 'LogicalExpression': {
      const n = node as acorn.LogicalExpression;
      const left = yield* evaluate(n.left as Node, ctx);
      if (isReturn(left) || isThrow(left)) return left;
      if (n.operator === '&&') {
        if (!left) return left as RuntimeValue;
        return yield* evaluate(n.right as Node, ctx);
      }
      if (n.operator === '||') {
        if (left) return left as RuntimeValue;
        return yield* evaluate(n.right as Node, ctx);
      }
      // nullish coalescing
      if (left !== null && left !== undefined) return left as RuntimeValue;
      return yield* evaluate(n.right as Node, ctx);
    }

    case 'UnaryExpression': {
      const n = node as acorn.UnaryExpression;
      const arg = yield* evaluate(n.argument as Node, ctx);
      if (isReturn(arg) || isThrow(arg)) return arg;
      return applyUnaryOp(n.operator, arg as RuntimeValue);
    }

    case 'ConditionalExpression': {
      const n = node as acorn.ConditionalExpression;
      const test = yield* evaluate(n.test as Node, ctx);
      if (isReturn(test) || isThrow(test)) return test;
      return test
        ? yield* evaluate(n.consequent as Node, ctx)
        : yield* evaluate(n.alternate as Node, ctx);
    }

    case 'MemberExpression': {
      const n = node as acorn.MemberExpression;
      const obj = yield* evaluate(n.object as Node, ctx);
      if (isReturn(obj) || isThrow(obj)) return obj;
      const prop = n.computed
        ? yield* evaluate(n.property as Node, ctx)
        : (n.property as acorn.Identifier).name;
      if (isReturn(prop) || isThrow(prop)) return prop;
      return getProperty(obj as RuntimeValue, prop as string | number);
    }

    case 'ObjectExpression': {
      const n = node as acorn.ObjectExpression;
      const obj: RuntimeObject = { __type: 'object', properties: new Map() };
      for (const prop of n.properties) {
        if (prop.type === 'Property') {
          const p = prop as acorn.Property;
          const key = p.computed
            ? String(yield* evaluate(p.key as Node, ctx))
            : (p.key as acorn.Identifier).name ?? String((p.key as acorn.Literal).value);
          const val = yield* evaluate(p.value as Node, ctx);
          if (isReturn(val) || isThrow(val)) return val;
          obj.properties.set(key, val as RuntimeValue);
        }
      }
      return obj;
    }

    case 'ArrayExpression': {
      const n = node as acorn.ArrayExpression;
      const arr: RuntimeArray = { __type: 'array', elements: [] };
      for (const el of n.elements) {
        if (el) {
          const val = yield* evaluate(el as Node, ctx);
          if (isReturn(val) || isThrow(val)) return val;
          arr.elements.push(val as RuntimeValue);
        } else {
          arr.elements.push(undefined);
        }
      }
      return arr;
    }

    case 'TemplateLiteral': {
      const n = node as acorn.TemplateLiteral;
      let result = '';
      for (let i = 0; i < n.quasis.length; i++) {
        result += n.quasis[i].value.cooked ?? '';
        if (i < n.expressions.length) {
          const val = yield* evaluate(n.expressions[i] as Node, ctx);
          if (isReturn(val) || isThrow(val)) return val;
          result += formatValue(val as RuntimeValue);
        }
      }
      return result;
    }

    case 'SequenceExpression': {
      const n = node as acorn.SequenceExpression;
      let result: RuntimeValue = undefined;
      for (const expr of n.expressions) {
        const val = yield* evaluate(expr as Node, ctx);
        if (isReturn(val) || isThrow(val)) return val;
        result = val as RuntimeValue;
      }
      return result;
    }

    case 'ThisExpression': {
      const currentCtx = ctx.callStack[ctx.callStack.length - 1];
      return currentCtx.thisBinding;
    }

    case 'ThrowStatement': {
      const n = node as acorn.ThrowStatement;
      yield step('ThrowStatement', node, 'Throw');
      const value = yield* evaluate(n.argument as Node, ctx);
      if (isReturn(value) || isThrow(value)) return value;
      return { [THROW]: true as const, value: value as RuntimeValue };
    }

    case 'TryStatement': {
      const n = node as acorn.TryStatement;
      yield step('TryStatement', node, 'Try block');

      const result = yield* evaluate(n.block as Node, ctx);

      // If throw signal was raised and we have a catch clause, handle it
      if (isThrow(result) && n.handler) {
        yield step('TryStatement', node, 'Catch block');
        const catchClause = n.handler as acorn.CatchClause;
        const currentCtx = ctx.callStack[ctx.callStack.length - 1];
        const catchEnv = new Environment(currentCtx.env, 'Catch');
        const saved = currentCtx.env;
        (currentCtx as { env: Environment }).env = catchEnv;

        // Bind error variable
        if (catchClause.param) {
          const paramName = (catchClause.param as acorn.Identifier).name;
          catchEnv.define(paramName, result.value);
        }

        const catchResult = yield* evaluate(catchClause.body as Node, ctx);
        (currentCtx as { env: Environment }).env = saved;

        // Run finalizer if present
        if (n.finalizer) {
          yield step('TryStatement', node, 'Finally block');
          yield* evaluate(n.finalizer as Node, ctx);
        }

        if (isReturn(catchResult)) return catchResult;
        return catchResult as RuntimeValue;
      }

      // If throw signal was raised with no catch — propagate after finally
      if (isThrow(result)) {
        if (n.finalizer) {
          yield step('TryStatement', node, 'Finally block');
          yield* evaluate(n.finalizer as Node, ctx);
        }
        return result; // propagate throw
      }

      // No error — run finally if present
      if (n.finalizer) {
        yield step('TryStatement', node, 'Finally block');
        yield* evaluate(n.finalizer as Node, ctx);
      }

      if (isReturn(result)) return result;
      return result as RuntimeValue;
    }

    case 'AwaitExpression': {
      const n = node as acorn.Node & { argument: acorn.Node };
      yield step('AwaitExpression', node, 'await');
      const value = yield* evaluate(n.argument as Node, ctx);
      if (isReturn(value) || isThrow(value)) return value;

      const awaitedValue = value as RuntimeValue;

      // Yield suspend event — callAsyncFunction will intercept this.
      // When resumed via .next(resolvedValue), the yield expression returns that value.
      const awaitEvent = step('await:suspend', node, 'Suspend at await');
      (awaitEvent as StepEvent & { _awaitedValue: RuntimeValue })._awaitedValue = awaitedValue;
      const resumeValue = yield awaitEvent;

      return resumeValue as RuntimeValue;
    }

    case 'EmptyStatement':
      return undefined;

    default: {
      // Graceful handling of unsupported syntax
      const unsupported = node.type;
      ctx.callStack[ctx.callStack.length - 1]?.env;
      throw new Error(`Unsupported syntax: ${unsupported}. This construct is not yet supported by the visualizer.`);
    }
  }
}

// ---- Call helper ----

/** Invoke a RuntimeFunction with given this and args, manage call stack */
function* callFunction(
  fn: RuntimeFunction,
  thisVal: RuntimeValue,
  args: RuntimeValue[],
  ctx: EvalContext,
  node: acorn.Node,
): Generator<StepEvent, RuntimeValue, unknown> {
  const fnThis = fn.isArrow ? fn.thisBinding : thisVal;

  const execCtx = new ExecutionContext(
    fn.name,
    fnThis,
    args,
    fn.closure,
    `${fn.name}()`,
  );

  for (let i = 0; i < fn.params.length; i++) {
    const param = fn.params[i] as acorn.Identifier;
    execCtx.env.define(param.name, args[i] ?? undefined);
  }

  ctx.callStack.push(execCtx);
  const result = yield* evaluate(fn.body as acorn.AnyNode, ctx);
  ctx.callStack.pop();

  // Propagate throw signals up
  if (isThrow(result)) return result;

  yield step('CallExpression:exit', node, `Return from ${fn.name}`);
  if (isReturn(result)) return result.value;
  return result as RuntimeValue;
}

// ---- Async call helper ----

/**
 * Invoke an async RuntimeFunction. Manually iterates the body generator
 * so we can intercept await:suspend events and save the generator for
 * later resumption by the event loop.
 */
function* callAsyncFunction(
  fn: RuntimeFunction,
  thisVal: RuntimeValue,
  args: RuntimeValue[],
  ctx: EvalContext,
  node: acorn.Node,
): Generator<StepEvent, RuntimeValue, unknown> {
  const fnThis = fn.isArrow ? fn.thisBinding : thisVal;

  const asyncPromise: RuntimePromise = {
    __type: 'promise',
    state: 'pending',
    value: undefined,
    thenCallbacks: [],
  };

  const execCtx = new ExecutionContext(
    fn.name,
    fnThis,
    args,
    fn.closure,
    `async ${fn.name}()`,
  );

  for (let i = 0; i < fn.params.length; i++) {
    const param = fn.params[i] as acorn.Identifier;
    execCtx.env.define(param.name, args[i] ?? undefined);
  }

  ctx.callStack.push(execCtx);

  const bodyGen = evaluate(fn.body as acorn.AnyNode, ctx);
  let genResult = bodyGen.next();

  while (!genResult.done) {
    const event = genResult.value;

    if (event.type === 'await:suspend') {
      // Async function is suspending at an await expression
      const awaitedValue = (event as StepEvent & { _awaitedValue: RuntimeValue })._awaitedValue;
      ctx.callStack.pop();

      const suspended = {
        label: `async ${fn.name}`,
        generator: bodyGen,
        resolvedValue: undefined as RuntimeValue,
        promise: asyncPromise,
        execCtx,
      };

      if (isRuntimePromise(awaitedValue) && awaitedValue.state === 'pending') {
        // Promise not yet resolved — park until it fulfills
        ctx.eventLoop.addPendingAsync(awaitedValue, suspended);
      } else {
        // Already resolved (or not a promise) — schedule as microtask
        suspended.resolvedValue = isRuntimePromise(awaitedValue)
          ? awaitedValue.value
          : awaitedValue;
        ctx.eventLoop.addReadyAsync(suspended);
      }

      yield step('CallExpression:async-suspend', node, `Suspend async ${fn.name}`);
      return asyncPromise;
    }

    // Regular step event — forward to parent
    yield event;
    genResult = bodyGen.next();
  }

  // Body completed (no more awaits)
  ctx.callStack.pop();
  const returnValue = genResult.value;

  if (isThrow(returnValue)) {
    asyncPromise.state = 'rejected';
    asyncPromise.value = returnValue.value;
    yield step('CallExpression:exit', node, `async ${fn.name} rejected`);
    return asyncPromise;
  }

  const result = isReturn(returnValue) ? returnValue.value : returnValue as RuntimeValue;
  ctx.eventLoop.fulfillPromise(asyncPromise, result);
  yield step('CallExpression:exit', node, `Return from async ${fn.name}`);
  return asyncPromise;
}

// ---- Helpers ----

/** Build dotted key from MemberExpression like console.log → "console.log" */
function getCalleeKey(node: acorn.MemberExpression): string | null {
  if (node.computed) return null;
  const prop = (node.property as acorn.Identifier).name;
  if (node.object.type === 'Identifier') {
    return `${(node.object as acorn.Identifier).name}.${prop}`;
  }
  return null;
}

function applyBinaryOp(op: string, left: RuntimeValue, right: RuntimeValue): RuntimeValue {
  const l = left as number;
  const r = right as number;
  switch (op) {
    case '+': return typeof left === 'string' || typeof right === 'string'
      ? `${formatValue(left)}${formatValue(right)}` : l + r;
    case '-': return l - r;
    case '*': return l * r;
    case '/': return l / r;
    case '%': return l % r;
    case '**': return l ** r;
    case '===': return left === right;
    case '!==': return left !== right;
    case '==': return left == right;
    case '!=': return left != right;
    case '<': return l < r;
    case '>': return l > r;
    case '<=': return l <= r;
    case '>=': return l >= r;
    case '&': return l & r;
    case '|': return l | r;
    case '^': return l ^ r;
    case '<<': return l << r;
    case '>>': return l >> r;
    case '>>>': return l >>> r;
    default: throw new Error(`Unsupported operator: ${op}`);
  }
}

function applyUnaryOp(op: string, arg: RuntimeValue): RuntimeValue {
  switch (op) {
    case '-': return -(arg as number);
    case '+': return +(arg as number);
    case '!': return !arg;
    case '~': return ~(arg as number);
    case 'typeof': {
      if (arg === null) return 'object';
      if (typeof arg === 'object' && arg !== null && '__type' in arg) {
        if (arg.__type === 'function') return 'function';
        return 'object';
      }
      return typeof arg;
    }
    case 'void': return undefined;
    default: throw new Error(`Unsupported unary operator: ${op}`);
  }
}

function applyCompoundOp(op: string, left: number, right: number): RuntimeValue {
  switch (op) {
    case '+=': return left + right;
    case '-=': return left - right;
    case '*=': return left * right;
    case '/=': return left / right;
    case '%=': return left % right;
    default: throw new Error(`Unsupported compound operator: ${op}`);
  }
}

function getProperty(obj: RuntimeValue, key: string | number): RuntimeValue {
  if (typeof obj === 'object' && obj !== null && '__type' in obj) {
    if (obj.__type === 'object') {
      return obj.properties.get(String(key));
    }
    if (obj.__type === 'array') {
      if (key === 'length') return obj.elements.length;
      const idx = typeof key === 'number' ? key : parseInt(key as string, 10);
      if (!isNaN(idx)) return obj.elements[idx];
    }
  }
  if (typeof obj === 'string') {
    if (key === 'length') return obj.length;
    const idx = typeof key === 'number' ? key : parseInt(key as string, 10);
    if (!isNaN(idx)) return obj[idx];
  }
  return undefined;
}

function setProperty(obj: RuntimeValue, key: string | number, value: RuntimeValue): void {
  if (typeof obj === 'object' && obj !== null && '__type' in obj) {
    if (obj.__type === 'object') {
      obj.properties.set(String(key), value);
      return;
    }
    if (obj.__type === 'array') {
      const idx = typeof key === 'number' ? key : parseInt(key as string, 10);
      if (!isNaN(idx)) {
        obj.elements[idx] = value;
        return;
      }
    }
  }
}

export function formatValue(v: RuntimeValue): string {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object' && '__type' in v) {
    if (v.__type === 'function') return `[Function: ${v.name}]`;
    if (v.__type === 'array') return `[${v.elements.map(formatValue).join(', ')}]`;
    if (v.__type === 'promise') return `Promise {<${v.state}>}`;
    if (v.__type === 'object') {
      const entries = [...v.properties.entries()]
        .map(([k, val]) => `${k}: ${formatValue(val)}`)
        .join(', ');
      return `{${entries}}`;
    }
  }
  return String(v);
}

/**
 * Wraps a .then() callback into a RuntimeFunction that the event loop can execute.
 * When called, it invokes the original callback with the resolved value and
 * resolves the chained promise with the result.
 */
function wrapThenCallback(
  callback: RuntimeFunction,
  resolvedValue: RuntimeValue,
  chainedPromise: RuntimePromise,
): RuntimeFunction {
  // We create a wrapper function that:
  // 1. Passes resolvedValue to callback body via params
  // 2. On execution, resolves chainedPromise
  // The trick: we store resolvedValue in the closure and chainedPromise ref
  // by creating a synthetic function that the interpreter can execute.
  // We'll use a special marker to handle this in the event loop runner.
  return {
    __type: 'function',
    name: `then:${callback.name || 'anonymous'}`,
    params: callback.params,
    body: callback.body,
    closure: callback.closure,
    isArrow: callback.isArrow,
    thisBinding: callback.thisBinding,
    // Store the resolved value and chained promise for the event loop to use
    _thenResolvedValue: resolvedValue,
    _chainedPromise: chainedPromise,
  } as RuntimeFunction & { _thenResolvedValue: RuntimeValue; _chainedPromise: RuntimePromise };
}
