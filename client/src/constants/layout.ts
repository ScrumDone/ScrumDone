// Wspólne progi układu. Klasy Tailwinda w stronach mają trzymać te same wartości.
// Sidebar 256 px jest widoczny od 1024 px (Tailwind lg) i wtedy treść zaczyna się od lg:ml-64.
// Na węższych ekranach jest schowany pod przyciskiem ☰ i treść zajmuje całą szerokość.
export const SIDEBAR_WIDTH_PX = 256

// Od tej szerokości okna strona zadania kładzie panel 384 px obok treści (Tailwind xl).
export const TASK_DETAILS_QUERY = '(min-width: 1280px)'

// Tabela plików projektu zamiast kart (Tailwind xl).
export const PROJECT_FILES_TABLE_QUERY = '(min-width: 1280px)'

// Kanban: 5 kolumn i filtry 288 px po prawej (Tailwind xl). Poniżej kolumny idą w pion, filtry pod tablicą.
export const KANBAN_BOARD_QUERY = '(min-width: 1280px)'

// Listy kart: 4 kolumny od 1920 px (Tailwind 3xl).
export const LIST_FOUR_COLUMNS_QUERY = '(min-width: 1920px)'

// Modal raportu: formularz obok podglądu dopiero wtedy, gdy podgląd nie jest ściśnięty.
export const REPORT_MODAL_SPLIT_QUERY = '(min-width: 1280px)'
