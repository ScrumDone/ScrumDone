import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { clearProfilePictureCache } from '../lib/profilePictureCache'
import { dismissToast, getToasts } from '../lib/toast'
import { server } from './server'

// Zapytanie, na które test nie podstawił odpowiedzi, oblewa test – żaden test nie „przejdzie przypadkiem”.
// (Samo 'error' w MSW tylko wypisuje błąd w konsoli, a fetch w aplikacji dostaje błąd sieci, który ekran może po cichu obsłużyć.)
const unhandledRequests: string[] = []
beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' })
    server.events.on('request:unhandled', ({ request }) => {
        unhandledRequests.push(`${request.method} ${request.url}`)
    })
})

afterEach(() => {
    cleanup()
    const unhandled = unhandledRequests.splice(0)
    if (unhandled.length > 0) {
        throw new Error(`Zapytania bez podstawionej odpowiedzi w teście:\n${unhandled.join('\n')}`)
    }
    server.resetHandlers()
    localStorage.clear()
    sessionStorage.clear()
    clearProfilePictureCache()
    // Toasty i ich timery żyją w module – czyścimy, żeby nie przeciekały do następnego testu.
    getToasts().forEach((toast) => dismissToast(toast.id))
    vi.useRealTimers()
})

afterAll(() => server.close())

// --- Czego jsdom nie ma, a aplikacja używa ---

if (!window.matchMedia) {
    // Domyślnie „ekran desktopowy” (min-width pasuje), jak na komputerze, na którym aplikacja jest używana.
    window.matchMedia = (query: string) =>
        ({
            matches: query.includes('min-width'),
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => false,
        }) as MediaQueryList
}

if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
}

if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {}
}

if (!URL.createObjectURL) {
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => {}
}
