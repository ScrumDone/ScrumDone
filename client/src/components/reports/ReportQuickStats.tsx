import React from 'react'
import { useReportsQuickStats, type QuickStat } from '../../hooks/reports/useReportsQuickStats'
import { getInitialsFromName } from '../../hooks/users/useCurrentUser'
import Avatar from '../common/Avatar'

const formatHours = (hours: number) => hours.toLocaleString('pl-PL', { maximumFractionDigits: 1 })

/** Tyle nazw projektów mieści się w kafelku, reszta jest tylko policzona. */
const MAX_VISIBLE_NAMES = 2

function formatNames(names: string[]) {
    const visible = names.slice(0, MAX_VISIBLE_NAMES).join(', ')
    const hiddenCount = names.length - MAX_VISIBLE_NAMES
    return hiddenCount > 0 ? `${visible} + ${hiddenCount} więcej...` : visible
}

/** Kafelki „Szybki podgląd” nad listą zapisanych raportów. */
const ReportQuickStats: React.FC = () => {
    const { projects, atRiskProjects, completedThisMonth, topUserThisMonth } = useReportsQuickStats()

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Projekty" stat={projects}>
                {({ active, finished }) => (
                    <div className="grid grid-cols-2 divide-x divide-slate-200 text-center">
                        <div>
                            <StatValue>{active}</StatValue>
                            <p className="text-xs leading-4 text-emerald-700">aktywne</p>
                        </div>
                        <div>
                            <StatValue>{finished}</StatValue>
                            <p className="text-xs leading-4 text-slate-500">zakończone</p>
                        </div>
                    </div>
                )}
            </StatCard>

            <StatCard title="Projekty zagrożone opóźnieniem" stat={atRiskProjects}>
                {(names) => (
                    <>
                        <StatValue className={names.length > 0 ? 'text-scrumdone-red-600' : 'text-slate-900'}>{names.length}</StatValue>
                        <p className="break-words text-xs leading-4 text-slate-600">
                            {names.length > 0 ? formatNames(names) : 'żaden aktywny projekt'}
                        </p>
                    </>
                )}
            </StatCard>

            <StatCard title="Zadania ukończone w tym miesiącu" stat={completedThisMonth}>
                {(count) => (
                    <>
                        <StatValue>{count}</StatValue>
                        <p className="text-xs leading-4 text-slate-600">we wszystkich projektach</p>
                    </>
                )}
            </StatCard>

            <StatCard title="Najwięcej godzin w tym miesiącu" stat={topUserThisMonth}>
                {(top) =>
                    top ? (
                        <div className="flex items-center gap-3">
                            <Avatar
                                initials={getInitialsFromName(top.user.name)}
                                imageSrc={top.user.profilePictureUrl ?? null}
                                size="md"
                                className="shrink-0"
                            />
                            <div className="min-w-0">
                                <p className="break-words text-base leading-6 text-slate-900">{top.user.name}</p>
                                <p className="text-xs leading-4 text-slate-600">{formatHours(top.hours)} h z estymat</p>
                            </div>
                        </div>
                    ) : (
                        <p className="text-sm text-slate-500">Brak ukończonych zadań z estymatą.</p>
                    )
                }
            </StatCard>
        </div>
    )
}

interface StatCardProps<T> {
    title: string
    stat: QuickStat<T>
    /** Treść kafelka, rysowana dopiero, gdy są dane. */
    children: (data: T) => React.ReactNode
}

const StatCard = <T,>({ title, stat, children }: StatCardProps<T>) => {
    return (
        <section className="rounded-[14px] border border-slate-200 bg-white p-5">
            <h3 className="mb-2 font-segoe-ui text-[13px] leading-5 font-normal text-slate-600 antialiased">
                {title}
            </h3>
            {stat.data !== undefined ? (
                children(stat.data)
            ) : stat.isError ? (
                <div role="alert" className="text-sm text-slate-500">
                    Nie udało się wczytać danych.{' '}
                    <button type="button" onClick={stat.retry} className="cursor-pointer text-sky-700 hover:underline">
                        Spróbuj ponownie
                    </button>
                </div>
            ) : (
                <p role="status" className="animate-pulse text-sm text-slate-500">Ładowanie...</p>
            )}
        </section>
    )
}

interface StatValueProps {
    className?: string
    children: React.ReactNode
}

const StatValue: React.FC<StatValueProps> = ({ className = 'text-slate-900', children }) => {
    return <p className={`font-segoe-ui text-2xl leading-8 font-normal antialiased ${className}`}>{children}</p>
}

export default ReportQuickStats
