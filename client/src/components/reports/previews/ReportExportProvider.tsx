import React, { useContext } from 'react'
import type { CsvSection } from '../../../utils/csv'
import { ReportExportContext } from './reportPreviewContext'

interface ReportExportProviderProps {
    /** Buduje sekcje CSV z danych, które raport właśnie pokazuje. */
    getSections: () => CsvSection[]
    children: React.ReactNode
}

/**
 * Dokłada dane raportu do eksportu. Nazwę raportu daje strona raportu (ReportDetailsPage).
 * Poza nią (np. w podglądzie) nie ma kontekstu, więc nic nie dokłada i „Eksportuj” zostaje nieaktywny.
 */
const ReportExportProvider: React.FC<ReportExportProviderProps> = ({ getSections, children }) => {
    const parent = useContext(ReportExportContext)
    if (!parent) return <>{children}</>
    return <ReportExportContext.Provider value={{ ...parent, getSections }}>{children}</ReportExportContext.Provider>
}

export default ReportExportProvider
