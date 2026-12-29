import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dismissToast, getToasts, showToast, subscribeToasts } from './toast'

const messages = () => getToasts().map((t) => t.message)

describe('Toasty', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        getToasts().forEach((t) => dismissToast(t.id))
    })

    it('najwyżej 3 naraz – czwarty wypycha najstarszy', () => {
        showToast('1')
        showToast('2')
        showToast('3')
        showToast('4')

        expect(messages()).toEqual(['2', '3', '4'])
    })

    it('ten sam komunikat nie dubluje się, tylko odnawia czas wyświetlania', () => {
        showToast('Brak połączenia', 'error')
        vi.advanceTimersByTime(5000)
        showToast('Brak połączenia', 'error')

        expect(messages()).toEqual(['Brak połączenia'])
        // Bez odnowienia zniknąłby po 6 s od pierwszego pokazania.
        vi.advanceTimersByTime(5000)
        expect(messages()).toEqual(['Brak połączenia'])
        vi.advanceTimersByTime(1000)
        expect(messages()).toEqual([])
    })

    it('znika sam: błąd po 6 s, sukces i informacja po 4 s', () => {
        showToast('Zapisano', 'success')
        showToast('Błąd', 'error')

        vi.advanceTimersByTime(4000)
        expect(messages()).toEqual(['Błąd'])
        vi.advanceTimersByTime(2000)
        expect(messages()).toEqual([])
    })

    it('zamknięcie ręczne usuwa toast i powiadamia słuchaczy', () => {
        const listener = vi.fn()
        const unsubscribe = subscribeToasts(listener)
        showToast('Komunikat')
        const [toast] = getToasts()

        dismissToast(toast!.id)

        expect(messages()).toEqual([])
        expect(listener).toHaveBeenCalledTimes(2)
        unsubscribe()
    })
})
