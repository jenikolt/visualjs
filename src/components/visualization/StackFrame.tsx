import type { StackFrameSnapshot } from '../../interpreter';
import { ScopeChain } from './ScopeChain';
import { ThisBinding } from './ThisBinding';

interface Props {
  frame: StackFrameSnapshot;
  isTop: boolean;
  animate?: boolean;
}

export function StackFrame({ frame, isTop, animate }: Props) {
  const args = frame.args.map(a => formatSerialized(a)).join(', ');

  return (
    <div
      className={`rounded border text-xs transition-colors ${
        animate ? 'animate-slide-in-up' : ''
      } ${
        isTop
          ? 'border-blue-400 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 animate-highlight-flash'
          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/50'
      }`}
    >
      <div className="px-2 py-1.5 font-mono font-medium flex items-center gap-2">
        <span className={isTop ? 'text-blue-700 dark:text-blue-300' : 'text-zinc-700 dark:text-zinc-300'}>
          {frame.name}({args})
        </span>
        {isTop && (
          <span className="text-[10px] bg-blue-200 dark:bg-blue-800 text-blue-800 dark:text-blue-200 px-1.5 py-0.5 rounded font-sans">
            running
          </span>
        )}
      </div>

      <div className="px-2 pb-1.5 flex flex-col gap-1">
        <ThisBinding value={frame.thisBinding} />
        <ScopeChain scopes={frame.scopes} />
      </div>
    </div>
  );
}

function formatSerialized(v: { type: string; value?: unknown; name?: string; preview?: string }): string {
  switch (v.type) {
    case 'undefined': return 'undefined';
    case 'null': return 'null';
    case 'boolean': return String(v.value);
    case 'number': return String(v.value);
    case 'string': return `"${v.value}"`;
    case 'function': return `fn ${v.name}`;
    case 'object': return v.preview as string;
    case 'array': return v.preview as string;
    default: return '?';
  }
}
