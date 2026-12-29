import { setupServer } from 'msw/node'

/**
 * Podstawione API (MSW). Przechwytuje fetch aplikacji i odpowiada tym, co ustawi test (`server.use(...)`).
 * Bez handlerów domyślnych: każdy test sam mówi, co „zwraca serwer”.
 */
export const server = setupServer()
