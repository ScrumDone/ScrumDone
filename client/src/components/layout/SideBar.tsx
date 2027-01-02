
import React, { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import {
  Bars3Icon,
  XMarkIcon,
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
        // Tylko poniżej 1024 px (lg): menu jest schowane i wysuwa się nad treść. Od lg jest widoczne zawsze.
        const [isOpen, setIsOpen] = useState(false)
        const openButtonRef = useRef<HTMLButtonElement>(null)
        const closeButtonRef = useRef<HTMLButtonElement>(null)
        const close = () => setIsOpen(false)

        useEffect(() => {
                if (!isOpen) return
                const openButton = openButtonRef.current
                const handleKeyDown = (event: KeyboardEvent) => {
                        if (event.key === 'Escape') setIsOpen(false)
                }
                document.addEventListener('keydown', handleKeyDown)
                closeButtonRef.current?.focus()
                return () => {
                        document.removeEventListener('keydown', handleKeyDown)
                        openButton?.focus()
                }
        }, [isOpen])

        const navItems: NavItemConfig[] = [
                { key: 'home', icon: HomeIcon, label: 'Strona główna', url : '/' },
                { key: 'calendar', icon: CalendarIcon, label: 'Kalendarz', url : '/calendar' },
                { key: 'projects', icon: BriefcaseIcon, label: 'Projekty', url : '/projects' },
                ...(isManager ? [{ key: 'companies' as const, icon: BuildingOffice2Icon, label: 'Firmy', url : '/companies' }] : []),
                ...(isManager ? [{ key: 'reports' as const, icon: DocumentChartBarIcon, label: 'Raporty', url : '/reports' }] : []),
                { key: 'files', icon: FolderIcon, label: 'Pliki', url : '/files'},
        ]

    return (
        <>
        <button
            ref={openButtonRef}
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Otwórz menu"
            aria-expanded={isOpen}
            aria-controls="main-menu"
            className="fixed left-3 top-4 z-31 rounded-md p-2 text-slate-700 hover:bg-slate-100 lg:hidden print:hidden"
        >
            <Bars3Icon className="h-6 w-6" aria-hidden="true" />
        </button>
        {isOpen && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" aria-hidden="true" onClick={close} />}
        <aside
            id="main-menu"
            className={`fixed inset-y-0 left-0 z-40 w-64 overflow-hidden border-r border-slate-200 bg-white duration-200 lg:visible lg:z-auto lg:translate-x-0 ${isOpen ? 'translate-x-0 transition-[translate]' : 'invisible -translate-x-full transition-[translate,visibility]'}`}
        >
            <div className="h-full flex flex-col">
                <div className="flex h-(--app-header-h) shrink-0 items-center justify-between border-b border-slate-200 px-6">
                    <Link to="/" onClick={close} className="flex gap-2">
                        <h1 className="font-segoe-ui text-scrumdone-blue-main text-[1rem] leading-6 font-normal tracking-[0em] antialiased">scrum</h1>
                        <h1 className="font-segoe-ui text-black text-[1rem] leading-6 font-normal tracking-[0em] antialiased">done</h1>
                    </Link>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={close}
                        aria-label="Zamknij menu"
                        className="-mr-3 rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                    >
                        <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                    </button>
                </div>

                <nav className="flex-1 overflow-y-auto px-4 py-6 flex flex-col gap-1">
                    {navItems.map((item) => (
                        <NavItem
                            key={item.key}
                            icon={item.icon}
                            label={item.label}
                            to={item.url}
                            end={item.url === '/'}
                            onClick={close}
                        />
                    ))}
                </nav>
            </div>
        </aside>
        </>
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
    onClick: () => void
}

const NavItem: React.FC<NavItemProps> = ({ icon: Icon, label, to, end, onClick }) => {
    return (
        <NavLink
            to={to}
            end={end}
            onClick={onClick}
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