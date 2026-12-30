import React from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import ReportPreviewFrame from '../../components/reports/previews/ReportPreviewFrame'
import { ReportExportContext } from '../../components/reports/previews/reportPreviewContext'
import { DEFAULT_SPRINT_COUNT, LIVE_REPORT_TYPES, SPRINT_COUNTS } from '../../components/reports/previews/reportTypes'

const BACK_LINK_CLASS = 'inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-900'

/**
 * Pełny widok raportu na aktualnych danych z API, w naturalnym rozmiarze (1032 px) i bez szarego tła wokół karty.
 * Na węższych ekranach <ReportPreviewFrame> zmniejsza go do szerokości strony.
 * Raporty nie są zapisywane, więc wszystko, co go opisuje, jest w adresie: /reports/:reportType?userId=…&userId=…&name=…
 * albo ?projectId=…&sprints=6&name=…, albo ?sprintId=…&sprints=6&name=…, albo ?from=…&to=…&companyId=…&projectId=…&userId=…
 * (Co zostało zrobione; każdy z tych parametrów może nie wystąpić). Bez userId raport obejmuje wszystkie osoby.
 */
const ReportDetailsPage: React.FC = () => {
    const { reportType: reportTypeId } = useParams<{ reportType: string }>()
    const [searchParams] = useSearchParams()
    const reportType = LIVE_REPORT_TYPES.find((type) => type.id === reportTypeId)
    const Report = reportType?.Report
    const sprintCount = Number(searchParams.get('sprints'))
    const reportName = searchParams.get('name') || reportType?.name || 'Raport'

    return (
        <div className="min-h-screen w-full bg-[#F9FAFB] print:min-h-0 print:bg-white">
            {/* W druku zostaje sam raport: bez menu, paska górnego i linku powrotu. */}
            <div className="print:hidden">
                <SideBar />
                <TopBar />
            </div>

            <main className="ml-64 pt-(--app-header-h) print:ml-0! print:pt-0!">
                <div className="mx-auto flex max-w-list min-w-0 flex-col px-4 py-6 sm:px-8 print:max-w-none print:p-0">
                    <div className="mb-4 print:hidden">
                        <Link to="/reports" className={BACK_LINK_CLASS}>
                            ← Powrót do raportów
                        </Link>
                    </div>

                    {reportType && Report ? (
                        <>
                            <div className="mb-4">
                                <h1 className="font-segoe-ui text-[1.5rem] leading-8 font-normal text-black antialiased">
                                    {reportName}
                                </h1>
                                <p className="mt-1 font-segoe-ui text-sm leading-5 text-slate-500 print:hidden">Aktualne dane</p>
                            </div>

                            <div className="mx-auto w-full min-w-0 max-w-[1032px]">
                                {/* Raport dokłada tu swoje dane do CSV (ReportExportProvider). */}
                                <ReportExportContext.Provider value={{ name: reportName, getSections: null }}>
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
                        <div className="rounded-[14px] border border-slate-200 bg-white px-6 py-10 text-center">
                            <h1 className="font-segoe-ui text-lg leading-6 font-semibold text-slate-900">Nie znaleziono raportu</h1>
                            <p className="mt-2 font-segoe-ui text-sm leading-5 text-slate-500">
                                Link do raportu jest nieprawidłowy.
                            </p>
                        </div>
                    )}
                </div>
            </main>
        </div>
    )
}

export default ReportDetailsPage
