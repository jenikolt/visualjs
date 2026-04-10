import { useState } from 'react';
import { useRuntimeStore } from '../../store/useRuntimeStore';
import { useAutoPlay } from '../../hooks/useAutoPlay';
import { examples } from '../../examples';

export function Toolbar() {
  const [speed, setSpeed] = useState(500);
  const [shareLabel, setShareLabel] = useState('Share');
  const {
    load, step, stepBack, reset,
    isRunning, setRunning, setCode,
    snapshot, stepIndex, error,
    snapshotHistory,
    theme, toggleTheme,
  } = useRuntimeStore();

  useAutoPlay(speed);

  const handleStep = () => {
    if (stepIndex === 0 && snapshot.finished) {
      load();
      setTimeout(() => useRuntimeStore.getState().step(), 0);
      return;
    }
    step();
  };

  const handlePlayPause = () => {
    if (isRunning) {
      setRunning(false);
    } else {
      if (stepIndex === 0 && snapshot.finished) {
        load();
        setTimeout(() => {
          useRuntimeStore.getState().setRunning(true);
        }, 0);
        return;
      }
      setRunning(true);
    }
  };

  const handleReset = () => {
    reset();
  };

  const handleExample = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const idx = Number(e.target.value);
    if (idx >= 0) {
      setCode(examples[idx].code);
      setTimeout(() => useRuntimeStore.getState().load(), 0);
    }
    e.target.value = '-1';
  };

  const handleShare = () => {
    const code = useRuntimeStore.getState().code;
    const hash = btoa(encodeURIComponent(code));
    const url = `${window.location.origin}${window.location.pathname}#${hash}`;
    navigator.clipboard.writeText(url).then(() => {
      setShareLabel('Copied!');
      setTimeout(() => setShareLabel('Share'), 2000);
    });
  };

  // Group examples by category
  const categories = [...new Set(examples.map(ex => ex.category))];

  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-700 flex-wrap">
      {/* Examples dropdown */}
      <select
        onChange={handleExample}
        defaultValue="-1"
        className="px-2 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
      >
        <option value="-1" disabled>
          Examples...
        </option>
        {categories.map(cat => (
          <optgroup key={cat} label={cat}>
            {examples.map((ex, i) =>
              ex.category === cat ? (
                <option key={i} value={i}>
                  {ex.name}
                </option>
              ) : null,
            )}
          </optgroup>
        ))}
      </select>

      <div className="w-px h-6 bg-zinc-200 dark:bg-zinc-700" />

      <button
        onClick={() => { load(); }}
        className="px-3 py-1.5 text-sm font-medium rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors"
        title="Load & Parse"
      >
        Load
      </button>

      <button
        onClick={handleStep}
        disabled={snapshot.finished && stepIndex > 0}
        className="px-3 py-1.5 text-sm font-medium rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        title="Step forward"
      >
        Step
      </button>

      <button
        onClick={stepBack}
        disabled={snapshotHistory.length === 0}
        className="px-3 py-1.5 text-sm font-medium rounded bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        title="Step backward"
      >
        Back
      </button>

      <button
        onClick={handlePlayPause}
        disabled={snapshot.finished && stepIndex > 0}
        className="px-3 py-1.5 text-sm font-medium rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        title={isRunning ? 'Pause' : 'Auto-play'}
      >
        {isRunning ? 'Pause' : 'Play'}
      </button>

      <button
        onClick={handleReset}
        className="px-3 py-1.5 text-sm font-medium rounded bg-zinc-600 text-white hover:bg-zinc-700 transition-colors"
        title="Reset"
      >
        Reset
      </button>

      <div className="flex items-center gap-2 ml-2">
        <label className="text-xs text-zinc-500 dark:text-zinc-400">Speed:</label>
        <input
          type="range"
          min={50}
          max={2000}
          step={50}
          value={speed}
          onChange={e => setSpeed(Number(e.target.value))}
          className="w-24 accent-blue-600"
        />
        <span className="text-xs text-zinc-500 dark:text-zinc-400 w-12">{speed}ms</span>
      </div>

      <div className="ml-auto flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
        <span>Step: {stepIndex}</span>
        {snapshot.finished && stepIndex > 0 && (
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">Done</span>
        )}
        {error && (
          <span className="text-red-500 font-medium truncate max-w-64" title={error}>
            {error}
          </span>
        )}

        <div className="w-px h-6 bg-zinc-200 dark:bg-zinc-700" />

        <button
          onClick={handleShare}
          className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title="Copy share link to clipboard"
        >
          {shareLabel}
        </button>

        <button
          onClick={toggleTheme}
          className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </div>
    </div>
  );
}
