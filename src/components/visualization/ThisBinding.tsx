import type { SerializedValue } from '../../interpreter';

interface Props {
  value: SerializedValue;
}

export function ThisBinding({ value }: Props) {
  return (
    <div className="flex items-center gap-1 text-[11px] font-mono">
      <span className="text-amber-600 dark:text-amber-400 font-semibold">this</span>
      <span className="text-zinc-400">:</span>
      <span className="text-zinc-600 dark:text-zinc-300">{formatThis(value)}</span>
    </div>
  );
}

function formatThis(v: SerializedValue): string {
  switch (v.type) {
    case 'undefined': return 'undefined';
    case 'null': return 'null';
    case 'object': return v.preview;
    case 'function': return `fn ${v.name}`;
    default: return String('value' in v ? v.value : v.type);
  }
}
