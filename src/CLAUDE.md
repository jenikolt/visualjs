# src/

Корневые файлы приложения.

- **main.tsx** — Точка входа. Рендерит `<App />` в `#root` через React 19 `createRoot`.
- **App.tsx** — Корневой компонент. Layout: header + `<Toolbar>` + `<SplitPane>` (слева `<CodeEditor>`, справа визуализация: `<CallStack>`, `<EventLoopDiagram>`, `<OutputConsole>`). Читает `snapshot` из Zustand store.
- **examples.ts** — Массив `CodeExample[]` с готовыми примерами кода, сгруппированными по категориям: Closure, Event Loop, this Binding, Error Handling, Async/Await, Recursion. Каждый пример — `{ name, category, code }`.
- **index.css** — Tailwind CSS 4 import + `@custom-variant dark` для class-based тёмной темы + keyframe-анимации (slide-in-up, slide-out-up, slide-in-right, highlight-flash).
