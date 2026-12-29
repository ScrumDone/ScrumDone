import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { getApiErrorMessage, getApiErrorReason, toastApiError } from './apiErrorMessage'
import { getToasts } from './toast'

const http = (status: number) => new ApiError(`HTTP ${status}`, status)

describe('Komunikaty błędów API', () => {
    it('każdy kod HTTP ma swój polski powód (treść techniczna z serwera nie trafia do użytkownika)', () => {
        expect(getApiErrorReason(http(400))).toBe('Serwer odrzucił dane. Sprawdź je i spróbuj ponownie.')
        expect(getApiErrorReason(http(401))).toBe('Sesja wygasła. Zaloguj się ponownie.')
        expect(getApiErrorReason(http(403))).toBe('Nie masz uprawnień do tej operacji.')
        expect(getApiErrorReason(http(404))).toBe('Nie znaleziono danych – mogły zostać usunięte.')
        expect(getApiErrorReason(http(409))).toBe('Dane zmieniły się w międzyczasie. Odśwież stronę i spróbuj ponownie.')
        expect(getApiErrorReason(http(500))).toBe('Błąd serwera. Spróbuj ponownie za chwilę.')
        expect(getApiErrorReason(http(503))).toBe('Błąd serwera. Spróbuj ponownie za chwilę.')
        expect(getApiErrorReason(http(418))).toBe('Spróbuj ponownie.')
    })

    it('brak połączenia (fetch rzuca TypeError) i nieznany błąd', () => {
        expect(getApiErrorReason(new TypeError('Failed to fetch'))).toBe('Brak połączenia z serwerem.')
        expect(getApiErrorReason(new Error('?'))).toBe('Spróbuj ponownie.')
    })

    it('pełny komunikat: co się nie udało + dlaczego', () => {
        expect(getApiErrorMessage(http(403), 'Nie udało się usunąć zadania.')).toBe(
            'Nie udało się usunąć zadania. Nie masz uprawnień do tej operacji.',
        )
        expect(getApiErrorMessage(http(500))).toBe('Błąd serwera. Spróbuj ponownie za chwilę.')
    })

    it('toast z błędem – ale nie dla 401 (wygasłą sesją zajmuje się przekierowanie na logowanie)', () => {
        toastApiError(http(401), 'Nie udało się zapisać.')
        expect(getToasts()).toHaveLength(0)

        toastApiError(http(500), 'Nie udało się zapisać.')
        expect(getToasts()).toEqual([
            expect.objectContaining({ tone: 'error', message: 'Nie udało się zapisać. Błąd serwera. Spróbuj ponownie za chwilę.' }),
        ])
    })
})
