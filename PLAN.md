# VisualJS - JavaScript Runtime Visualizer

## Context

Создаём образовательный инструмент для визуализации работы JavaScript runtime: call stack, task/microtask queues, event loop, привязка `this`, лексическое окружение. Цель — помочь разработчикам и кандидатам на собеседованиях понять внутреннюю механику JS. Проект greenfield (пустая директория).

---

## Tech Stack

| Компонент | Выбор | Почему |
|---|---|---|
| Framework | React 19 + TypeScript | Компонентная модель для multi-panel UI, типизация для сложного состояния интерпретатора |
| Build | Vite 6 | Быстрый HMR, zero-config для React+TS, статический сайт |
| Редактор кода | CodeMirror 6 | Лёгкий, модульный, API для программной подсветки строк. Monaco избыточен |
| Парсер AST | acorn 8 + acorn-walk | <50KB, ESTree-совместимый, проверен временем |
| State | Zustand | Минимальный boilerplate, хорошо работает с иммутабельными снапшотами |
| Визуализация | React + CSS transitions | Стек и очереди — это списки блоков, не графы. DOM-элементы дают доступность и простоту |
| Стили | Tailwind CSS 4 | Быстрая вёрстка, scoped стили |
| Тесты | Vitest + Playwright | Unit для интерпретатора, E2E для UI |

---

## Структура проекта

```
src/
├── main.tsx
├── App.tsx
├── interpreter/              # Ядро — JS интерпретатор
│   ├── Interpreter.ts        # Главный класс: parse, step, reset
│   ├── evaluate.ts           # Генератор-обходчик AST (основная работа)
│   ├── Environment.ts        # Лексическое окружение (scope chain)
│   ├── ExecutionContext.ts    # Фрейм стека вызовов
│   ├── EventLoop.ts          # Macro/microtask очереди
│   ├── builtins.ts           # setTimeout, Promise, console.log заглушки
│   ├── types.ts              # Типы: RuntimeValue, Snapshot, StepEvent
│   └── __tests__/
├── store/
│   └── useRuntimeStore.ts    # Zustand: состояние + действия
├── components/
│   ├── layout/
│   │   ├── SplitPane.tsx     # Ресайзабельный сплиттер
│   │   └── Toolbar.tsx       # Step, Auto-play, Speed, Reset
│   ├── editor/
│   │   └── CodeEditor.tsx    # CodeMirror + подсветка текущей строки
│   └── visualization/
│       ├── CallStack.tsx     # Колонка фреймов стека
│       ├── StackFrame.tsx    # Имя функции, args, this, scope
│       ├── EventLoopDiagram.tsx
│       ├── TaskQueue.tsx     # Макротаски
│       ├── MicrotaskQueue.tsx
│       ├── QueueItem.tsx
│       ├── ScopeChain.tsx    # Цепочка областей видимости
│       ├── ScopeBlock.tsx    # Блок: переменные и значения
│       ├── ThisBinding.tsx   # Текущий this
│       └── OutputConsole.tsx # console.log вывод
├── hooks/
│   ├── useAutoPlay.ts
│   └── useInterpreter.ts    # Мост Interpreter <-> Zustand
└── styles/
    └── globals.css
```

---

## Архитектура интерпретатора

### Ключевая идея: генераторы для пошагового выполнения

Интерпретатор использует **JS генераторы** (`function*`). Каждый вызов `evaluate` — генератор, который `yield`-ит `StepEvent` на каждом "интересном" узле AST. Вызов `step()` делает один `next()` и возвращает снапшот состояния.

```
User clicks [Step] → store.step() → interpreter.step()
  → stepper.next() → evaluate yields StepEvent
  → interpreter.snapshot() → store updates → React re-renders
```

### Что является "шагом"

| Yield (шаг) | Не yield |
|---|---|
| VariableDeclaration | Identifier, Literal |
| AssignmentExpression | BinaryExpression (промежуточные) |
| CallExpression (вход/выход) | |
| ReturnStatement | |
| Ветвление if/else | |
| Итерация цикла | |
| Переход фазы event loop | |

### Обработка `this`

- `foo()` → this = globalThis (или undefined в strict mode)
- `obj.foo()` → this = obj (CallerExpression.callee — MemberExpression)
- `new Foo()` → this = новый объект
- `call/apply/bind` → перехват как встроенные функции
- Arrow functions → this захватывается из замыкания при определении

### Event Loop

- `setTimeout` — НЕ использует реальные таймеры, кладёт callback в macrotask queue
- `Promise.then` → microtask queue
- После завершения синхронного кода: drain microtasks → pick macrotask → drain microtasks → ...
- Каждый переход фазы — отдельный шаг для визуализации

### Модель данных (RuntimeSnapshot)

```typescript
interface RuntimeSnapshot {
  callStack: StackFrameSnapshot[];
  macrotaskQueue: QueuedTaskSnapshot[];
  microtaskQueue: QueuedTaskSnapshot[];
  currentLine: number;
  eventLoopPhase: 'executing' | 'draining-microtasks' | 'picking-macrotask' | 'idle';
  consoleOutput: string[];
  finished: boolean;
}
```

---

## Компонентная иерархия UI

```
<App>
├── <Toolbar>  [Step] [Play/Pause] [Speed: ===●===] [Reset]  Step: 14
├── <SplitPane>
│   ├── LEFT: <CodeEditor>  — CodeMirror, подсветка строки
│   └── RIGHT: <VisualizationPanel>
│       ├── <CallStack>  →  <StackFrame> × N
│       │     ├── имя + args
│       │     ├── <ThisBinding>
│       │     └── <ScopeChain> → <ScopeBlock> × M
│       ├── <EventLoopDiagram>
│       │     ├── <MicrotaskQueue> → <QueueItem> × N
│       │     └── <TaskQueue> → <QueueItem> × N
│       └── <OutputConsole>
```

---

## Фазы разработки

### Phase 1: MVP — синхронный JS (основа) ✅
- [x] Setup: Vite + React + TS + Tailwind + CodeMirror
- [x] `Environment`, `ExecutionContext`, `evaluate.ts` — литералы, переменные, операторы, if/else, while/for, функции, return
- [x] `Interpreter.step()` с генератором
- [x] `CodeEditor` с подсветкой строки
- [x] `CallStack`, `StackFrame`, `ScopeChain`, `ThisBinding`
- [x] `Toolbar` (Step + Reset + Play/Pause + Speed)
- [x] Zustand store + `useInterpreter` hook
- [x] `OutputConsole` (console.log/warn/error)
- [x] Auto-play с настраиваемой скоростью

**Результат**: пользователь вставляет синхронный JS (фибоначчи, замыкания), шагает — видит стек, скоупы, this.

### Phase 2: Event Loop + Async ✅
- [x] `EventLoop` с macro/microtask очередями
- [x] Builtins: setTimeout, queueMicrotask, Promise.resolve/reject, .then/.catch
- [x] Компоненты: EventLoopDiagram, TaskQueue, MicrotaskQueue, QueueItem
- [x] Auto-play с настраиваемой скоростью (реализовано в Phase 1)
- [x] OutputConsole (реализовано в Phase 1)
- [x] Интеграция EventLoop в Interpreter (фазы: executing → draining-microtasks → picking-macrotask → idle)
- [x] RuntimePromise тип + обработка .then() цепочек

**Результат**: классические задачки на event loop визуализируются.

### Phase 3: Полировка ✅
- [x] `call`/`apply`/`bind`/`new` для this
- [x] Arrow function this capture (реализовано в Phase 1)
- [x] Анимации push/pop стека, enqueue/dequeue очередей
- [x] Ресайз панелей
- [x] Готовые примеры (Closure, Event Loop, this Binding, Error Handling, Recursion)
- [x] Обработка ошибок (try/catch/finally, throw, неподдерживаемый синтаксис)

### Phase 4: Nice-to-have ✅
- [x] async/await (AsyncFunction + AwaitExpression, generator suspension/resumption via event loop)
- [x] Breakpoints (clickable gutter markers in CodeMirror, auto-play pauses on breakpoint hit)
- [x] Step backward (snapshot history, Back button, up to 500 snapshots)
- [x] Share via URL hash (base64-encoded code in URL hash, copy-to-clipboard)
- [x] Тёмная/светлая тема (class-based toggle, localStorage persistence, prefers-color-scheme fallback)

---

## Риски и митигации

| Риск | Митигация |
|---|---|
| Корректность интерпретатора | Ограничить MVP подмножеством JS, тест-сьют, список поддерживаемых фич |
| Бесконечные циклы в коде | Лимит шагов (10000), генераторы не теряют контроль |
| Сложность генераторов | evaluate.ts — один flat switch, юнит-тесты на каждый тип узла |
| Производительность снапшотов | Structural sharing, для MVP naive copy (программы маленькие) |
| Неподдерживаемый синтаксис | Pre-check AST, понятное сообщение об ошибке |

---

## Верификация

1. **Unit tests**: `vitest run` — покрытие evaluate.ts, Environment, EventLoop
2. **Ручная проверка**: вставить примеры кода, убедиться что визуализация корректна:
   - Рекурсивный fibonacci → стек растёт/уменьшается
   - setTimeout + Promise.then → правильный порядок в очередях
   - `obj.method()` vs `const fn = obj.method; fn()` → разный this
3. **E2E**: Playwright — загрузка страницы, вставка кода, клик Step, проверка наличия фреймов стека
