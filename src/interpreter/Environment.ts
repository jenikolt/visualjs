import type { RuntimeValue, ScopeSnapshot, SerializedValue } from './types';

export class Environment {
  private variables = new Map<string, RuntimeValue>();
  readonly label: string;

  constructor(
    readonly parent: Environment | null = null,
    label?: string,
  ) {
    this.label = label ?? (parent ? 'Block' : 'Global');
  }

  define(name: string, value: RuntimeValue): void {
    this.variables.set(name, value);
  }

  get(name: string): RuntimeValue {
    if (this.variables.has(name)) {
      return this.variables.get(name)!;
    }
    if (this.parent) {
      return this.parent.get(name);
    }
    throw new ReferenceError(`${name} is not defined`);
  }

  set(name: string, value: RuntimeValue): void {
    if (this.variables.has(name)) {
      this.variables.set(name, value);
      return;
    }
    if (this.parent) {
      this.parent.set(name, value);
      return;
    }
    throw new ReferenceError(`${name} is not defined`);
  }

  has(name: string): boolean {
    if (this.variables.has(name)) return true;
    return this.parent ? this.parent.has(name) : false;
  }

  /** Build scope chain snapshots for visualization (innermost first) */
  snapshot(): ScopeSnapshot[] {
    const scopes: ScopeSnapshot[] = [];
    let env: Environment | null = this;
    while (env) {
      const variables: Record<string, SerializedValue> = {};
      for (const [k, v] of env.variables) {
        variables[k] = serializeValue(v);
      }
      scopes.push({ label: env.label, variables });
      env = env.parent;
    }
    return scopes;
  }
}

export function serializeValue(value: RuntimeValue): SerializedValue {
  if (value === undefined) return { type: 'undefined' };
  if (value === null) return { type: 'null' };
  if (typeof value === 'boolean') return { type: 'boolean', value };
  if (typeof value === 'number') return { type: 'number', value };
  if (typeof value === 'string') return { type: 'string', value };
  if (typeof value === 'object' && '__type' in value) {
    if (value.__type === 'function') {
      return { type: 'function', name: value.name || 'anonymous' };
    }
    if (value.__type === 'array') {
      return { type: 'array', preview: `[${value.elements.length} items]` };
    }
    if (value.__type === 'object') {
      return { type: 'object', preview: `{${[...value.properties.keys()].join(', ')}}` };
    }
    if (value.__type === 'promise') {
      return { type: 'object', preview: `Promise {<${value.state}>}` };
    }
  }
  return { type: 'undefined' };
}
