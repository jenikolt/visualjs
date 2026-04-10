# hooks/

Кастомные React-хуки.

- **useAutoPlay.ts** — Запускает `setInterval(step, speed)` когда `isRunning === true`. Очищает интервал при остановке или завершении. Принимает `speed` (мс) как параметр.
