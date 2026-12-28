import React from 'react'
import { getSeriesColor } from './chartTheme'

interface ChartCardProps {
    title: string
    series: { dataKey: string; label: string; color?: string }[]
    height: number
    isLoading: boolean
    error: Error | null
    onRetry: (() => void) | undefined
    isEmpty: boolean
    emptyMessage: string
    children: React.ReactNode
}

/** Karta wykresu: tytuł, legenda i jeden ze stanów (ładowanie, błąd, brak danych, wykres). */
const ChartCard: React.FC<ChartCardProps> = ({
    title,
    series,
    height,
    isLoading,
    error,
    onRetry,
    isEmpty,
    emptyMessage,
    children,
}) => {
    const renderContent = () => {
        if (isLoading) {
            return (
                <ChartMessage className="text-slate-500">
                    <p role="status" className="animate-pulse">Ładowanie wykresu...</p>
                </ChartMessage>
            )
        }

        if (error) {
            return (
                <ChartMessage className="border border-red-200 text-red-700">
                    <p role="alert">Nie udało się wczytać danych wykresu.</p>
                    {onRetry && (
                        <button
                            type="button"
                            onClick={onRetry}
                            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                        >
                            Spróbuj ponownie
                        </button>
                    )}
                </ChartMessage>
            )
        }

        if (isEmpty) {
            return (
                <ChartMessage className="border border-dashed border-slate-300 bg-slate-50 text-slate-500">
                    <p>{emptyMessage}</p>
                </ChartMessage>
            )
        }

        return children
    }

    const showLegend = series.length > 1 && !isLoading && !error && !isEmpty

    return (
        <section className="min-w-0 rounded-[14px] border border-slate-200 bg-white p-5 font-segoe-ui antialiased">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h3 className="text-sm leading-5 font-normal text-slate-800">{title}</h3>
                {showLegend && (
                    <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-slate-600">
                        {series.map((s, index) => (
                            <li key={s.dataKey} className="flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="h-[9px] w-[9px] rounded-[2px]"
                                    style={{ backgroundColor: getSeriesColor(s, index) }}
                                />
                                {s.label}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <div style={{ height }}>{renderContent()}</div>
        </section>
    )
}

interface ChartMessageProps {
    className: string
    children: React.ReactNode
}

const ChartMessage: React.FC<ChartMessageProps> = ({ className, children }) => (
    <div
        className={`flex h-full flex-col items-center justify-center gap-3 rounded-lg px-4 text-center text-sm ${className}`}
    >
        {children}
    </div>
)

export default ChartCard
