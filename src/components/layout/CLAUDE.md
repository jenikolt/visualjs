# components/layout/

Компоненты верхнего уровня layout.

- **Toolbar.tsx** — Панель управления: выпадающий список примеров (по категориям), кнопки Load/Step/Back/Play/Reset, слайдер скорости, счётчик шагов, кнопки Share (копирует URL с кодом в hash) и Dark/Light (переключение темы). Использует `useAutoPlay` хук.
- **SplitPane.tsx** — Ресайзабельный горизонтальный сплиттер. Принимает `left` и `right` children. Drag-handle с mouse events для изменения пропорции (ratio). Ограничения `minRatio/maxRatio`.
