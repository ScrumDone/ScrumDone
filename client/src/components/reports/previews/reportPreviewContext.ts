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
}

export const ReportExportContext = createContext<ReportExport | null>(null)
