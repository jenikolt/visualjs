# components/editor/

Компонент редактора кода.

- **CodeEditor.tsx** — Обёртка над CodeMirror 6. Расширения: JavaScript syntax highlighting, line numbers, history, bracket matching. Кастомные StateField/StateEffect:
  - **highlightLineField** — подсвечивает текущую строку выполнения (синий фон, синхронизируется с `snapshot.currentLine`).
  - **breakpointField + breakpointGutter** — кликабельный гаттер слева от номеров строк. Красные точки (●) для breakpoints. Клик по гаттеру вызывает `store.toggleBreakpoint(lineNum)`.
  - Синхронизация: при изменении `code` в store обновляет содержимое редактора, при редактировании — вызывает `setCode`.
