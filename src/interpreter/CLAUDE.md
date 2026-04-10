# interpreter/

Ядро проекта — пошаговый интерпретатор JavaScript, построенный на генераторах.

- **Interpreter.ts** — Главный класс. `parse(source)` парсит код через acorn, `step()` делает один шаг (вызов `stepper.next()`), `snapshot()` возвращает сериализованное состояние для UI. Управляет переключением между основным скриптом и event loop (microtasks, macrotasks, async resumptions). Хранит `currentTaskStepper` для текущего callback и `currentAsyncMeta` для возобновления async-функций.
- **evaluate.ts** (~1000 строк) — Генератор-функция `evaluate(node, ctx)` — обход AST. Каждый `yield` создаёт шаг визуализации (`StepEvent`). Switch по типам узлов: Program, VariableDeclaration, FunctionDeclaration, CallExpression, IfStatement, WhileStatement, ForStatement, ReturnStatement, TryStatement, AwaitExpression и др. Содержит `callFunction()` для синхронных вызовов и `callAsyncFunction()` для async-функций (ручная итерация генератора с перехватом `await:suspend`). Экспортирует хелперы `isReturn`, `isThrow`, `isRuntimePromise`, `formatValue`.
- **Environment.ts** — Лексическое окружение (scope chain). `define/get/set` для переменных, `parent` для цепочки скоупов. `snapshot()` сериализует цепочку для UI. `serializeValue()` конвертирует `RuntimeValue` в `SerializedValue` для отображения.
- **ExecutionContext.ts** — Фрейм стека вызовов. Хранит имя функции, `thisBinding`, аргументы, собственный `Environment`. `snapshot()` сериализует для UI.
- **EventLoop.ts** — Очереди macro/microtask + suspended async. `addMacrotask/addMicrotask` для setTimeout/Promise.then. `addReadyAsync/addPendingAsync` для async/await. `fulfillPromise(promise, value)` — разрешает promise, будит pending asyncs и планирует .then callbacks. `snapshotMicrotasks/snapshotMacrotasks` для UI.
- **builtins.ts** — Фабрика `createBuiltins()`: console.log/warn/error, setTimeout, queueMicrotask, Promise.resolve/reject. Возвращает `Map<string, Function>`.
- **types.ts** — Типы: `RuntimeValue` (union: undefined|null|boolean|number|string|RuntimeObject|RuntimeArray|RuntimeFunction|RuntimePromise), `RuntimeFunction` (с `isAsync`, `isArrow`, closure, thisBinding), `RuntimeSnapshot` (callStack, queues, currentLine, phase, consoleOutput, finished), `StepEvent`, `SerializedValue`.
- **index.ts** — Re-export публичного API: `Interpreter`, `Environment`, `ExecutionContext`, `EventLoop` + типы.
