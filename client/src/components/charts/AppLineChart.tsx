import type { ReactNode } from 'react'
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import ChartCard from './ChartCard'
import ChartTooltip from './ChartTooltip'
import {
    chartMargin,
    DEFAULT_CHART_HEIGHT,
    formatCategory,
    formatValue,
    getSeriesColor,
    gridProps,
    hasChartData,
    xAxisProps,
    yAxisProps,
    type ChartProps,
    type ChartSeries,
} from './chartTheme'

export interface LineChartSeries<Row> extends ChartSeries<Row> {
    /** 'stepAfter' = schodki: wartość trzyma się do następnego punktu, np. zakres sprintu zmieniany skokowo. */
    curve?: 'linear' | 'stepAfter'
}

interface AppLineChartProps<Row> extends Omit<ChartProps<Row>, 'series'> {
    series: LineChartSeries<Row>[]
    /** Kropki na punktach. Przy wielu punktach (np. dni sprintu) lepiej je wyłączyć. */
    showDots?: boolean
    /** Dodatkowe elementy Recharts rysowane na wykresie, np. <ReferenceDot> z podpisem. */
    children?: ReactNode
}

/** Wykres liniowy w stylu aplikacji. Do zmian w czasie, np. burnup sprintu. */
function AppLineChart<Row extends object>({
    title,
    data,
    xKey,
    series,
    unit,
    isLoading = false,
    error = null,
    onRetry,
    emptyMessage = 'Brak danych do wyświetlenia.',
    height = DEFAULT_CHART_HEIGHT,
    showDots = true,
    children,
}: AppLineChartProps<Row>) {
    const hasData = hasChartData(data, series)

    return (
        <ChartCard
            title={title}
            series={series}
            height={height}
            isLoading={isLoading}
            error={error}
            onRetry={onRetry}
            isEmpty={!hasData}
            emptyMessage={emptyMessage}
        >
            {hasData && (
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={chartMargin} title={title}>
                        <CartesianGrid {...gridProps} />
                        <XAxis dataKey={(row: Row) => formatCategory(row[xKey])} {...xAxisProps} />
                        <YAxis {...yAxisProps} tickFormatter={(value: number) => formatValue(value, unit)} />
                        <Tooltip
                            cursor={{ stroke: 'var(--color-slate-300)' }}
                            content={(props) => <ChartTooltip {...props} unit={unit} />}
                        />
                        {series.map((s, index) => (
                            <Line
                                key={s.dataKey}
                                dataKey={s.dataKey as string}
                                name={s.label}
                                type={s.curve ?? 'linear'}
                                isAnimationActive={false}
                                stroke={getSeriesColor(s, index)}
                                strokeWidth={2}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                dot={showDots && { r: 4, fill: getSeriesColor(s, index), stroke: 'var(--color-white)', strokeWidth: 2 }}
                                activeDot={{ r: 5, stroke: 'var(--color-white)', strokeWidth: 2 }}
                            />
                        ))}
                        {children}
                    </LineChart>
                </ResponsiveContainer>
            )}
        </ChartCard>
    )
}

export default AppLineChart
