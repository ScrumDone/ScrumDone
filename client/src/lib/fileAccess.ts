import { ApiError } from '../api/client'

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

/** Dodawanie pliku: 403 i 404 dotyczą tu projektu lub zadania, a nie pliku. */
export function getFileUploadErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Nie należysz do tego projektu, więc nie możesz dodać do niego pliku.'
    if (error.status === 404) return 'Projekt, zadanie albo etykieta już nie istnieje.'
  }
  return 'Nie udało się dodać pliku. Spróbuj ponownie.'
}
