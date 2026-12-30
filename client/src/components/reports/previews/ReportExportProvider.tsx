import React, { useContext } from 'react'
import type { CsvSection } from '../../../utils/csv'
import { ReportExportContext } from './reportPreviewContext'

interface ReportExportProviderProps {
    /** Buduje sekcje CSV z danych, które raport właśnie pokazuje. */
    getSections: () => CsvSection[]
    /** Id świeżego raportu, który można zapisać. Brak = raport jest już zapisany. */
    reportId?: string | undefined
    children: React.ReactNode
}

/**
 * Dokłada dane raportu do eksportu. Nazwę raportu daje strona raportu (ReportDetailsPage).
 * Poza nią (np. w podglądzie) nie ma kontekstu, więc nic nie dokłada i „Eksportuj” zostaje nieaktywny.
 */
const ReportExportProvider: React.FC<ReportExportProviderProps> = ({ getSections, reportId, children }) => {
    const parent = useContext(ReportExportContext)
    if (!parent) return <>{children}</>
    return <ReportExportContext.Provider value={{ ...parent, getSections, reportId: reportId ?? null }}>{children}</ReportExportContext.Provider>
}

export default ReportExportProvider
