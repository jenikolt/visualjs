import type { QueuedTaskSnapshot } from '../../interpreter';

interface Props {
  item: QueuedTaskSnapshot;
  variant: 'macrotask' | 'microtask';
}

export function QueueItem({ item, variant }: Props) {
  const colors = variant === 'microtask'
    ? 'bg-purple-50 dark:bg-purple-900/30 border-purple-200 dark:border-purple-700'
    : 'bg-orange-50 dark:bg-orange-900/30 border-orange-200 dark:border-orange-700';

  return (
    <div className={`px-2 py-1 rounded border text-xs font-mono animate-slide-in-right ${colors}`}>
      <span className="text-zinc-500 dark:text-zinc-400">{item.label}</span>
      {item.callback && (
        <span className="ml-1 text-zinc-700 dark:text-zinc-300">
          → {item.callback}
        </span>
      )}
    </div>
  );
}
