import { ApiError, TOO_MANY_REQUESTS_MESSAGE } from '../api/client'
import { showToast } from './toast'

/**
 * Powód błędu po polsku, na podstawie kodu HTTP.
 * Treści z serwera nie pokazujemy: backend zwraca komunikaty techniczne, po angielsku.
 */
export function getApiErrorReason(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.status === 400) return 'Serwer odrzucił dane. Sprawdź je i spróbuj ponownie.'
        if (error.status === 401) return 'Sesja wygasła. Zaloguj się ponownie.'
        if (error.status === 403) return 'Nie masz uprawnień do tej operacji.'
        if (error.status === 404) return 'Nie znaleziono danych – mogły zostać usunięte.'
        if (error.status === 409) return 'Dane zmieniły się w międzyczasie. Odśwież stronę i spróbuj ponownie.'
        if (error.status === 429) return TOO_MANY_REQUESTS_MESSAGE
        if (error.status >= 500) return 'Błąd serwera. Spróbuj ponownie za chwilę.'
        return 'Spróbuj ponownie.'
    }
    // fetch rzuca TypeError, gdy w ogóle nie dostał odpowiedzi (brak sieci, serwer wyłączony).
    if (error instanceof TypeError) return 'Brak połączenia z serwerem.'
    return 'Spróbuj ponownie.'
}

/** Pełny komunikat: co się nie udało + dlaczego, np. „Nie udało się usunąć zadania. Brak połączenia z serwerem.” */
export function getApiErrorMessage(error: unknown, action?: string): string {
    const reason = getApiErrorReason(error)
    return action ? `${action} ${reason}` : reason
}

export const isUnauthorizedError = (error: unknown) => error instanceof ApiError && error.status === 401

export const isForbiddenError = (error: unknown) => error instanceof ApiError && error.status === 403

/**
 * Toast z błędem API. 401 pomijamy: wygasłą sesją zajmuje się RequireAuth (przekierowanie na logowanie).
 * @param action co się nie udało, np. „Nie udało się usunąć zadania.”
 */
export function toastApiError(error: unknown, action?: string): void {
    if (isUnauthorizedError(error)) return
    showToast(getApiErrorMessage(error, action), 'error')
}
