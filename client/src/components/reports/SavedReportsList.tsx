import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeftIcon, ChevronRightIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useDeleteReport, useSavedReports } from '../../hooks/reports/useSavedReports'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import { toastApiError } from '../../lib/apiErrorMessage'
import { showToast } from '../../lib/toast'
import type { SavedReportSummary } from '../../types/report'
import ReportDeleteModal from './ReportDeleteModal'
import { formatDateTime } from './previews/reportFormat'

const PAGE_SIZE = 10
const MESSAGE_CLASS = 'rounded-[14px] border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500'
const PAGE_BUTTON_CLASS =
    'flex cursor-pointer items-center gap-1 text-slate-700 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30'

/** Zapisane raporty wszystkich osób, od najnowszego. „Usuń” jest tylko przy własnych. */
const SavedReportsList: React.FC = () => {
    const [page, setPage] = useState(1)
    const [toDelete, setToDelete] = useState<SavedReportSummary | null>(null)
    const { data, isLoading, isError, refetch } = useSavedReports(page, PAGE_SIZE)
    const { mutate: remove, isPending: isDeleting } = useDeleteReport()
    const { currentUserId } = useCurrentUser()

    const confirmDelete = () => {
        if (!toDelete) return
        remove(toDelete.id, {
            onSuccess: () => {
                showToast('Raport usunięty.', 'success')
                // Usunięty ostatni raport ze strony: bez cofnięcia zostałaby pusta strona.
                if (data?.items.length === 1 && page > 1) setPage(page - 1)
            },
            onError: (error) => toastApiError(error, 'Nie udało się usunąć raportu.'),
            onSettled: () => setToDelete(null),
        })
    }

    if (isLoading) return <p role="status" className={MESSAGE_CLASS}>Ładowanie raportów...</p>
    if (isError && !data) {
        return (
            <div role="alert" className={MESSAGE_CLASS}>
                Nie udało się wczytać raportów.{' '}
                <button type="button" onClick={() => void refetch()} className="cursor-pointer text-sky-700 hover:underline">
                    Spróbuj ponownie
                </button>
            </div>
        )
    }
    if (!data || data.totalCount === 0) {
        return (
            <p className={MESSAGE_CLASS}>
                Nie ma jeszcze zapisanych raportów. Kliknij „Wygeneruj raport”, a potem „Zapisz” przy gotowym raporcie.
            </p>
        )
    }

    return (
        <>
            <ul className="overflow-hidden rounded-[14px] border border-slate-200 bg-white font-segoe-ui">
                {data.items.map((report) => (
                    <li key={report.id} className="flex items-center gap-4 border-b border-slate-100 px-5 py-3.5 last:border-b-0">
                        <div className="min-w-0 flex-1">
                            <Link
                                to={`/reports/saved/${report.id}`}
                                className="wrap-break-word text-[15px] leading-6 text-slate-900 hover:text-sky-700 hover:underline"
                            >
                                {report.name}
                            </Link>
                            <p className="text-[13px] leading-5 text-slate-500">
                                {report.author?.name ?? 'Usunięty użytkownik'} • {formatDateTime(report.createdAt)}
                            </p>
                        </div>
                        {report.author && report.author.id === currentUserId && (
                            <button
                                type="button"
                                aria-label={`Usuń raport ${report.name}`}
                                title="Usuń"
                                onClick={() => setToDelete(report)}
                                className="shrink-0 cursor-pointer rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                                <TrashIcon aria-hidden="true" className="h-5 w-5" />
                            </button>
                        )}
                    </li>
                ))}
            </ul>

            {data.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm">
                    <button type="button" onClick={() => setPage(page - 1)} disabled={page <= 1} className={PAGE_BUTTON_CLASS}>
                        <ChevronLeftIcon aria-hidden="true" className="h-4 w-4" />
                        Poprzednia
                    </button>
                    <span className="text-[13px] text-slate-500">
                        Strona {page} z {data.totalPages}
                    </span>
                    <button
                        type="button"
                        onClick={() => setPage(page + 1)}
                        disabled={page >= data.totalPages}
                        className={PAGE_BUTTON_CLASS}
                    >
                        Następna
                        <ChevronRightIcon aria-hidden="true" className="h-4 w-4" />
                    </button>
                </div>
            )}

            {toDelete && (
                <ReportDeleteModal
                    reportName={toDelete.name}
                    isDeleting={isDeleting}
                    onClose={() => setToDelete(null)}
                    onConfirm={confirmDelete}
                />
            )}
        </>
    )
}

export default SavedReportsList
