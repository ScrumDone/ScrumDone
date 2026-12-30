import React from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import ReportPageLayout, { ReportNotFound, ReportPageHeader } from '../../components/reports/ReportPageLayout'
import ReportPreviewFrame from '../../components/reports/previews/ReportPreviewFrame'
import { ReportExportContext } from '../../components/reports/previews/reportPreviewContext'
import { DEFAULT_SPRINT_COUNT, LIVE_REPORT_TYPES, SPRINT_COUNTS } from '../../components/reports/previews/reportTypes'

/**
 * Pełny widok raportu na aktualnych danych z API, w naturalnym rozmiarze (1032 px) i bez szarego tła wokół karty.
 * Na węższych ekranach <ReportPreviewFrame> zmniejsza go do szerokości strony. „Zapisz” otwiera SavedReportPage.
 * Wszystko, co opisuje świeży raport, jest w adresie: /reports/:reportType?userId=…&userId=…&name=…
 * albo ?projectId=…&sprints=6&name=…, albo ?sprintId=…&sprints=6&name=…, albo ?from=…&to=…&companyId=…&projectId=…&userId=…
 * (Co zostało zrobione; każdy z tych parametrów może nie wystąpić). Bez userId raport obejmuje wszystkie osoby.
 */
const ReportDetailsPage: React.FC = () => {
    const { reportType: reportTypeId } = useParams<{ reportType: string }>()
    const [searchParams] = useSearchParams()
    const reportType = LIVE_REPORT_TYPES.find((type) => type.id === reportTypeId)
    const Report = reportType?.Report
    const sprintCount = Number(searchParams.get('sprints'))
    const reportName = searchParams.get('name')?.trim() || reportType?.name || 'Raport'

    return (
        <ReportPageLayout>
            {reportType && Report ? (
                <>
                    <ReportPageHeader name={reportName}>Aktualne dane</ReportPageHeader>

                    <div className="mx-auto w-full max-w-[1032px]">
                        {/* Raport dokłada tu swoje dane do CSV i id do zapisu (ReportExportProvider). */}
                        <ReportExportContext.Provider value={{ name: reportName, getSections: null, reportId: null }}>
                            <ReportPreviewFrame bare>
                                <Report
                                    userIds={searchParams.getAll('userId')}
                                    projectId={searchParams.get('projectId') ?? ''}
                                    sprintId={searchParams.get('sprintId') ?? ''}
                                    sprintCount={SPRINT_COUNTS.includes(sprintCount) ? sprintCount : DEFAULT_SPRINT_COUNT}
                                    from={searchParams.get('from') ?? ''}
                                    to={searchParams.get('to') ?? ''}
                                    companyId={searchParams.get('companyId') ?? ''}
                                    userId={searchParams.get('userId') ?? ''}
                                />
                            </ReportPreviewFrame>
                        </ReportExportContext.Provider>
                    </div>
                </>
            ) : (
                <ReportNotFound>Link do raportu jest nieprawidłowy.</ReportNotFound>
            )}
        </ReportPageLayout>
    )
}

export default ReportDetailsPage
