import React from 'react'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import WelcomePageTask from '../../components/homepage/WelcomePageTask'
import NewsFeed from '../../components/homepage/NewsFeed'
import ProjectsOverview from '../../components/projects/ProjectsOverview'
import { useAssignments } from '../../hooks/assignments/useAssignments'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import type { Assignment } from '../../types/assignment'; 
import { useState} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react'; 
import { useNavigate } from 'react-router-dom'

const HomePage: React.FC = () => {
    const navigate = useNavigate()
    const { currentUserId, isLoading: isCurrentUserLoading } = useCurrentUser()
    // 1. Obliczamy datę
    const today = new Date().toISOString().split('T')[0];

    const [currentPage, setCurrentPage] = useState(1)
    // Bez currentUserId nie pobieramy zadań — inaczej na chwilę wróciłyby zadania wszystkich.
    const canFetchAssignments = Boolean(currentUserId)

    // 2. Pobieramy zadania na dziś tylko dla zalogowanej osoby
    const { data: assignments, isLoading: isAssignmentsLoading } = useAssignments({
        DueFrom: `${today}T00:00:00Z`, 
        DueTo: `${today}T23:59:59Z`,
        ExcludeNoDeadline: true,
        Page: currentPage,
        Limit: 3, // Ustawiamy limit na 3
        ...(currentUserId ? { AssigneeIds: [currentUserId] } : {}),
    }, canFetchAssignments);

    const isLoading = isCurrentUserLoading || !canFetchAssignments || isAssignmentsLoading

    // 3. Przypisujemy wyniki (API zwraca już tylko zadania tej osoby na dziś)
    const todaysTasks = assignments?.items || [];

    const hasNextPage = assignments?.hasNextPage ?? false;
    const hasPreviousPage = assignments?.hasPreviousPage ?? false;
    const showPagination = hasPreviousPage || hasNextPage || currentPage > 1;

    return (
        <div className="min-h-screen w-full bg-[#F9FAFB]">
            <SideBar />
            <TopBar />

            <main className="lg:ml-64 pt-(--app-header-h)">
                <div className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-list 3xl:max-w-list-wide flex-col px-4 py-4 sm:px-8 sm:py-6">
                    <h1 className="font-segoe-ui text-black text-[1.5rem] leading-8 font-normal tracking-[0em] antialiased mb-4 sm:mb-6">Strona Główna</h1>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
                        <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
                            <h1 className="font-segoe-ui text-slate-800 text-[1.125rem] leading-7 font-normal tracking-[0em] antialiased mb-4 sm:mb-6">
                                Dzisiaj
                            </h1>
                            <div className="flex flex-col gap-3">
                                {isLoading ? (
                                    <p className="text-sm text-slate-500">Pobieranie zadań...</p>
                                ) : (
                                    <>
                                        {/* Lista zadań */}
                                        {todaysTasks.length > 0 ? todaysTasks.map((task: Assignment) => {
                                            const user = task.assignees?.[0];
                                            const fullName = user ? user.name : "Nieprzypisany";
                                            const initials = user
                                                ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
                                                : "??";

                                            return (
                                                <WelcomePageTask
                                                    key={task.id}
                                                    taskName={task.name}
                                                    projectName={task.projectName || "Brak projektu"}
                                                    initials={initials}
                                                    fullName={fullName}
                                                    colorVariant="red"
                                                    dotColorVariant="red"
                                                    badgeColorVariant="red"
                                                    isBlocked={false}
                                                    onClick={() => navigate(`/task/${task.id}`)}
                                                />
                                            );
                                        }) : (
                                            <p className="text-sm text-slate-500">Brak zadań na dzisiaj!</p>
                                        )}

                                        {/* Paginacja */}
                                        {showPagination && (
                                        <div className="flex items-center justify-between mt-4 border-t border-gray-100 pt-3">
                                            <button
                                                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                                disabled={currentPage <= 1 || isLoading}
                                                className="flex items-center gap-1 text-sm text-slate-600 hover:text-black disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                            >
                                                <ChevronLeft className="w-4 h-4" />
                                                Poprzednia
                                            </button>

                                            <span className="text-xs font-medium text-slate-400">Strona {currentPage}</span>

                                            <button
                                                onClick={() => setCurrentPage(prev => prev + 1)}
                                                disabled={!hasNextPage || isLoading}
                                                className="flex items-center gap-1 text-sm text-slate-600 hover:text-black disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                            >
                                                Następna
                                                <ChevronRight className="w-4 h-4" />
                                            </button>
                                        </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                        <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
                            <h1 className="font-segoe-ui text-slate-800 text-[1.125rem] leading-7 font-normal tracking-[0em] antialiased mb-4 sm:mb-6">
                                Aktualności
                            </h1>
                            <NewsFeed />
                        </div>
                        <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
                            <h1 className="font-segoe-ui text-slate-800 text-[1.125rem] leading-7 font-normal tracking-[0em] antialiased mb-4 sm:mb-6">
                                Projekty
                            </h1>
                            <ProjectsOverview />
                        </div>
                    </div>
                </div>
            </main>
        </div>
    )
}

export default HomePage
