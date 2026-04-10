import type { EventLoopPhase, QueuedTaskSnapshot } from '../../interpreter';
import { TaskQueue } from './TaskQueue';
import { MicrotaskQueue } from './MicrotaskQueue';

interface Props {
  phase: EventLoopPhase;
  macrotasks: QueuedTaskSnapshot[];
  microtasks: QueuedTaskSnapshot[];
}

const phaseLabels: Record<EventLoopPhase, string> = {
  'executing': 'Executing script',
  'draining-microtasks': 'Draining microtasks',
  'picking-macrotask': 'Picking macrotask',
  'idle': 'Idle',
};

const phaseColors: Record<EventLoopPhase, string> = {
  'executing': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'draining-microtasks': 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'picking-macrotask': 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  'idle': 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
};

export function EventLoopDiagram({ phase, macrotasks, microtasks }: Props) {
  const hasContent = macrotasks.length > 0 || microtasks.length > 0 || phase !== 'executing';

  if (!hasContent) return null;

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
        Event Loop
      </h3>

      {/* Phase indicator */}
      <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium w-fit ${phaseColors[phase]}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${phase === 'idle' ? 'bg-zinc-400' : 'bg-current animate-pulse'}`} />
        {phaseLabels[phase]}
      </div>

      {/* Queues */}
      <div className="grid grid-cols-2 gap-3">
        <MicrotaskQueue tasks={microtasks} />
        <TaskQueue tasks={macrotasks} />
      </div>
    </div>
  );
}
