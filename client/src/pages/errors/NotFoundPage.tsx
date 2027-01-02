import React from 'react'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import { NotFoundState } from '../../components/common/ErrorState'

/** 404 – trasa „*” w App.tsx, czyli każdy adres, którego nie ma w aplikacji. */
const NotFoundPage: React.FC = () => (
    <div className="min-h-screen w-full bg-[#F9FAFB] font-segoe-ui antialiased">
        <SideBar />
        <TopBar />
        <main className="lg:ml-64 pt-(--app-header-h)">
            <div className="px-4 py-6 sm:px-8">
                <NotFoundState />
            </div>
        </main>
    </div>
)

export default NotFoundPage
