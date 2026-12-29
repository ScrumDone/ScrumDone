import { describe, expect, it } from 'vitest'
import { getCalendarRange, getDayRange, toDayKey } from './calendarRange'

const keys = (days: Date[]) => days.map(toDayKey)

describe('Zakres dni kalendarza', () => {
    it('tydzień: od poniedziałku do niedzieli, także gdy przechodzi przez miesiąc i rok', () => {
        // Czwartek 31.12.2026 → tydzień 28.12.2026 – 3.01.2027
        const { days, start, end } = getCalendarRange('week', new Date(2026, 11, 31))

        expect(keys(days)).toEqual([
            '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
        ])
        expect(start).toEqual(new Date(2026, 11, 28, 0, 0, 0, 0))
        expect(end).toEqual(new Date(2027, 0, 3, 23, 59, 59, 999))
    })

    it('miesiąc: zawsze 6 pełnych tygodni (42 dni), zaczynając od poniedziałku przed 1. dniem miesiąca', () => {
        // Luty 2027: 1.02 to poniedziałek.
        const february = getCalendarRange('month', new Date(2027, 1, 15))
        expect(february.days).toHaveLength(42)
        expect(toDayKey(february.days[0]!)).toBe('2027-02-01')

        // Maj 2026: 1.05 to piątek → siatka od poniedziałku 27.04.
        const may = getCalendarRange('month', new Date(2026, 4, 20))
        expect(toDayKey(may.days[0]!)).toBe('2026-04-27')
        expect(toDayKey(may.days[41]!)).toBe('2026-06-07')
    })

    it('granice do API są w UTC, liczone od lokalnej północy (zmiana czasu nie przesuwa dnia)', () => {
        // 29.03.2026 – w Polsce zmiana czasu na letni.
        expect(getDayRange('2026-03-29')).toEqual({
            dueFrom: '2026-03-28T23:00:00.000Z',
            dueTo: '2026-03-29T21:59:59.999Z',
        })
    })
})
