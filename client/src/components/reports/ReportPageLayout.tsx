import React from 'react'
import { Link } from 'react-router-dom'
import SideBar from '../layout/SideBar'
import TopBar from '../layout/TopBar'

/** Strona pojedynczego raportu: menu, pasek górny i powrót. W druku zostaje sam raport. */
const ReportPageLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="min-h-screen w-full bg-[#F9FAFB] print:min-h-0 print:bg-white">
        <div className="print:hidden">
            <SideBar />
            <TopBar />
        </div>

        <main className="pt-(--app-header-h) lg:ml-64 print:ml-0! print:pt-0!">
            <div className="mx-auto flex max-w-350 flex-col px-4 py-6 sm:px-8 print:max-w-none print:p-0">
                <div className="mb-4 print:hidden">
                    <Link to="/reports" className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-900">
                        ← Powrót do raportów
                    </Link>
                </div>
                {children}
            </div>
        </main>
    </div>
)

export const ReportPageHeader: React.FC<{ name: string; children: React.ReactNode }> = ({ name, children }) => (
    <div className="mb-4">
        <h1 className="font-segoe-ui text-[1.5rem] leading-8 font-normal wrap-break-word text-black antialiased">{name}</h1>
        <p className="mt-1 font-segoe-ui text-sm leading-5 text-slate-500 print:hidden">{children}</p>
    </div>
)

export const ReportNotFound: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="rounded-[14px] border border-slate-200 bg-white px-6 py-10 text-center">
        <h1 className="font-segoe-ui text-lg leading-6 font-semibold text-slate-900">Nie znaleziono raportu</h1>
        <p className="mt-2 font-segoe-ui text-sm leading-5 text-slate-500">{children}</p>
    </div>
)

export default ReportPageLayout
