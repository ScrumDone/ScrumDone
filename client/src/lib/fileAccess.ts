import { ApiError } from '../api/client'

/** Edycja i usuwanie pliku: autor albo Admin, tak jak na backendzie. */
export function canManageFile(
  file: { authorId: string },
  currentUserId: string | null | undefined,
  isAdmin: boolean,
): boolean {
  return Boolean((currentUserId && file.authorId === currentUserId) || isAdmin)
}

/** 403 (brak uprawnień) i 404 (brak pliku) pokazujemy tym samym komunikatem. */
export function getFileActionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.status === 404) {
      return 'Brak dostępu do pliku albo plik nie istnieje.'
    }
    return error.message
  }
  return fallback
}
