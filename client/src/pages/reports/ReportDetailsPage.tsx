import React from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import ReportPreviewFrame from '../../components/reports/previews/ReportPreviewFrame'
import { LIVE_REPORT_TYPES } from '../../components/reports/previews/reportTypes'

const BACK_LINK_CLASS = 'inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-900'

/**
 * Pełny widok raportu na aktualnych danych z API, w naturalnym rozmiarze (1032 px) i bez szarego tła wokół karty.
 * Na węższych ekranach <ReportPreviewFrame> zmniejsza go do szerokości strony.
 * Raporty nie są zapisywane, więc wszystko, co go opisuje, jest w adresie: /reports/:reportType?projectId=…&projectId=…&name=…
 * Bez projectId raport obejmuje wszystkie projekty.
 */
const ReportDetailsPage: React.FC = () => {
    const { reportType: reportTypeId } = useParams<{ reportType: string }>()
    const [searchParams] = useSearchParams()
    const reportType = LIVE_REPORT_TYPES.find((type) => type.id === reportTypeId)
    const Report = reportType?.Report

    return (
        <div className="min-h-screen w-full bg-[#F9FAFB]">
            <SideBar />
            <TopBar />

            <main className="pt-(--app-header-h) lg:ml-64">
                <div className="mx-auto flex max-w-350 flex-col px-4 py-6 sm:px-8">
                    <div className="mb-4">
                        <Link to="/reports" className={BACK_LINK_CLASS}>
                            ← Powrót do raportów
                        </Link>
                    </div>

                    {reportType && Report ? (
                        <>
                            <div className="mb-4">
                                <h1 className="font-segoe-ui text-[1.5rem] leading-8 font-normal text-black antialiased">
                                    {searchParams.get('name') || reportType.name}
                                </h1>
                                <p className="mt-1 font-segoe-ui text-sm leading-5 text-slate-500">Aktualne dane</p>
                            </div>

                            <div className="mx-auto w-full max-w-[1032px]">
                                <ReportPreviewFrame bare>
                                    <Report projectIds={searchParams.getAll('projectId')} />
                                </ReportPreviewFrame>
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
