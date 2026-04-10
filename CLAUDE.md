# VisualJS — Claude Code Instructions

## Code Navigation: LSP First

Для навигации по коду используй LSP вместо Grep и Read:

- **workspaceSymbol** — найти, где что-то определено
- **findReferences** — увидеть все места, где это используется
- **goToDefinition / goToImplementation** — перейти к исходному коду
- **hover** — получить информацию о типе, не читая весь файл

Grep используй только когда LSP недоступен или когда нужен поиск по тексту: комментарии, строки, конфиги.

## Структура проекта: CLAUDE.md файлы

В каждой папке `src/`, содержащей файлы с кодом, есть файл `CLAUDE.md` с кратким описанием файлов и их содержимого. Используй эти файлы, чтобы быстро понять структуру проекта без необходимости читать весь код:

- `src/CLAUDE.md` — корневые файлы (main, App, examples, стили)
- `src/interpreter/CLAUDE.md` — интерпретатор JS (evaluate, Interpreter, EventLoop, Environment, types и др.)
- `src/store/CLAUDE.md` — Zustand store
- `src/hooks/CLAUDE.md` — кастомные React-хуки
- `src/components/layout/CLAUDE.md` — layout-компоненты (Toolbar, SplitPane)
- `src/components/editor/CLAUDE.md` — редактор кода (CodeMirror)
- `src/components/visualization/CLAUDE.md` — визуализация runtime (CallStack, EventLoop, Console)

**Важно**: при изменении файлов с кодом в любой из этих папок — обнови соответствующий `CLAUDE.md`, чтобы описания оставались актуальными.
