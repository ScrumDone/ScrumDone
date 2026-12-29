/**
 * Toasty: krótkie komunikaty w rogu ekranu, które same znikają.
 *
 * Store jest zwykłym modułem, a nie kontekstem Reacta, bo toast trzeba móc pokazać
 * także spoza komponentu (np. z queryClient). <Toaster /> czyta go przez useSyncExternalStore.
 */

export type ToastTone = 'error' | 'success' | 'info'

export interface Toast {
    id: number
    tone: ToastTone
    message: string
}

/** Ile toastów naraz; starsze wypadają. */
const MAX_TOASTS = 3
const DURATION_MS: Record<ToastTone, number> = { error: 6000, success: 4000, info: 4000 }

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const timers = new Map<number, ReturnType<typeof setTimeout>>()

function emit() {
    listeners.forEach((listener) => listener())
}

function scheduleDismiss(toast: Toast) {
    const existing = timers.get(toast.id)
    if (existing) clearTimeout(existing)
    timers.set(
        toast.id,
        setTimeout(() => dismissToast(toast.id), DURATION_MS[toast.tone]),
    )
}

export function showToast(message: string, tone: ToastTone = 'info'): void {
    // Ten sam komunikat już wisi (np. 5 zapytań padło naraz) – tylko odnawiamy jego czas.
    const duplicate = toasts.find((t) => t.message === message && t.tone === tone)
    if (duplicate) {
        scheduleDismiss(duplicate)
        return
    }

    const toast: Toast = { id: nextId++, tone, message }
    const kept = toasts.slice(-(MAX_TOASTS - 1))
    toasts.filter((t) => !kept.includes(t)).forEach((t) => {
        clearTimeout(timers.get(t.id))
        timers.delete(t.id)
    })
    // Nowa tablica przy każdej zmianie – inaczej useSyncExternalStore nie zauważy zmiany.
    toasts = [...kept, toast]
    scheduleDismiss(toast)
    emit()
}

export function dismissToast(id: number): void {
    clearTimeout(timers.get(id))
    timers.delete(id)
    if (!toasts.some((t) => t.id === id)) return
    toasts = toasts.filter((t) => t.id !== id)
    emit()
}

export function subscribeToasts(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

export function getToasts(): Toast[] {
    return toasts
}
