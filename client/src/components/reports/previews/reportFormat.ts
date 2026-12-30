export const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' })

export const formatDateTime = (date: string) =>
    new Date(date).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const pluralRules = new Intl.PluralRules('pl-PL')

/** Liczba z odmienionym słowem, np. 1 sprint, 2 sprinty, 5 sprintów. */
export function formatCount(count: number, one: string, few: string, many: string) {
    const rule = pluralRules.select(count)
    return `${count} ${rule === 'one' ? one : rule === 'few' ? few : many}`
}

export const formatDays = (days: number) => formatCount(days, 'dzień', 'dni', 'dni')

/** Tyle znaków mieści się łącznie pod wykresem w stałej szerokości raportu. Pełna nazwa sprintu jest w dymku. */
const AXIS_LABEL_CHARACTERS = 125

export const getMaxLabelLength = (sprintCount: number) => Math.floor(AXIS_LABEL_CHARACTERS / Math.max(sprintCount, 1))
