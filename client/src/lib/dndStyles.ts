// Wspólny wygląd przeciągania zadań (Kanban, Sprinty, kalendarze), żeby wszystkie widoki zachowywały się tak samo.
// Miejsce docelowe NIE jest podświetlane - pokazuje je wyłącznie ghost.

/** Ghost - półprzezroczysty podgląd zadania w miejscu, w którym wyląduje. Nie przechwytuje kliknięć ani kursora. */
export const DRAG_GHOST = 'pointer-events-none select-none opacity-60 outline-2 outline-dashed outline-offset-[-2px] outline-sky-400';

/** Niebieska ramka przeciąganej karty (dla kart kalendarza, które nie mają pełnej ramki - rysowana jako ring). */
export const DRAG_FRAME_RING = 'ring-2 ring-scrumdone-blue-main';
