import type { ScopeSnapshot } from '../../interpreter';
import { ScopeBlock } from './ScopeBlock';

interface Props {
  scopes: ScopeSnapshot[];
}

export function ScopeChain({ scopes }: Props) {
  if (scopes.length === 0) return null;

  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-semibold">
        Scope Chain
      </span>
      {scopes.map((scope, i) => (
        <ScopeBlock key={i} scope={scope} depth={i} />
      ))}
    </div>
  );
}
