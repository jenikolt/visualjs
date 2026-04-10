import { Environment, serializeValue } from './Environment';
import type { RuntimeValue, StackFrameSnapshot } from './types';

export class ExecutionContext {
  readonly env: Environment;

  constructor(
    readonly name: string,
    readonly thisBinding: RuntimeValue,
    readonly args: RuntimeValue[],
    parentEnv: Environment,
    label?: string,
  ) {
    this.env = new Environment(parentEnv, label ?? `${name}()`);
  }

  snapshot(): StackFrameSnapshot {
    return {
      name: this.name,
      args: this.args.map(serializeValue),
      thisBinding: serializeValue(this.thisBinding),
      scopes: this.env.snapshot(),
    };
  }
}
