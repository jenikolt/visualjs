import type { StackFrameSnapshot } from '../../interpreter';
import { StackFrame } from './StackFrame';

interface Props {
  frames: StackFrameSnapshot[];
}

export function CallStack({ frames }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
        Call Stack
      </h3>
      {frames.length === 0 ? (
        <div className="text-xs text-zinc-400 dark:text-zinc-500 italic">Empty</div>
      ) : (
        <div className="flex flex-col-reverse gap-1">
          {frames.map((frame, i) => (
            <StackFrame
              key={`${frame.name}-${i}`}
              frame={frame}
              isTop={i === frames.length - 1}
              animate={true}
            />
          ))}
        </div>
      )}
    </div>
  );
}
