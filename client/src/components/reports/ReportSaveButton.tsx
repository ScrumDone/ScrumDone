import React from 'react'
import { useNavigate } from 'react-router-dom'
import { REPORT_NAME_MAX_LENGTH } from '../../api/reports'
import { useSaveReport } from '../../hooks/reports/useSavedReports'
import { toastApiError } from '../../lib/apiErrorMessage'
import { showToast } from '../../lib/toast'

interface ReportSaveButtonProps {
    /** Id raportu, który właśnie widać – zapisują się dokładnie te liczby. */
    reportId: string
    name: string
}

/** „Zapisz” obok „Eksportuj”. Po zapisie otwiera zapisaną wersję, więc raportu nie da się zapisać dwa razy. */
const ReportSaveButton: React.FC<ReportSaveButtonProps> = ({ reportId, name }) => {
    const navigate = useNavigate()
    const { mutate: save, isPending } = useSaveReport()

    const handleSave = () =>
        save(
            // Nazwa z ręcznie zmienionego adresu może być dłuższa, niż przyjmuje backend.
            { reportId, name: name.trim().slice(0, REPORT_NAME_MAX_LENGTH) },
            {
                onSuccess: () => {
                    showToast('Raport zapisany.', 'success')
                    navigate(`/reports/saved/${reportId}`, { replace: true })
                },
                onError: (error) => toastApiError(error, 'Nie udało się zapisać raportu.'),
            },
        )

    return (
        <button
            type="button"
            onClick={handleSave}
            disabled={isPending}
            className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-scrumdone-blue-main px-4 text-[14px] text-white hover:bg-[#00A0DD] disabled:cursor-not-allowed disabled:opacity-50"
        >
            {isPending ? 'Zapisywanie…' : 'Zapisz'}
        </button>
    )
}

export default ReportSaveButton
