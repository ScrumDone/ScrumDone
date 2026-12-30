import React from 'react'
import { useParams } from 'react-router-dom'
import { ApiError } from '../../api/client'
import ReportPageLayout, { ReportNotFound, ReportPageHeader } from '../../components/reports/ReportPageLayout'
import ReportPreviewFrame from '../../components/reports/previews/ReportPreviewFrame'
import { ReportErrorCard, ReportLoadingCard } from '../../components/reports/previews/ReportStateCards'
import { formatDateTime } from '../../components/reports/previews/reportFormat'
import { ReportExportContext } from '../../components/reports/previews/reportPreviewContext'
import { renderSavedReport } from '../../components/reports/previews/savedReportViews'
import { useSavedReport } from '../../hooks/reports/useSavedReports'

const STATE_CARD = { title: 'Zapisany raport', subtitle: 'Dane z dnia utworzenia' }

/** Zapisany raport: dane z chwili utworzenia, a nie aktualne. */
const SavedReportPage: React.FC = () => {
    const { reportId = '' } = useParams<{ reportId: string }>()
    const { data: report, isLoading, error, refetch } = useSavedReport(reportId)
    // 400 = w adresie jest coś, co nie jest id raportu.
    const isMissing = error instanceof ApiError && (error.status === 404 || error.status === 400)

    if (!report && isMissing) {
        return (
            <ReportPageLayout>
                <ReportNotFound>Raport został usunięty albo link jest nieprawidłowy.</ReportNotFound>
            </ReportPageLayout>
        )
    }

    return (
        <ReportPageLayout>
            {report && (
                <ReportPageHeader name={report.name}>
                    Dane z {formatDateTime(report.createdAt)}
                    {report.author && ` • ${report.author.name}`}
                </ReportPageHeader>
            )}
            <div className="mx-auto w-full max-w-[1032px]">
                <ReportExportContext.Provider value={{ name: report?.name ?? '', getSections: null, reportId: null }}>
                    <ReportPreviewFrame bare>
                        {report ? (
                            renderSavedReport(report)
                        ) : isLoading ? (
                            <ReportLoadingCard {...STATE_CARD} />
                        ) : (
                            <ReportErrorCard {...STATE_CARD} onRetry={() => void refetch()} />
                        )}
                    </ReportPreviewFrame>
                </ReportExportContext.Provider>
            </div>
        </ReportPageLayout>
    )
}

export default SavedReportPage
