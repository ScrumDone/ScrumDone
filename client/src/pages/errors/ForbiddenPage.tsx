import React from 'react'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import { ForbiddenState } from '../../components/common/ErrorState'

/** 403 – brak uprawnień. Trasa /403; ten sam stan pokazuje TaskPage, gdy API zwróci 403. */
const ForbiddenPage: React.FC = () => (
    <div className="min-h-screen w-full bg-[#F9FAFB] font-segoe-ui antialiased">
        <SideBar />
        <TopBar />
        <main className="pt-(--app-header-h) lg:ml-64">
            <div className="px-4 py-6 sm:px-8">
                <ForbiddenState />
            </div>
        </main>
    </div>
)

export default ForbiddenPage
