import React, { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import { useUsers } from '../../hooks/users/useUsers'

const PAGE_SIZE = 10

function peopleLabel(count: number) {
    const mod10 = count % 10
    const mod100 = count % 100
    if (count === 1) return 'osoba'
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'osoby'
    return 'osób'
}

const AdminUsersTable: React.FC = () => {
    const [page, setPage] = useState(1)
    const { data, isLoading, isError } = useUsers(page, PAGE_SIZE)

    const users = data?.items ?? []
    const totalPages = data?.totalPages ?? 0
    const totalCount = data?.totalCount ?? 0
    const hasNextPage = data?.hasNextPage ?? false
    const hasPreviousPage = data?.hasPreviousPage ?? false
    const showPagination = hasPreviousPage || hasNextPage || page > 1

    return (
        <section className="mt-6 max-w-[880px] rounded-[14px] border border-[#E5E7EB] bg-white p-6">
            <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-segoe-ui text-[16px] leading-6 font-semibold text-[#0A0A0A] antialiased">
                    Użytkownicy
                </h2>
                {totalCount > 0 && (
                    <p className="font-segoe-ui text-[13px] leading-5 text-[#64748B]">
                        {totalCount} {peopleLabel(totalCount)}
                    </p>
                )}
            </div>

            {isLoading ? (
                <p className="mt-6 font-segoe-ui text-[14px] leading-5 text-[#64748B]">Ładowanie użytkowników...</p>
            ) : isError ? (
                <p className="mt-6 font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                    Nie udało się pobrać listy użytkowników.
                </p>
            ) : users.length === 0 ? (
                <p className="mt-6 font-segoe-ui text-[14px] leading-5 text-[#64748B]">Brak użytkowników.</p>
            ) : (
                <div className="mt-6 overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-[#E5E7EB]">
                                <th className="pb-3 font-segoe-ui text-[13px] font-semibold leading-5 text-[#64748B]">
                                    Imię
                                </th>
                                <th className="pb-3 font-segoe-ui text-[13px] font-semibold leading-5 text-[#64748B]">
                                    Id
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map((user) => (
                                <tr key={user.id} className="border-b border-[#F1F5F9] last:border-b-0">
                                    <td className="py-3 font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                        {user.name}
                                    </td>
                                    <td className="py-3 font-segoe-ui text-[13px] leading-5 text-[#94A3B8]">
                                        <span className="font-mono" title={user.id}>
                                            {user.id}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {showPagination && (
                <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-4">
                    <button
                        type="button"
                        onClick={() => setPage((current) => Math.max(current - 1, 1))}
                        disabled={!hasPreviousPage || isLoading}
                        className="flex items-center gap-1 font-segoe-ui text-[14px] leading-5 text-[#334155] transition-colors hover:text-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        <ChevronLeftIcon className="h-4 w-4" />
                        Poprzednia
                    </button>

                    <span className="font-segoe-ui text-[13px] leading-5 text-[#94A3B8]">
                        Strona {page}
                        {totalPages > 0 ? ` z ${totalPages}` : ''}
                    </span>

                    <button
                        type="button"
                        onClick={() => setPage((current) => current + 1)}
                        disabled={!hasNextPage || isLoading}
                        className="flex items-center gap-1 font-segoe-ui text-[14px] leading-5 text-[#334155] transition-colors hover:text-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        Następna
                        <ChevronRightIcon className="h-4 w-4" />
                    </button>
                </div>
            )}
        </section>
    )
}

export default AdminUsersTable
