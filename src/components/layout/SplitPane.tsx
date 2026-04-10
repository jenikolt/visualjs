import { useState, useCallback, useRef, useEffect } from 'react';

interface Props {
  left: React.ReactNode;
  right: React.ReactNode;
  defaultRatio?: number; // 0..1, default 0.5
  minRatio?: number;
  maxRatio?: number;
}

export function SplitPane({ left, right, defaultRatio = 0.5, minRatio = 0.2, maxRatio = 0.8 }: Props) {
  const [ratio, setRatio] = useState(defaultRatio);
  const dragging = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      let newRatio = (e.clientX - rect.left) / rect.width;
      newRatio = Math.max(minRatio, Math.min(maxRatio, newRatio));
      setRatio(newRatio);
    };

    const onMouseUp = () => {
      if (dragging.current) {
        dragging.current = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, [minRatio, maxRatio]);

  const leftPercent = `${(ratio * 100).toFixed(2)}%`;
  const rightPercent = `${((1 - ratio) * 100).toFixed(2)}%`;

  return (
    <div ref={containerRef} className="flex-1 flex min-h-0 relative">
      <div className="min-h-0 overflow-hidden" style={{ width: leftPercent }}>
        {left}
      </div>

      {/* Drag handle */}
      <div
        onMouseDown={onMouseDown}
        className="w-1 cursor-col-resize bg-zinc-200 dark:bg-zinc-700 hover:bg-blue-400 dark:hover:bg-blue-500 transition-colors flex-shrink-0 relative group"
      >
        <div className="absolute inset-y-0 -left-1 -right-1" /> {/* wider hit area */}
      </div>

      <div className="min-h-0 overflow-y-auto" style={{ width: rightPercent }}>
        {right}
      </div>
    </div>
  );
}
