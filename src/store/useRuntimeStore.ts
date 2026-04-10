import { create } from 'zustand';
import { Interpreter, type RuntimeSnapshot } from '../interpreter';

const DEFAULT_CODE = `console.log("Start");

setTimeout(function timer() {
  console.log("Timeout");
}, 0);

Promise.resolve("Resolved").then(function onFulfilled(val) {
  console.log(val);
});

console.log("End");`;

const emptySnapshot: RuntimeSnapshot = {
  callStack: [],
  macrotaskQueue: [],
  microtaskQueue: [],
  currentLine: 0,
  eventLoopPhase: 'idle',
  consoleOutput: [],
  finished: true,
};

/** Max snapshots kept for step-backward */
const MAX_HISTORY = 500;

interface RuntimeState {
  code: string;
  snapshot: RuntimeSnapshot;
  stepIndex: number;
  isRunning: boolean;
  error: string | null;
  breakpoints: Set<number>;
  snapshotHistory: RuntimeSnapshot[];
  theme: 'light' | 'dark';

  setCode: (code: string) => void;
  load: () => void;
  step: () => void;
  stepBack: () => void;
  reset: () => void;
  setRunning: (running: boolean) => void;
  toggleBreakpoint: (line: number) => void;
  clearBreakpoints: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
}

const interpreter = new Interpreter();

function getInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem('visualjs-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('visualjs-theme', theme);
}

function getInitialCode(): string {
  try {
    const hash = window.location.hash.slice(1);
    if (hash) {
      return decodeURIComponent(atob(hash));
    }
  } catch {
    // invalid hash — ignore
  }
  return DEFAULT_CODE;
}

// Apply theme on load
const initialTheme = getInitialTheme();
applyTheme(initialTheme);

export const useRuntimeStore = create<RuntimeState>((set, get) => ({
  code: getInitialCode(),
  snapshot: emptySnapshot,
  stepIndex: 0,
  isRunning: false,
  error: null,
  breakpoints: new Set<number>(),
  snapshotHistory: [],
  theme: initialTheme,

  setCode: (code: string) => {
    set({ code, error: null });
  },

  load: () => {
    const { code } = get();
    try {
      interpreter.parse(code);
      const snapshot = interpreter.snapshot();
      set({ snapshot, stepIndex: 0, error: null, isRunning: false, snapshotHistory: [] });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : String(err),
        snapshot: emptySnapshot,
        stepIndex: 0,
        isRunning: false,
        snapshotHistory: [],
      });
    }
  },

  step: () => {
    if (interpreter.isFinished()) {
      set({ isRunning: false });
      return;
    }
    try {
      const { snapshot: prevSnapshot, breakpoints } = get();
      const newSnapshot = interpreter.step();

      // Check breakpoint hit — pause auto-play if on a breakpoint line
      const hitBreakpoint = breakpoints.size > 0
        && newSnapshot.currentLine > 0
        && breakpoints.has(newSnapshot.currentLine);

      set(state => ({
        snapshot: newSnapshot,
        stepIndex: state.stepIndex + 1,
        isRunning: (newSnapshot.finished || hitBreakpoint) ? false : state.isRunning,
        snapshotHistory: [...state.snapshotHistory.slice(-(MAX_HISTORY - 1)), prevSnapshot],
      }));
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : String(err),
        isRunning: false,
      });
    }
  },

  stepBack: () => {
    const { snapshotHistory } = get();
    if (snapshotHistory.length === 0) return;

    const prevSnapshot = snapshotHistory[snapshotHistory.length - 1];
    set(state => ({
      snapshot: prevSnapshot,
      stepIndex: Math.max(0, state.stepIndex - 1),
      snapshotHistory: state.snapshotHistory.slice(0, -1),
      isRunning: false,
    }));
  },

  reset: () => {
    interpreter.reset();
    const snapshot = interpreter.snapshot();
    set({ snapshot, stepIndex: 0, isRunning: false, error: null, snapshotHistory: [] });
  },

  setRunning: (running: boolean) => {
    set({ isRunning: running });
  },

  toggleBreakpoint: (line: number) => {
    set(state => {
      const next = new Set(state.breakpoints);
      if (next.has(line)) {
        next.delete(line);
      } else {
        next.add(line);
      }
      return { breakpoints: next };
    });
  },

  clearBreakpoints: () => {
    set({ breakpoints: new Set() });
  },

  setTheme: (theme: 'light' | 'dark') => {
    applyTheme(theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    set({ theme: next });
  },
}));
