import React, { useRef, useState } from 'react'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import Avatar from '../../components/common/Avatar'
import { ApiError, type ApiValidationErrors } from '../../api/client'
import { getInitialsFromName, useCurrentUser } from '../../hooks/users/useCurrentUser'
import { useUpdateCurrentUser } from '../../hooks/users/useUpdateCurrentUser'
import { useAuthUserName } from '../../lib/authSession'
import {
    clearMockProfileAvatar,
    setMockProfileAvatar,
    useMockProfileAvatar,
} from '../../lib/mockProfileAvatar'

const NAME_MAX_LENGTH = 50

const fieldClassName = (invalid: boolean) =>
    `h-11 w-full rounded-[10px] border bg-white px-3 font-segoe-ui text-[14px] text-[#0A0A0A] outline-none placeholder:text-[#94A3B8] ${
        invalid ? 'border-[#e7000b] focus:border-[#e7000b]' : 'border-[#E2E8F0] focus:border-[#00BFFF]'
    }`

const primaryButtonClassName =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-[#00BFFF] px-4 font-segoe-ui text-[14px] leading-5 font-semibold text-white transition-colors hover:bg-[#00A8E0] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-[#00BFFF]'

const secondaryButtonClassName =
    'inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white px-4 font-segoe-ui text-[14px] leading-5 font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60'

function messagesFor(errors: ApiValidationErrors | undefined, names: string[]) {
    if (!errors) return []
    return names.flatMap((name) => errors[name] ?? [])
}

function nameErrorFromApi(error: ApiError): string {
    const messages = messagesFor(error.errors, ['Name', 'name'])
    const message = messages[0] ?? error.message

    if (/at least 1 character/i.test(message) || /must not be empty/i.test(message)) {
        return 'Imię jest wymagane.'
    }
    if (/50 characters or fewer/i.test(message)) {
        return 'Imię może mieć najwyżej 50 znaków.'
    }

    return message
}

function validateName(name: string): string | null {
    const trimmed = name.trim()
    if (trimmed.length < 1) return 'Imię jest wymagane.'
    if (trimmed.length > NAME_MAX_LENGTH) return 'Imię może mieć najwyżej 50 znaków.'
    return null
}

const SettingsPage: React.FC = () => {
    const login = useAuthUserName()
    const { currentUser, currentUserId, isError: isCurrentUserError } = useCurrentUser()
    const { mutate: saveName, isPending } = useUpdateCurrentUser()
    const avatarKey = currentUserId ?? login
    const mockAvatar = useMockProfileAvatar(avatarKey)
    const fileInputRef = useRef<HTMLInputElement>(null)

    // null = użytkownik jeszcze nie edytował → pokazujemy imię z serwera (bez kopiowania go do stanu w useEffect).
    const [nameDraft, setName] = useState<string | null>(null)
    const name = nameDraft ?? currentUser?.name ?? ''
    const [nameError, setNameError] = useState<string | null>(null)
    const [formError, setFormError] = useState<string | null>(null)
    const [statusMessage, setStatusMessage] = useState<string | null>(null)
    const [avatarError, setAvatarError] = useState<string | null>(null)

    const initials = getInitialsFromName(name || login || '?')
    const isDirty = name.trim() !== (currentUser?.name ?? '').trim()

    const handleSaveName = () => {
        const localError = validateName(name)
        if (localError) {
            setNameError(localError)
            setFormError(null)
            setStatusMessage(null)
            return
        }

        setNameError(null)
        setFormError(null)
        setStatusMessage(null)

        saveName(
            { name: name.trim() },
            {
                onSuccess: (updated) => {
                    setName(updated.name)
                    setStatusMessage('Imię zostało zapisane.')
                },
                onError: (error) => {
                    if (error instanceof ApiError) {
                        const fieldError = nameErrorFromApi(error)
                        if (error.errors && (error.errors['Name'] || error.errors['name'])) {
                            setNameError(fieldError)
                        } else {
                            setFormError(fieldError)
                        }
                        return
                    }
                    setFormError('Nie udało się zapisać imienia.')
                },
            },
        )
    }

    const handleAvatarFile = (file: File | undefined) => {
        setAvatarError(null)
        if (!file || !avatarKey) return

        if (!file.type.startsWith('image/')) {
            setAvatarError('Wybierz plik graficzny.')
            return
        }

        const reader = new FileReader()
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setMockProfileAvatar(avatarKey, reader.result)
            }
        }
        reader.onerror = () => {
            setAvatarError('Nie udało się wczytać zdjęcia.')
        }
        reader.readAsDataURL(file)
    }

    return (
        <div className="min-h-screen w-full bg-[#F9FAFB]">
            <SideBar />
            <TopBar />

            <main className="ml-64 pt-(--app-header-h)">
                <div className="px-8 py-6">
                    <h1 className="mb-6 font-segoe-ui text-[24px] leading-8 font-normal text-[#0A0A0A] antialiased">
                        Ustawienia
                    </h1>

                    <section className="max-w-[880px] rounded-[14px] border border-[#E5E7EB] bg-white p-6">
                        <h2 className="font-segoe-ui text-[16px] leading-6 font-semibold text-[#0A0A0A] antialiased">
                            Profil
                        </h2>
                        <p className="mt-1 font-segoe-ui text-[13px] leading-5 text-[#64748B]">
                            Zmiana imienia trafia na serwer. Zdjęcie jest tylko podglądem lokalnym.
                        </p>

                        <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
                            <div className="flex flex-col items-start gap-3">
                                <Avatar
                                    initials={initials}
                                    size="xl"
                                    imageSrc={mockAvatar}
                                />
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(event) => {
                                        handleAvatarFile(event.target.files?.[0])
                                        event.target.value = ''
                                    }}
                                />
                                <button
                                    type="button"
                                    className={secondaryButtonClassName}
                                    disabled={!avatarKey}
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    Zmień zdjęcie
                                </button>
                                {mockAvatar && avatarKey && (
                                    <button
                                        type="button"
                                        className="font-segoe-ui text-[13px] leading-5 text-[#64748B] hover:text-[#0A0A0A]"
                                        onClick={() => clearMockProfileAvatar(avatarKey)}
                                    >
                                        Usuń podgląd
                                    </button>
                                )}
                                <p className="max-w-[220px] font-segoe-ui text-[12px] leading-[18px] text-[#94A3B8]">
                                    Mock — zdjęcie nie jest wysyłane do API.
                                </p>
                                {avatarError && (
                                    <p className="font-segoe-ui text-[13px] leading-5 text-[#e7000b]" role="alert">
                                        {avatarError}
                                    </p>
                                )}
                            </div>

                            <div className="flex min-w-0 flex-1 flex-col gap-5">
                                <div className="flex flex-col gap-2">
                                    <label htmlFor="settings-login" className="font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                        Login
                                    </label>
                                    <input
                                        id="settings-login"
                                        type="text"
                                        value={login ?? ''}
                                        readOnly
                                        className={`${fieldClassName(false)} cursor-default bg-[#F8FAFC] text-[#64748B]`}
                                    />
                                    <p className="font-segoe-ui text-[12px] leading-[18px] text-[#94A3B8]">
                                        Loginu nie da się zmienić z tego panelu.
                                    </p>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <label htmlFor="settings-name" className="font-segoe-ui text-[14px] leading-5 text-[#0A0A0A]">
                                        Imię
                                    </label>
                                    <input
                                        id="settings-name"
                                        type="text"
                                        value={name}
                                        maxLength={NAME_MAX_LENGTH}
                                        disabled={isPending}
                                        aria-invalid={Boolean(nameError)}
                                        aria-describedby={nameError ? 'settings-name-error' : undefined}
                                        onChange={(event) => {
                                            setName(event.target.value)
                                            setNameError(null)
                                            setStatusMessage(null)
                                        }}
                                        className={fieldClassName(Boolean(nameError))}
                                    />
                                    {nameError && (
                                        <p id="settings-name-error" className="font-segoe-ui text-[13px] leading-5 text-[#e7000b]" role="alert">
                                            {nameError}
                                        </p>
                                    )}
                                </div>

                                <div className="flex items-center gap-3">
                                    <button
                                        type="button"
                                        className={primaryButtonClassName}
                                        disabled={isPending || !isDirty}
                                        onClick={handleSaveName}
                                    >
                                        {isPending ? 'Zapisywanie...' : 'Zapisz imię'}
                                    </button>
                                </div>

                                {isCurrentUserError && (
                                    <p className="font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                                        Nie udało się pobrać profilu. Imię możesz i tak wpisać i zapisać.
                                    </p>
                                )}
                                {formError && (
                                    <p className="font-segoe-ui text-[14px] leading-5 text-[#e7000b]" role="alert">
                                        {formError}
                                    </p>
                                )}
                                {statusMessage && (
                                    <p className="font-segoe-ui text-[14px] leading-5 text-[#15803d]" role="status">
                                        {statusMessage}
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>
                </div>
            </main>
        </div>
    )
}

export default SettingsPage
