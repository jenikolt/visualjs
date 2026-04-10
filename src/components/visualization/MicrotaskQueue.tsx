import type { QueuedTaskSnapshot } from '../../interpreter';
import { QueueItem } from './QueueItem';

interface Props {
  tasks: QueuedTaskSnapshot[];
}

export function MicrotaskQueue({ tasks }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-xs font-semibold text-purple-600 dark:text-purple-400">
        Microtask Queue
      </h4>
      {tasks.length === 0 ? (
        <div className="text-xs text-zinc-400 dark:text-zinc-500 italic">Empty</div>
      ) : (
        <div className="flex flex-col gap-1">
          {tasks.map((task, i) => (
            <QueueItem key={i} item={task} variant="microtask" />
          ))}
        </div>
      )}
    </div>
  );
}
