/** Wartość komórki. null i undefined dają pustą komórkę. */
export type CsvCell = string | number | boolean | null | undefined;

/** Jedna tabela w pliku: tytuł, nagłówki i wiersze. Plik może mieć kilka sekcji, rozdzielonych pustą linią. */
export type CsvSection = {
  title?: string;
  header: string[];
  rows: CsvCell[][];
};

/** Średnik, bo w polskim Excelu przecinek jest separatorem dziesiętnym. */
const SEPARATOR = ';';
/** Excel na Windows oczekuje CRLF. */
const LINE_BREAK = '\r\n';
/** Bez BOM Excel czyta plik w starym kodowaniu i psuje polskie litery. */
const UTF8_BOM = '\uFEFF';

const decimalFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2, useGrouping: false });

/**
 * Tekst komórki gotowy do CSV.
 * - Liczby z przecinkiem dziesiętnym (12,5), bez spacji tysięcy.
 * - Tekst zaczynający się od = + - @ (albo tabulatora / CR) dostaje z przodu apostrof. To ochrona przed CSV injection:
 *   nazwa zadania wpisana jako formuła nie wykona się w Excelu.
 * - Pole ze średnikiem, cudzysłowem albo nową linią trafia w cudzysłów, a cudzysłów w środku jest podwajany.
 */
export function formatCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? decimalFormat.format(value) : '';
  if (typeof value === 'boolean') return value ? 'tak' : 'nie';

  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[";\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

const toLine = (cells: CsvCell[]) => cells.map(formatCsvCell).join(SEPARATOR);

/** Cały plik CSV (z BOM) z jednej lub kilku sekcji. */
export function buildCsv(sections: CsvSection[]): string {
  const blocks = sections.map((section) => {
    const lines = [toLine(section.header), ...section.rows.map(toLine)];
    return (section.title ? [toLine([section.title]), ...lines] : lines).join(LINE_BREAK);
  });
  return UTF8_BOM + blocks.join(LINE_BREAK + LINE_BREAK) + LINE_BREAK;
}

/** Data jako rrrr-mm-dd w lokalnej strefie. Excel rozpoznaje ten format jako datę. Pusta dla braku daty. */
export function csvDate(date: string | null | undefined): string {
  if (!date) return '';
  // Sama data (bez godziny) czytana jako lokalna północ, żeby dzień się nie przesunął.
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date);
  if (Number.isNaN(parsed.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
}

/** Nazwa pliku bez polskich znaków i znaków niedozwolonych w Windows, np. „Co zostało zrobione” → co-zostalo-zrobione. */
export function toFileSlug(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'raport';
}

/** Pobiera plik w przeglądarce, bez backendu: Blob + tymczasowy link <a download>. */
export function downloadCsv(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Chwila zwłoki, żeby przeglądarka zdążyła zacząć pobieranie, zanim adres zniknie.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
