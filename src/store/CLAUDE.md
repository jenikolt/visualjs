# store/

Zustand store — единый источник состояния приложения.

- **useRuntimeStore.ts** — Zustand store с состоянием и действиями:
  - **Состояние**: `code` (текст в редакторе), `snapshot` (RuntimeSnapshot для визуализации), `stepIndex`, `isRunning` (auto-play), `error`, `breakpoints` (Set\<number\> — строки с breakpoints), `snapshotHistory` (массив до 500 снапшотов для step-back), `theme` ('light'|'dark').
  - **Действия**: `setCode`, `load` (парсит код), `step` (один шаг + сохраняет предыдущий снапшот в историю + проверяет breakpoints), `stepBack` (восстанавливает предыдущий снапшот), `reset`, `setRunning`, `toggleBreakpoint`, `toggleTheme`.
  - **Инициализация**: тема из localStorage / prefers-color-scheme, код из URL hash (base64) или дефолтный пример.
  - Модуль-уровень: создаёт `Interpreter` инстанс, применяет тему при загрузке.
