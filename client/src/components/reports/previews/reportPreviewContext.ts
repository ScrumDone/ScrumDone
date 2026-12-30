import { createContext } from 'react'
import type { CsvSection } from '../../../utils/csv'

/**
 * true = raport pokazywany bez szarego tła i marginesu wokół karty (pełny widok raportu).
 * false = podgląd w popupie, z tłem jak w makiecie.
 */
export const ReportBareContext = createContext(false)

/** Dane do „Eksportuj” w pełnym widoku raportu. Null = podgląd w popupie (przykładowe dane, bez eksportu). */
export type ReportExport = {
    /** Nazwa raportu: do nazwy pliku CSV i tytułu PDF. */
    name: string
    /** Sekcje CSV z aktualnych danych raportu. Null, dopóki raport się nie wczytał. */
    getSections: (() => CsvSection[]) | null
    /** Id świeżego raportu do „Zapisz”. Null, dopóki raport się nie wczytał albo gdy jest już zapisany. */
    reportId: string | null
}

/** Propsy treści raportu, wspólnej dla świeżego i zapisanego. */
export type ReportContentProps<T> = {
    report: T
    /** Podany tylko przy świeżym raporcie – pokazuje „Zapisz”. */
    reportId?: string | undefined
}

export const ReportExportContext = createContext<ReportExport | null>(null)
