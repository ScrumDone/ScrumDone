import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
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
    shortenLabel,
    xAxisProps,
    yAxisProps,
    type ChartProps,
} from './chartTheme'

interface BarChartProps<Row> extends ChartProps<Row> {
    /** Skraca dłuższe podpisy osi X i pokazuje wszystkie. Bez tego Recharts pomija te, które się nie mieszczą. */
    maxLabelLength?: number
}

/** Wykres słupkowy w stylu aplikacji. Do porównywania wartości, np. zaplanowane i zrobione godziny w sprintach. */
function AppBarChart<Row extends object>({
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
    maxLabelLength,
}: BarChartProps<Row>) {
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
                    <BarChart data={data} margin={chartMargin} barGap={2} title={title}>
                        <CartesianGrid {...gridProps} />
                        <XAxis
                            dataKey={(row: Row) => formatCategory(row[xKey])}
                            {...xAxisProps}
                            {...(maxLabelLength !== undefined && {
                                interval: 0,
                                tickFormatter: (label: string) => shortenLabel(label, maxLabelLength),
                            })}
                        />
                        <YAxis {...yAxisProps} tickFormatter={(value: number) => formatValue(value, unit)} />
                        <Tooltip
                            cursor={{ fill: 'var(--color-slate-100)', stroke: 'none' }}
                            content={(props) => <ChartTooltip {...props} unit={unit} />}
                        />
                        {series.map((s, index) => (
                            <Bar
                                key={s.dataKey}
                                dataKey={s.dataKey as string}
                                name={s.label}
                                fill={getSeriesColor(s, index)}
                                maxBarSize={24}
                                isAnimationActive={false}
                                radius={[4, 4, 0, 0]}
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            )}
        </ChartCard>
    )
}

export default AppBarChart
