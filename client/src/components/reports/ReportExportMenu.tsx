import React, { useEffect, useRef, useState } from 'react'
import { ArrowDownTrayIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { buildCsv, csvDate, downloadCsv, toFileSlug } from '../../utils/csv'
import type { ReportExport } from './previews/reportPreviewContext'

const BUTTON_CLASS =
    'inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 text-[14px] text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
const ITEM_CLASS =
    'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'

/**
 * Drukuje stronę. W oknie drukowania przeglądarka ma „Zapisz jako PDF”, a domyślną nazwę pliku bierze z tytułu strony,
 * więc na czas drukowania tytuł to nazwa raportu z datą.
 */
function printReport(name: string) {
    const previousTitle = document.title
    const restore = () => {
        document.title = previousTitle
    }
    document.title = `${name} – ${csvDate(new Date().toISOString())}`
    window.addEventListener('afterprint', restore, { once: true })
    window.print()
}

/** Przycisk „Eksportuj” z menu: CSV i druk / PDF. Tylko w pełnym widoku raportu. */
const ReportExportMenu: React.FC<{ exportData: ReportExport }> = ({ exportData }) => {
    const [isOpen, setIsOpen] = useState(false)
    const containerRef = useRef<HTMLDivElement>(null)
    const { name, getSections } = exportData

    useEffect(() => {
        if (!isOpen) return
        const close = (event: MouseEvent | KeyboardEvent) => {
            if (event instanceof KeyboardEvent ? event.key === 'Escape' : !containerRef.current?.contains(event.target as Node)) {
                setIsOpen(false)
            }
        }
        document.addEventListener('mousedown', close)
        document.addEventListener('keydown', close)
        return () => {
            document.removeEventListener('mousedown', close)
            document.removeEventListener('keydown', close)
        }
    }, [isOpen])

    const exportCsv = () => {
        setIsOpen(false)
        if (!getSections) return
        downloadCsv(`${toFileSlug(name)}-${csvDate(new Date().toISOString())}.csv`, buildCsv(getSections()))
    }

    const print = () => {
        setIsOpen(false)
        printReport(name)
    }

    return (
        <div ref={containerRef} className="relative print:hidden">
            <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                disabled={!getSections}
                onClick={() => setIsOpen((open) => !open)}
                className={BUTTON_CLASS}
            >
                Eksportuj
            </button>
            {isOpen && (
                <div
                    role="menu"
                    className="absolute right-0 top-full z-20 mt-1 w-60 overflow-hidden rounded-[10px] border border-slate-200 bg-white py-1 shadow-lg"
                >
                    <button type="button" role="menuitem" onClick={exportCsv} className={ITEM_CLASS}>
                        <ArrowDownTrayIcon aria-hidden="true" className="h-4 w-4 text-slate-500" />
                        Pobierz CSV
                    </button>
                    <button type="button" role="menuitem" onClick={print} className={ITEM_CLASS}>
                        <PrinterIcon aria-hidden="true" className="h-4 w-4 text-slate-500" />
                        Drukuj / zapisz jako PDF
                    </button>
                </div>
            )}
        </div>
    )
}

export default ReportExportMenu
