# components/visualization/

Компоненты правой панели — визуализация состояния runtime.

## Call Stack
- **CallStack.tsx** — Контейнер стека вызовов. Рендерит `StackFrame[]` в обратном порядке (верхний фрейм сверху). Props: `frames: StackFrameSnapshot[]`.
- **StackFrame.tsx** — Один фрейм: имя функции + аргументы, badge "running" для верхнего фрейма, `<ThisBinding>` и `<ScopeChain>`. Анимация `slide-in-up` и `highlight-flash` для активного фрейма.
- **ScopeChain.tsx** — Цепочка скоупов (innermost first). Рендерит `ScopeBlock[]`.
- **ScopeBlock.tsx** — Один скоуп: label (Global/Block/Function) + список переменных с их значениями. Вложенность через `marginLeft`. Форматирует `SerializedValue` для отображения.
- **ThisBinding.tsx** — Отображает текущее значение `this` (amber цвет).

## Event Loop
- **EventLoopDiagram.tsx** — Контейнер: индикатор текущей фазы (executing/draining-microtasks/picking-macrotask/idle) с цветовой кодировкой + две очереди. Скрывается когда нет активности.
- **MicrotaskQueue.tsx** — Список microtask items (purple).
- **TaskQueue.tsx** — Список macrotask items (orange).
- **QueueItem.tsx** — Один элемент очереди: label + callback name. Анимация `slide-in-right`. Цвета зависят от variant (microtask/macrotask).

## Console
- **OutputConsole.tsx** — Тёмный блок с выводом console.log/warn/error. Зелёный текст на чёрном фоне.
