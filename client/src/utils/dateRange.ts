/**
 * Sprawdzanie kolejności dat w formularzach projektu i sprintu – zanim formularz pójdzie na serwer.
 * Backend i tak odrzuci złe daty, ale użytkownik dowiedziałby się o tym dopiero po kliknięciu „Zapisz”.
 */

export const END_BEFORE_START_MESSAGE = 'Data zakończenia nie może być wcześniejsza niż data rozpoczęcia.'
export const END_NOT_AFTER_START_MESSAGE = 'Data zakończenia musi być późniejsza niż data rozpoczęcia.'

/**
 * Data z formularza jako dzień (lokalna północ). Obsługuje oba formaty z aplikacji:
 * `yyyy-mm-dd` (input type="date") i `d.mm.rrrr` (pola tekstowe w edycji). Inny tekst → null.
 */
export function parseFormDate(value: string): Date | null {
    const trimmed = value.trim()

    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed)
    const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(trimmed)
    const [year, month, day] = iso
        ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
        : dotted
          ? [Number(dotted[3]), Number(dotted[2]), Number(dotted[1])]
          : [NaN, NaN, NaN]

    if (!Number.isFinite(year)) return null
    const date = new Date(year, month - 1, day)
    // new Date(2026, 1, 31) przeskakuje na 3 marca – taka data nie istnieje.
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
    return date
}

/**
 * Komunikat błędu, gdy koniec jest przed startem; null, gdy daty są w porządku albo której brakuje / jest nieczytelna
 * (brak daty i zły format to osobne sprawy, tu ich nie zgłaszamy).
 * @param allowSameDay czy start = koniec jest dozwolony. Zgodnie z backendem: projekt i edycja sprintu – tak,
 *   tworzenie sprintu – nie (walidator wymaga końca po starcie).
 */
export function getDateRangeError(start: string, end: string, { allowSameDay }: { allowSameDay: boolean }): string | null {
    const startDate = parseFormDate(start)
    const endDate = parseFormDate(end)
    if (!startDate || !endDate) return null

    if (allowSameDay) return endDate < startDate ? END_BEFORE_START_MESSAGE : null
    return endDate <= startDate ? END_NOT_AFTER_START_MESSAGE : null
}
