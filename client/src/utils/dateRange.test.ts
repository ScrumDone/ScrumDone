import { describe, expect, it } from 'vitest'
import { END_BEFORE_START_MESSAGE, END_NOT_AFTER_START_MESSAGE, getDateRangeError, parseFormDate } from './dateRange'

describe('parseFormDate', () => {
    it('czyta oba formaty z formularzy: yyyy-mm-dd i d.mm.rrrr', () => {
        expect(parseFormDate('2026-05-03')).toEqual(new Date(2026, 4, 3))
        expect(parseFormDate('3.05.2026')).toEqual(new Date(2026, 4, 3))
        expect(parseFormDate(' 03.05.2026 ')).toEqual(new Date(2026, 4, 3))
    })

    it('nie przyjmuje dat, które nie istnieją, ani dowolnego tekstu', () => {
        expect(parseFormDate('31.02.2026')).toBeNull()
        expect(parseFormDate('2026-13-01')).toBeNull()
        expect(parseFormDate('jutro')).toBeNull()
        expect(parseFormDate('')).toBeNull()
    })
})

describe('getDateRangeError', () => {
    it('koniec przed startem → błąd (oba formaty)', () => {
        expect(getDateRangeError('2026-05-10', '2026-05-02', { allowSameDay: true })).toBe(END_BEFORE_START_MESSAGE)
        expect(getDateRangeError('10.05.2026', '2.05.2026', { allowSameDay: true })).toBe(END_BEFORE_START_MESSAGE)
    })

    it('ten sam dzień: dozwolony dla projektu, zabroniony przy tworzeniu sprintu (jak walidatory na backendzie)', () => {
        expect(getDateRangeError('2026-05-10', '2026-05-10', { allowSameDay: true })).toBeNull()
        expect(getDateRangeError('2026-05-10', '2026-05-10', { allowSameDay: false })).toBe(END_NOT_AFTER_START_MESSAGE)
    })

    it('brak którejś daty albo nieczytelna data to nie jest błąd kolejności', () => {
        expect(getDateRangeError('', '2026-05-02', { allowSameDay: true })).toBeNull()
        expect(getDateRangeError('2026-05-10', '', { allowSameDay: false })).toBeNull()
        expect(getDateRangeError('kiedyś', '2026-05-02', { allowSameDay: true })).toBeNull()
    })
})
