import { useEffect, useRef, useCallback } from 'react';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightSpecialChars, Decoration, type DecorationSet, gutter, GutterMarker } from '@codemirror/view';
import { EditorState, StateEffect, StateField, RangeSet, type Extension } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from '@codemirror/language';
import { useRuntimeStore } from '../../store/useRuntimeStore';

// ---- Line highlight for current execution step ----

const lineHighlightTheme = EditorView.baseTheme({
  '.cm-activeLine-step': {
    backgroundColor: 'rgba(59, 130, 246, 0.15) !important',
  },
  '&dark .cm-activeLine-step': {
    backgroundColor: 'rgba(96, 165, 250, 0.2) !important',
  },
});

const setHighlightLine = StateEffect.define<number>();

const highlightLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    for (const e of tr.effects) {
      if (e.is(setHighlightLine)) {
        const lineNum = e.value;
        if (lineNum < 1 || lineNum > tr.state.doc.lines) {
          return Decoration.none;
        }
        const line = tr.state.doc.line(lineNum);
        return Decoration.set([
          Decoration.line({ class: 'cm-activeLine-step' }).range(line.from),
        ]);
      }
    }
    return decos;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// ---- Breakpoint gutter ----

class BreakpointMarker extends GutterMarker {
  toDOM() {
    const el = document.createElement('div');
    el.className = 'cm-breakpoint-marker';
    el.textContent = '●';
    return el;
  }
}

const breakpointMarker = new BreakpointMarker();

const setBreakpoints = StateEffect.define<Set<number>>();

const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create() {
    return RangeSet.empty;
  },
  update(markers, tr) {
    for (const e of tr.effects) {
      if (e.is(setBreakpoints)) {
        const lines = e.value;
        const ranges: { from: number; value: GutterMarker }[] = [];
        for (const lineNum of lines) {
          if (lineNum >= 1 && lineNum <= tr.state.doc.lines) {
            const line = tr.state.doc.line(lineNum);
            ranges.push({ from: line.from, value: breakpointMarker });
          }
        }
        ranges.sort((a, b) => a.from - b.from);
        return RangeSet.of(ranges.map(r => r.value.range(r.from)));
      }
    }
    return markers;
  },
});

const breakpointGutter = gutter({
  class: 'cm-breakpoint-gutter',
  markers: (v) => v.state.field(breakpointField),
  domEventHandlers: {
    mousedown(_view, line) {
      const doc = _view.state.doc;
      const lineNum = doc.lineAt(line.from).number;
      useRuntimeStore.getState().toggleBreakpoint(lineNum);
      return true;
    },
  },
});

const breakpointTheme = EditorView.baseTheme({
  '.cm-breakpoint-gutter': {
    width: '16px',
    cursor: 'pointer',
  },
  '.cm-breakpoint-gutter .cm-gutterElement': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0',
  },
  '.cm-breakpoint-marker': {
    color: '#ef4444',
    fontSize: '10px',
    lineHeight: '1',
  },
});

export function CodeEditor() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const code = useRuntimeStore(s => s.code);
  const setCode = useRuntimeStore(s => s.setCode);
  const currentLine = useRuntimeStore(s => s.snapshot.currentLine);
  const breakpoints = useRuntimeStore(s => s.breakpoints);

  const onUpdate = useCallback(
    (docChanged: boolean, state: EditorState) => {
      if (docChanged) {
        setCode(state.doc.toString());
      }
    },
    [setCode],
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const extensions: Extension[] = [
      breakpointField,
      breakpointGutter,
      breakpointTheme,
      lineNumbers(),
      highlightActiveLine(),
      highlightSpecialChars(),
      history(),
      bracketMatching(),
      javascript(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      highlightLineField,
      lineHighlightTheme,
      EditorView.updateListener.of((update) => {
        onUpdate(update.docChanged, update.state);
      }),
      EditorView.theme({
        '&': { height: '100%', fontSize: '14px' },
        '.cm-scroller': { overflow: 'auto', fontFamily: 'ui-monospace, Consolas, monospace' },
        '.cm-content': { padding: '8px 0' },
      }),
    ];

    const state = EditorState.create({ doc: code, extensions });
    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync editor content when store code changes externally (e.g., example selection)
  useEffect(() => {
    const view = viewRef.current;
    if (view && view.state.doc.toString() !== code) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code },
        effects: setHighlightLine.of(0),
      });
    }
  }, [code]);

  useEffect(() => {
    if (viewRef.current) {
      viewRef.current.dispatch({
        effects: setHighlightLine.of(currentLine),
      });
    }
  }, [currentLine]);

  // Sync breakpoint markers with store
  useEffect(() => {
    if (viewRef.current) {
      viewRef.current.dispatch({
        effects: setBreakpoints.of(breakpoints),
      });
    }
  }, [breakpoints]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden border-r border-zinc-200 dark:border-zinc-700"
    />
  );
}
