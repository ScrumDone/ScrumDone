import React from 'react'
import { PreviewCard } from './ReportPreviewParts'

interface ReportCardHeader {
    title: string
    subtitle: string
}

/** Karta raportu z samym komunikatem, gdy nie ma czego narysować. */
export const ReportMessageCard: React.FC<ReportCardHeader & { children: React.ReactNode }> = ({ title, subtitle, children }) => (
    <PreviewCard title={title} subtitle={subtitle}>
        <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-sm text-slate-500">{children}</div>
    </PreviewCard>
)

export const ReportLoadingCard: React.FC<ReportCardHeader> = (header) => (
    <ReportMessageCard {...header}>
        <p role="status" className="animate-pulse">Ładowanie raportu...</p>
    </ReportMessageCard>
)

export const ReportErrorCard: React.FC<ReportCardHeader & { onRetry: () => void }> = ({ onRetry, ...header }) => (
    <ReportMessageCard {...header}>
        <p role="alert" className="text-red-700">Nie udało się wczytać raportu.</p>
        <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
        >
            Spróbuj ponownie
        </button>
    </ReportMessageCard>
)
