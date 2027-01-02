import React, { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { getApiErrorMessage, toastApiError } from '../../lib/apiErrorMessage'
import { getRoles, type AuthRole } from '../../api/auth'
import { useUsers } from '../../hooks/users/useUsers'
import { useUserRoles } from '../../hooks/users/useUserRoles'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import {
    useAdminUpdateUser,
    useBlockUser,
    useSetUserRoles,
    useUnblockUser,
} from '../../hooks/users/useAdminUserMutations'
import type { UserSummary, UserUpdateAsAdminDto } from '../../types/user'
import { getEnterToSubmitProps } from '../../utils/enterToSubmit'

const PAGE_SIZE = 10
const NAME_MAX_LENGTH = 50
const USERNAME_MAX_LENGTH = 50
const EMAIL_MAX_LENGTH = 128
const IDENTITY_USERNAME_PATTERN = /^[a-zA-Z0-9._@+-]+$/

const ROLE_LABELS: Record<string, string> = {
    Admin: 'Admin',
    ProjectManager: 'Project Manager',
    StandardUser: 'Standard User',
}

const ROLE_ORDER = ['Admin', 'ProjectManager', 'StandardUser']

const ADMIN_ROLE_NAME = 'Admin'
const SELF_ADMIN_MESSAGE = 'Nie możesz odebrać sobie roli Admin.'

const fieldClassName = (invalid: boolean) =>
    `h-11 w-full rounded-[10px] border bg-white px-3 font-segoe-ui text-[14px] text-[#0A0A0A] outline-none placeholder:text-[#94A3B8] ${
        invalid ? 'border-[#e7000b] focus:border-[#e7000b]' : 'border-[#E2E8F0] focus:border-[#00BFFF]'
    }`

const primaryButtonClassName =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-[#00BFFF] px-4 font-segoe-ui text-[14px] leading-5 font-semibold text-white transition-colors hover:bg-[#00A8E0] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-[#00BFFF]'

const secondaryButtonClassName =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white px-4 font-segoe-ui text-[14px] leading-5 font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60'

const dangerButtonClassName =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-[#e7000b] px-4 font-segoe-ui text-[14px] leading-5 font-semibold text-white transition-colors hover:bg-[#c10007] disabled:cursor-not-allowed disabled:opacity-60'

const actionButtonClassName =
    'font-segoe-ui text-[13px] leading-5 text-[#00BFFF] hover:text-[#00A8E0] disabled:cursor-not-allowed disabled:opacity-50'

function peopleLabel(count: number) {
    const mod10 = count % 10
    const mod100 = count % 100
    if (count === 1) return 'osoba'
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'osoby'
    return 'osób'
}

function roleLabel(name: string) {
    return ROLE_LABELS[name] ?? name
}

function sortRoles(roles: AuthRole[]) {
    return [...roles].sort((left, right) => {
        const leftIndex = ROLE_ORDER.indexOf(left.name)
        const rightIndex = ROLE_ORDER.indexOf(right.name)

        if (leftIndex === -1 && rightIndex === -1) {
            return left.name.localeCompare(right.name)
        }

        if (leftIndex === -1) return 1
        if (rightIndex === -1) return -1
        return leftIndex - rightIndex
    })
}

function isValidEmail(value: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function apiMessage(error: unknown): string {
    // 4xx niesie konkretny powód (np. zajęty login). Błąd serwera albo brak sieci – polski komunikat zamiast „HTTP 500”.
    if (error instanceof ApiError && error.status < 500) return error.message
    return getApiErrorMessage(error, 'Nie udało się zapisać zmian.')
}

/** Błąd zapisu ról. Blokadę „nie odbieraj sobie Admina” backend zwraca po angielsku – tłumaczymy ją. */
function rolesSaveMessage(error: unknown): string {
    if (error instanceof ApiError && error.status === 400 && /own Admin role/i.test(error.message)) {
        return SELF_ADMIN_MESSAGE
    }
    return apiMessage(error)
}

type OverlayProps = {
    title: string
    onClose: () => void
    children: React.ReactNode
    /** Z getEnterToSubmitProps. Brak = Enter nic nie robi (np. przy blokadzie użytkownika). */
    enterToSubmit?: ReturnType<typeof getEnterToSubmitProps>
}

const Overlay: React.FC<OverlayProps> = ({ title, onClose, children, enterToSubmit }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true" {...enterToSubmit}>
        <div className="w-full max-w-[480px] rounded-[14px] border border-[#E5E7EB] bg-white p-6 shadow-lg">
            <div className="mb-5 flex items-start justify-between gap-4">
                <h3 className="font-segoe-ui text-[16px] leading-6 font-semibold text-[#0A0A0A]">{title}</h3>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded p-1 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0A0A0A]"
                    aria-label="Zamknij"
                >
                    <XMarkIcon className="h-5 w-5" />
                </button>
            </div>
            {children}
        </div>
    </div>
)

const AdminUsersTable: React.FC = () => {
    const [page, setPage] = useState(1)
    const { data, isLoading, isError } = useUsers(page, PAGE_SIZE)
    const { mutate: updateUser, isPending: isUpdating } = useAdminUpdateUser()
    const { mutate: blockSelectedUser, isPending: isBlocking } = useBlockUser()
    const { mutate: unblockSelectedUser, isPending: isUnblocking } = useUnblockUser()
    const { mutate: saveRoles, isPending: isSavingRoles } = useSetUserRoles()

    const { data: roles = [] } = useQuery({
        queryKey: ['auth', 'roles'],
        queryFn: getRoles,
    })
    const orderedRoles = sortRoles(roles)

    const [editingUser, setEditingUser] = useState<UserSummary | null>(null)
    const [editName, setEditName] = useState('')
    const [editUserName, setEditUserName] = useState('')
    const [editEmail, setEditEmail] = useState('')
    const [editNameError, setEditNameError] = useState<string | null>(null)
    const [editUserNameError, setEditUserNameError] = useState<string | null>(null)
    const [editEmailError, setEditEmailError] = useState<string | null>(null)
    const [editFormError, setEditFormError] = useState<string | null>(null)

    const [blockingUser, setBlockingUser] = useState<UserSummary | null>(null)
    const [blockError, setBlockError] = useState<string | null>(null)

    const [rolesUser, setRolesUser] = useState<UserSummary | null>(null)
    /** null = użytkownik jeszcze nic nie zmienił, więc zaznaczone są obecne role z API. */
    const [selectedRoleIds, setSelectedRoleIds] = useState<string[] | null>(null)
    const [rolesError, setRolesError] = useState<string | null>(null)
    /** Drugi krok modalu: „Odebrać rolę …?”. */
    const [confirmingRemoval, setConfirmingRemoval] = useState(false)

    const { currentUserId } = useCurrentUser()
    const {
        data: currentRoles,
        isLoading: isLoadingCurrentRoles,
        isError: isCurrentRolesError,
        refetch: refetchCurrentRoles,
    } = useUserRoles(rolesUser?.id ?? null)

    const [statusMessage, setStatusMessage] = useState<string | null>(null)

    const users = data?.items ?? []
    const totalPages = data?.totalPages ?? 0
    const totalCount = data?.totalCount ?? 0
    const hasNextPage = data?.hasNextPage ?? false
    const hasPreviousPage = data?.hasPreviousPage ?? false
    const showPagination = hasPreviousPage || hasNextPage || page > 1

    const currentRoleIds = currentRoles?.map((role) => role.id) ?? []
    const effectiveRoleIds = selectedRoleIds ?? currentRoleIds
    const adminRoleId = roles.find((role) => role.name === ADMIN_ROLE_NAME)?.id
    // Własne konto z rolą Admin: tej roli nie da się odznaczyć.
    const isOwnAdminLocked =
        !!rolesUser && rolesUser.id === currentUserId && !!adminRoleId && currentRoleIds.includes(adminRoleId)
    /** Role, które zapis odbierze (są teraz, a nie są zaznaczone). */
    const rolesToRemove = (currentRoles ?? []).filter((role) => !effectiveRoleIds.includes(role.id))
    const canSaveRoles = !!currentRoles && !isSavingRoles

    const openRoles = (user: UserSummary) => {
        setStatusMessage(null)
        setSelectedRoleIds(null)
        setRolesError(null)
        setConfirmingRemoval(false)
        setRolesUser(user)
    }

    // Reset formularza w momencie otwarcia (a nie w useEffect po zmianie editingUser).
    const openEdit = (user: UserSummary) => {
        setStatusMessage(null)
        setEditName(user.name)
        setEditUserName('')
        setEditEmail('')
        setEditNameError(null)
        setEditUserNameError(null)
        setEditEmailError(null)
        setEditFormError(null)
        setEditingUser(user)
    }

    const handleSaveEdit = () => {
        if (!editingUser) return

        const name = editName.trim()
        const userName = editUserName.trim()
        const email = editEmail.trim()

        let nextNameError: string | null = null
        let nextUserNameError: string | null = null
        let nextEmailError: string | null = null

        if (name.length < 1) nextNameError = 'Imię jest wymagane.'
        else if (name.length > NAME_MAX_LENGTH) nextNameError = 'Imię może mieć najwyżej 50 znaków.'

        if (userName.length > 0) {
            if (userName.length > USERNAME_MAX_LENGTH) nextUserNameError = 'Login może mieć najwyżej 50 znaków.'
            else if (!IDENTITY_USERNAME_PATTERN.test(userName)) {
                nextUserNameError = 'Login może zawierać tylko litery, cyfry oraz znaki - . _ @ +'
            }
        }

        if (email.length > 0) {
            if (email.length > EMAIL_MAX_LENGTH) nextEmailError = 'E-mail może mieć najwyżej 128 znaków.'
            else if (!isValidEmail(email)) nextEmailError = 'Podaj poprawny adres e-mail.'
        }

        setEditNameError(nextNameError)
        setEditUserNameError(nextUserNameError)
        setEditEmailError(nextEmailError)
        setEditFormError(null)

        if (nextNameError || nextUserNameError || nextEmailError) return

        const dto: UserUpdateAsAdminDto = { name }
        if (userName) dto.userName = userName
        if (email) dto.email = email

        updateUser(
            { id: editingUser.id, dto },
            {
                onSuccess: () => {
                    setEditingUser(null)
                    setStatusMessage('Zapisano dane użytkownika.')
                },
                onError: (error) => {
                    if (error instanceof ApiError && error.status === 409) {
                        const message = error.message.toLowerCase()
                        if (message.includes('username') || message.includes('login')) {
                            setEditUserNameError(error.message)
                            return
                        }
                        if (message.includes('email')) {
                            setEditEmailError(error.message)
                            return
                        }
                    }
                    setEditFormError(apiMessage(error))
                },
            },
        )
    }

    const handleConfirmBlock = () => {
        if (!blockingUser) return
        setBlockError(null)

        blockSelectedUser(blockingUser.id, {
            onSuccess: () => {
                setBlockingUser(null)
                setStatusMessage(`Zablokowano użytkownika ${blockingUser.name}.`)
            },
            onError: (error) => {
                setBlockError(apiMessage(error))
            },
        })
    }

    const handleUnblock = (user: UserSummary) => {
        setStatusMessage(null)
        unblockSelectedUser(user.id, {
            onSuccess: () => setStatusMessage(`Odblokowano użytkownika ${user.name}.`),
            onError: (error) => toastApiError(error, 'Nie udało się odblokować użytkownika.'),
        })
    }

    const toggleRole = (roleId: string) => {
        if (isOwnAdminLocked && roleId === adminRoleId) return
        setSelectedRoleIds(
            effectiveRoleIds.includes(roleId)
                ? effectiveRoleIds.filter((id) => id !== roleId)
                : [...effectiveRoleIds, roleId],
        )
        setRolesError(null)
    }

    const saveSelectedRoles = () => {
        if (!rolesUser) return
        saveRoles(
            { id: rolesUser.id, dto: { rolesIds: effectiveRoleIds } },
            {
                onSuccess: () => {
                    setRolesUser(null)
                    setStatusMessage(`Zapisano role użytkownika ${rolesUser.name}.`)
                },
                onError: (error) => {
                    setRolesError(rolesSaveMessage(error))
                },
            },
        )
    }

    const handleSaveRoles = () => {
        if (!rolesUser || !canSaveRoles) return
        if (effectiveRoleIds.length === 0) {
            setRolesError('Wybierz co najmniej jedną rolę.')
            return
        }
        // Druga linia obrony (UI i tak nie pozwala odznaczyć). Ostateczną blokadę robi backend.
        if (isOwnAdminLocked && adminRoleId && !effectiveRoleIds.includes(adminRoleId)) {
            setRolesError(SELF_ADMIN_MESSAGE)
            return
        }
        // Odbieranie ról wymaga potwierdzenia; samo dodawanie zapisuje się od razu.
        if (rolesToRemove.length > 0) {
            setRolesError(null)
            setConfirmingRemoval(true)
            return
        }
        saveSelectedRoles()
    }

    return (
        <section className="mt-6 max-w-list rounded-[14px] border border-[#E5E7EB] bg-white p-6">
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

            {statusMessage && (
                <p className="mt-4 font-segoe-ui text-[14px] leading-5 text-[#15803d]" role="status">
                    {statusMessage}
                </p>
            )}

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
                    <table className="w-full min-w-[40rem] table-fixed border-collapse text-left">
                        <thead>
                            <tr className="border-b border-[#E5E7EB]">
                                <th className="w-[40%] pb-3 font-segoe-ui text-[13px] font-semibold leading-5 text-[#64748B]">
                                    Imię
                                </th>
                                <th className="w-[30%] pb-3 font-segoe-ui text-[13px] font-semibold leading-5 text-[#64748B]">
                                    Id
                                </th>
                                <th className="w-[30%] pb-3 font-segoe-ui text-[13px] font-semibold leading-5 text-[#64748B]">
                                    Akcje
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map((user) => (
                                <tr key={user.id} className="border-b border-[#F1F5F9] last:border-b-0">
                                    <td className="py-3 pr-4 font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                        <div className="flex items-center gap-2">
                                            <span className="truncate" title={user.name}>
                                                {user.name}
                                            </span>
                                            {user.isBlocked && (
                                                <span className="-my-0.5 shrink-0 rounded-full bg-scrumdone-red-100 px-2 py-0.5 text-[12px] leading-4 text-[#c10007]">
                                                    Zablokowany
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="py-3 pr-4 font-segoe-ui text-[13px] leading-5 text-[#94A3B8]">
                                        <span className="block truncate font-mono" title={user.id}>
                                            {user.id}
                                        </span>
                                    </td>
                                    <td className="py-3">
                                        <div className="flex flex-wrap items-center gap-3">
                                            <button type="button" className={actionButtonClassName} onClick={() => openEdit(user)}>
                                                Edytuj
                                            </button>
                                            <button
                                                type="button"
                                                className={actionButtonClassName}
                                                onClick={() => openRoles(user)}
                                            >
                                                Role
                                            </button>
                                            {user.isBlocked ? (
                                                <button
                                                    type="button"
                                                    className={actionButtonClassName}
                                                    disabled={isUnblocking}
                                                    onClick={() => handleUnblock(user)}
                                                >
                                                    Odblokuj
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="font-segoe-ui text-[13px] leading-5 text-[#e7000b] hover:text-[#c10007] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-[#e7000b]"
                                                    disabled={user.id === currentUserId}
                                                    title={user.id === currentUserId ? 'Nie możesz zablokować własnego konta.' : undefined}
                                                    onClick={() => {
                                                        setStatusMessage(null)
                                                        setBlockError(null)
                                                        setBlockingUser(user)
                                                    }}
                                                >
                                                    Zablokuj
                                                </button>
                                            )}
                                        </div>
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

            {editingUser && (
                <Overlay
                    title={`Edycja: ${editingUser.name}`}
                    onClose={() => setEditingUser(null)}
                    enterToSubmit={getEnterToSubmitProps(handleSaveEdit, !isUpdating)}
                >
                    <div className="flex flex-col gap-4">
                        <div className="flex flex-col gap-2">
                            <label htmlFor="admin-edit-name" className="font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                Imię
                            </label>
                            <input
                                id="admin-edit-name"
                                value={editName}
                                maxLength={NAME_MAX_LENGTH}
                                onChange={(event) => {
                                    setEditName(event.target.value)
                                    setEditNameError(null)
                                }}
                                className={fieldClassName(Boolean(editNameError))}
                            />
                            {editNameError && (
                                <p className="font-segoe-ui text-[13px] leading-5 text-[#e7000b]" role="alert">
                                    {editNameError}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="admin-edit-login" className="font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                Login
                            </label>
                            <input
                                id="admin-edit-login"
                                value={editUserName}
                                maxLength={USERNAME_MAX_LENGTH}
                                autoComplete="off"
                                placeholder="Pozostaw puste, aby nie zmieniać"
                                onChange={(event) => {
                                    setEditUserName(event.target.value)
                                    setEditUserNameError(null)
                                }}
                                className={fieldClassName(Boolean(editUserNameError))}
                            />
                            {editUserNameError && (
                                <p className="font-segoe-ui text-[13px] leading-5 text-[#e7000b]" role="alert">
                                    {editUserNameError}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="admin-edit-email" className="font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                E-mail
                            </label>
                            <input
                                id="admin-edit-email"
                                type="email"
                                value={editEmail}
                                maxLength={EMAIL_MAX_LENGTH}
                                placeholder="Pozostaw puste, aby nie zmieniać"
                                onChange={(event) => {
                                    setEditEmail(event.target.value)
                                    setEditEmailError(null)
                                }}
                                className={fieldClassName(Boolean(editEmailError))}
                            />
                            {editEmailError && (
                                <p className="font-segoe-ui text-[13px] leading-5 text-[#e7000b]" role="alert">
                                    {editEmailError}
                                </p>
                            )}
                        </div>
                        {editFormError && (
                            <p className="font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                                {editFormError}
                            </p>
                        )}
                        <div className="mt-2 flex justify-end gap-3">
                            <button type="button" className={secondaryButtonClassName} onClick={() => setEditingUser(null)}>
                                Anuluj
                            </button>
                            <button type="button" className={primaryButtonClassName} disabled={isUpdating} onClick={handleSaveEdit}>
                                {isUpdating ? 'Zapisywanie...' : 'Zapisz'}
                            </button>
                        </div>
                    </div>
                </Overlay>
            )}

            {blockingUser && (
                <Overlay title="Zablokować użytkownika?" onClose={() => setBlockingUser(null)}>
                    <p className="font-segoe-ui text-[14px] leading-5 text-[#334155]">
                        {blockingUser.name} nie będzie mógł się zalogować. Konto możesz później odblokować.
                    </p>
                    {blockError && (
                        <p className="mt-4 font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                            {blockError}
                        </p>
                    )}
                    <div className="mt-5 flex justify-end gap-3">
                        <button type="button" className={secondaryButtonClassName} onClick={() => setBlockingUser(null)}>
                            Anuluj
                        </button>
                        <button
                            type="button"
                            className={dangerButtonClassName}
                            disabled={isBlocking}
                            onClick={handleConfirmBlock}
                        >
                            {isBlocking ? 'Blokowanie...' : 'Zablokuj'}
                        </button>
                    </div>
                </Overlay>
            )}

            {rolesUser && (
                <Overlay
                    title={`Role: ${rolesUser.name}`}
                    onClose={() => setRolesUser(null)}
                    // Krok potwierdzenia odebrania ról: bez Entera, jak przy blokadzie (akcja odbierająca uprawnienia).
                    {...(confirmingRemoval
                        ? {}
                        : { enterToSubmit: getEnterToSubmitProps(handleSaveRoles, canSaveRoles) })}
                >
                    {/* Klucze: oba kroki to osobne drzewa. Bez nich React użyłby tego samego przycisku – „Zapisz role”
                        z fokusem po kliknięciu stałby się „Odbierz rolę” i Enter od razu by odebrał rolę. */}
                    {confirmingRemoval ? (
                        <React.Fragment key="confirm-removal">
                            <p className="font-segoe-ui text-[14px] leading-6 text-[#334155]">
                                Odebrać użytkownikowi <span className="font-semibold text-[#0A0A0A]">{rolesUser.name}</span>{' '}
                                {rolesToRemove.length === 1 ? 'rolę' : 'role'}:{' '}
                                <span className="font-semibold text-[#0A0A0A]">
                                    {rolesToRemove.map((role) => roleLabel(role.name)).join(', ')}
                                </span>
                                ?
                            </p>
                            <p className="mt-2 font-segoe-ui text-[13px] leading-5 text-[#64748B]">
                                Użytkownik od razu straci uprawnienia {rolesToRemove.length === 1 ? 'tej roli' : 'tych ról'}.
                            </p>
                            {rolesError && (
                                <p className="mt-4 font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                                    {rolesError}
                                </p>
                            )}
                            <div className="mt-5 flex justify-end gap-3">
                                <button
                                    type="button"
                                    className={secondaryButtonClassName}
                                    disabled={isSavingRoles}
                                    // Fokus na bezpiecznym przycisku: Enter/Spacja wraca do wyboru, a nie odbiera ról.
                                    autoFocus
                                    onClick={() => {
                                        setRolesError(null)
                                        setConfirmingRemoval(false)
                                    }}
                                >
                                    Wróć
                                </button>
                                <button
                                    type="button"
                                    className={dangerButtonClassName}
                                    disabled={isSavingRoles}
                                    onClick={saveSelectedRoles}
                                >
                                    {isSavingRoles
                                        ? 'Zapisywanie...'
                                        : rolesToRemove.length === 1
                                          ? 'Odbierz rolę'
                                          : 'Odbierz role'}
                                </button>
                            </div>
                        </React.Fragment>
                    ) : (
                        <React.Fragment key="select-roles">
                            <p className="mb-4 font-segoe-ui text-[13px] leading-5 text-[#64748B]">
                                Zaznaczone są obecne role użytkownika. Zapis zastępuje cały zestaw ról.
                            </p>
                            {isLoadingCurrentRoles ? (
                                <p className="font-segoe-ui text-[14px] leading-5 text-[#64748B]" role="status">
                                    Ładowanie ról...
                                </p>
                            ) : isCurrentRolesError || !currentRoles ? (
                                <div className="flex flex-wrap items-center gap-3">
                                    <p className="font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                                        Nie udało się pobrać obecnych ról użytkownika.
                                    </p>
                                    <button
                                        type="button"
                                        className={actionButtonClassName}
                                        onClick={() => void refetchCurrentRoles()}
                                    >
                                        Spróbuj ponownie
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="flex flex-wrap gap-2" role="group" aria-label="Role">
                                        {orderedRoles.map((role) => {
                                            const selected = effectiveRoleIds.includes(role.id)
                                            const locked = isOwnAdminLocked && role.id === adminRoleId

                                            return (
                                                <button
                                                    key={role.id}
                                                    type="button"
                                                    aria-pressed={selected}
                                                    disabled={locked}
                                                    title={locked ? SELF_ADMIN_MESSAGE : undefined}
                                                    onClick={() => toggleRole(role.id)}
                                                    className={`inline-flex h-8 items-center rounded-full border bg-white px-4 font-segoe-ui text-[14px] leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                                        selected
                                                            ? 'border-[#00BFFF] text-[#00BFFF]'
                                                            : 'border-[#E2E8F0] text-[#334155] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                                                    }`}
                                                >
                                                    {roleLabel(role.name)}
                                                </button>
                                            )
                                        })}
                                    </div>
                                    {isOwnAdminLocked && (
                                        <p className="mt-3 font-segoe-ui text-[13px] leading-5 text-[#64748B]">
                                            To twoje konto – {SELF_ADMIN_MESSAGE.charAt(0).toLowerCase() + SELF_ADMIN_MESSAGE.slice(1)}
                                        </p>
                                    )}
                                </>
                            )}
                            {rolesError && (
                                <p className="mt-4 font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                                    {rolesError}
                                </p>
                            )}
                            <div className="mt-5 flex justify-end gap-3">
                                <button type="button" className={secondaryButtonClassName} onClick={() => setRolesUser(null)}>
                                    Anuluj
                                </button>
                                <button
                                    type="button"
                                    className={primaryButtonClassName}
                                    disabled={!canSaveRoles}
                                    onClick={handleSaveRoles}
                                >
                                    {isSavingRoles ? 'Zapisywanie...' : 'Zapisz role'}
                                </button>
                            </div>
                        </React.Fragment>
                    )}
                </Overlay>
            )}
        </section>
    )
}

export default AdminUsersTable
