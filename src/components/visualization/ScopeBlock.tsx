import type { ScopeSnapshot, SerializedValue } from '../../interpreter';

interface Props {
  scope: ScopeSnapshot;
  depth: number;
}

export function ScopeBlock({ scope, depth }: Props) {
  const entries = Object.entries(scope.variables);

  return (
    <div
      className="rounded px-1.5 py-1 border border-zinc-100 dark:border-zinc-700/50"
      style={{ marginLeft: `${depth * 8}px` }}
    >
      <div className="text-[10px] text-zinc-400 dark:text-zinc-500 mb-0.5">{scope.label}</div>
      {entries.length === 0 ? (
        <div className="text-[10px] text-zinc-300 dark:text-zinc-600 italic">empty</div>
      ) : (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          {entries.map(([name, val]) => (
            <span key={name} className="font-mono text-[11px]">
              <span className="text-violet-600 dark:text-violet-400">{name}</span>
              <span className="text-zinc-400 dark:text-zinc-500">: </span>
              <span className="text-zinc-700 dark:text-zinc-300">{formatVal(val)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function formatVal(v: SerializedValue): string {
  switch (v.type) {
    case 'undefined': return 'undefined';
    case 'null': return 'null';
    case 'boolean': return String(v.value);
    case 'number': return String(v.value);
    case 'string': return `"${v.value}"`;
    case 'function': return `f ${v.name}()`;
    case 'object': return v.preview;
    case 'array': return v.preview;
    default: return '?';
  }
}
