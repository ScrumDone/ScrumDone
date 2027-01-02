
import React from 'react'
import { Link, NavLink } from 'react-router-dom'
import {
  HomeIcon,
  CalendarIcon,
    BriefcaseIcon,
  BuildingOffice2Icon,
    DocumentChartBarIcon,
    FolderIcon
} from '@heroicons/react/24/outline'
import { useManagerAccess } from '../../hooks/users/useManagerAccess'

const SideBar: React.FC = () => {
        const isManager = useManagerAccess() === 'allowed'
        const navItems: NavItemConfig[] = [
                { key: 'home', icon: HomeIcon, label: 'Strona główna', url : '/' },
                { key: 'calendar', icon: CalendarIcon, label: 'Kalendarz', url : '/calendar' },
                { key: 'projects', icon: BriefcaseIcon, label: 'Projekty', url : '/projects' },
                ...(isManager ? [{ key: 'companies' as const, icon: BuildingOffice2Icon, label: 'Firmy', url : '/companies' }] : []),
                ...(isManager ? [{ key: 'reports' as const, icon: DocumentChartBarIcon, label: 'Raporty', url : '/reports' }] : []),
                { key: 'files', icon: FolderIcon, label: 'Pliki', url : '/files'},
        ]

    return (
        <aside className="fixed inset-y-0 left-0 h-screen w-64 overflow-hidden border-r border-slate-200 bg-white">
            <div className="h-full flex flex-col">
                <div className="flex h-(--app-header-h) items-center border-b border-slate-200 px-6">
                    <Link to="/login" className="flex gap-2">
                        <h1 className="font-segoe-ui text-scrumdone-blue-main text-[1rem] leading-6 font-normal tracking-[0em] antialiased">scrum</h1>
                        <h1 className="font-segoe-ui text-black text-[1rem] leading-6 font-normal tracking-[0em] antialiased">done</h1>
                    </Link>
                </div>

                <nav className="flex-1 px-4 py-6 flex flex-col gap-1">
                    {navItems.map((item) => (
                        <NavItem
                            key={item.key}
                            icon={item.icon}
                            label={item.label}
                            to={item.url}
                            end={item.url === '/'}
                        />
                    ))}
                </nav>
            </div>
        </aside>
    )
}

type NavItemKey = 'home' | 'calendar' | 'projects' | 'companies' | 'reports' | 'files'

interface NavItemConfig {
    key: NavItemKey
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
    label: string
    url: string
}

interface NavItemProps {
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
    label: string
    to: string
    end: boolean
}

const NavItem: React.FC<NavItemProps> = ({ icon: Icon, label, to, end }) => {
    return (
        <NavLink
            to={to}
            end={end}
            className={({ isActive }) =>
                `group flex w-full items-center gap-3 rounded-md p-3 text-left transition-colors ${isActive ? 'bg-scrumdone-blue-200' : 'hover:bg-slate-50'}`
            }
        >
            {({ isActive }) => (
                <>
                    <Icon className={`w-5 h-5 transition-colors ${isActive ? 'text-scrumdone-blue-main' : 'text-slate-600'}`} strokeWidth={2} />
                    <span className={`font-segoe-ui text-[1rem] leading-6 font-normal tracking-[0em] ${isActive ? 'text-scrumdone-blue-main' : 'text-slate-700'}`}>
                        {label}
                    </span>
                </>
            )}
        </NavLink>
    )
}

export default SideBar