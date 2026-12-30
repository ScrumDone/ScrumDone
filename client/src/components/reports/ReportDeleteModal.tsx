import React from 'react'

interface ReportDeleteModalProps {
    reportName: string
    isDeleting: boolean
    onClose: () => void
    onConfirm: () => void
}

/** Potwierdzenie usunięcia raportu. Fokus jest na „Anuluj”, żeby odruchowy Enter niczego nie usunął. */
const ReportDeleteModal: React.FC<ReportDeleteModalProps> = ({ reportName, isDeleting, onClose, onConfirm }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4" onClick={onClose}>
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-delete-title"
            className="w-full max-w-[440px] rounded-[14px] bg-white p-6 font-segoe-ui shadow-lg"
            onClick={(event) => event.stopPropagation()}
        >
            <h2 id="report-delete-title" className="text-lg leading-6 font-semibold text-slate-900">
                Usuń raport
            </h2>
            <p className="mt-2 wrap-break-word text-sm leading-5 text-slate-500">
                Czy na pewno chcesz usunąć raport „{reportName}”? Zniknie u wszystkich osób.
            </p>
            <div className="mt-6 flex justify-end gap-3">
                <button
                    type="button"
                    autoFocus
                    onClick={onClose}
                    disabled={isDeleting}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                    Anuluj
                </button>
                <button
                    type="button"
                    onClick={onConfirm}
                    disabled={isDeleting}
                    className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {isDeleting ? 'Usuwanie…' : 'Usuń'}
                </button>
            </div>
        </div>
    </div>
)

export default ReportDeleteModal
