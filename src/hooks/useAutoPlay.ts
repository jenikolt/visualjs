import { useEffect, useRef } from 'react';
import { useRuntimeStore } from '../store/useRuntimeStore';

export function useAutoPlay(speed: number = 500) {
  const isRunning = useRuntimeStore(s => s.isRunning);
  const step = useRuntimeStore(s => s.step);
  const finished = useRuntimeStore(s => s.snapshot.finished);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (isRunning && !finished) {
      intervalRef.current = window.setInterval(step, speed);
    }
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, finished, step, speed]);
}
