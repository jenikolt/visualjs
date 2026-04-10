import { Toolbar } from './components/layout/Toolbar';
import { SplitPane } from './components/layout/SplitPane';
import { CodeEditor } from './components/editor/CodeEditor';
import { CallStack } from './components/visualization/CallStack';
import { EventLoopDiagram } from './components/visualization/EventLoopDiagram';
import { OutputConsole } from './components/visualization/OutputConsole';
import { useRuntimeStore } from './store/useRuntimeStore';

export default function App() {
  const snapshot = useRuntimeStore(s => s.snapshot);

  return (
    <div className="h-screen flex flex-col bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <header className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-700 flex items-center gap-3">
        <h1 className="text-sm font-bold tracking-tight">
          <span className="text-blue-600 dark:text-blue-400">Visual</span>
          <span className="text-amber-600 dark:text-amber-400">JS</span>
        </h1>
        <span className="text-xs text-zinc-400 dark:text-zinc-500">
          JavaScript Runtime Visualizer
        </span>
      </header>

      {/* Toolbar */}
      <Toolbar />

      {/* Main content — resizable split */}
      <SplitPane
        left={<CodeEditor />}
        right={
          <div className="h-full overflow-y-auto p-3 flex flex-col gap-3">
            <CallStack frames={snapshot.callStack} />
            <EventLoopDiagram
              phase={snapshot.eventLoopPhase}
              macrotasks={snapshot.macrotaskQueue}
              microtasks={snapshot.microtaskQueue}
            />
            <OutputConsole output={snapshot.consoleOutput} />

            {snapshot.currentLine > 0 && !snapshot.finished && (
              <div className="text-xs text-zinc-400 dark:text-zinc-500">
                Executing line {snapshot.currentLine}
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
