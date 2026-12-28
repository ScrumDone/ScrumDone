/** Jedna seria danych, czyli jeden kolor słupków albo jedna linia. */
export interface ChartSeries<Row> {
    /** Pole z liczbą w wierszu danych, np. "plannedHours". */
    dataKey: keyof Row & string
    /** Nazwa w legendzie i dymku. */
    label: string
    /** Domyślnie kolejny kolor z CHART_COLORS. */
    color?: string
}

/** Wspólne propsy wykresu słupkowego i liniowego. */
export interface ChartProps<Row> {
    title: string
    /** Undefined, gdy dane nie zostały jeszcze pobrane. */
    data: Row[] | undefined
    /** Pole z podpisem na osi X, np. "name". */
    xKey: keyof Row & string
    series: ChartSeries<Row>[]
    /** Jednostka dopisywana do wartości, np. "h". */
    unit?: string
    /** Z React Query przekazuj isLoading, a nie isPending (isPending jest true także bez wybranego id). */
    isLoading?: boolean
    error?: Error | null
    /** Gdy podane, stan błędu pokazuje przycisk „Spróbuj ponownie”. */
    onRetry?: () => void
    emptyMessage?: string
    /** Wysokość obszaru wykresu w px. Taka sama w każdym stanie, żeby strona nie skakała. */
    height?: number
}

/** Kolory serii z index.css. Każdą parę rozróżnią też osoby z daltonizmem, dlatego są tylko trzy. */
const CHART_COLORS = [
    'var(--color-scrumdone-blue-600)',
    'var(--color-scrumdone-orange)',
    'var(--color-scrumdone-green-500)',
]

export const DEFAULT_CHART_HEIGHT = 280

export const gridProps = { vertical: false, stroke: 'var(--color-slate-200)' } as const

const tick = { fill: 'var(--color-slate-500)', fontSize: 12 }

export const xAxisProps = {
    tick,
    tickLine: false,
    tickMargin: 8,
    axisLine: { stroke: 'var(--color-slate-300)' },
} as const

/** Stała szerokość, bo przy 'auto' Recharts źle mierzy napisy w pomniejszonym podglądzie raportu i je ucina. */
export const yAxisProps = { tick, tickLine: false, axisLine: false, width: 52 } as const

export const chartMargin = { top: 8, right: 8, bottom: 0, left: 0 }

const numberFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 })

export function formatValue(value: number, unit?: string) {
    return unit ? `${numberFormat.format(value)} ${unit}` : numberFormat.format(value)
}

/** Podpis na osi X. Recharts pomija kategorię null, więc np. sprint bez nazwy zniknąłby z wykresu. */
export function formatCategory(value: unknown) {
    return value === null || value === undefined || value === '' ? '—' : String(value)
}

export function shortenLabel(label: string, maxLength: number) {
    return label.length > maxLength ? `${label.slice(0, maxLength - 1).trimEnd()}…` : label
}

export function getSeriesColor(series: { color?: string }, index: number) {
    return series.color ?? CHART_COLORS[index % CHART_COLORS.length] ?? 'currentColor'
}

/** Zero to poprawna wartość. Brak danych jest wtedy, gdy żaden wiersz nie ma liczby. */
export function hasChartData<Row>(data: Row[] | undefined, series: ChartSeries<Row>[]): data is Row[] {
    return data?.some((row) => series.some(({ dataKey }) => typeof row[dataKey] === 'number')) ?? false
}
