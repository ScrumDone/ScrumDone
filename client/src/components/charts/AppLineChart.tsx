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
} from './chartTheme'

/** Wykres liniowy w stylu aplikacji. Do zmian w czasie, np. tempo zespołu w kolejnych sprintach. */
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
}: ChartProps<Row>) {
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
                                type="linear"
                                stroke={getSeriesColor(s, index)}
                                strokeWidth={2}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                dot={{ r: 4, fill: getSeriesColor(s, index), stroke: 'var(--color-white)', strokeWidth: 2 }}
                                activeDot={{ r: 5, stroke: 'var(--color-white)', strokeWidth: 2 }}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            )}
        </ChartCard>
    )
}

export default AppLineChart
