interface Props {
  output: string[];
}

export function OutputConsole({ output }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
        Console
      </h3>
      <div className="bg-zinc-900 dark:bg-black rounded p-2 min-h-[60px] max-h-[150px] overflow-y-auto font-mono text-xs">
        {output.length === 0 ? (
          <span className="text-zinc-600 italic">No output</span>
        ) : (
          output.map((line, i) => (
            <div key={i} className="text-emerald-400 leading-relaxed">
              <span className="text-zinc-600 select-none mr-2">&gt;</span>
              {line}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
