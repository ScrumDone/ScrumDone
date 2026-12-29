import { describe, expect, it } from 'vitest'
import { formatTimeEstimate, parseTimeEstimate, sanitizeTimeEstimateInput } from './timeEstimate'

describe('Estymata czasu', () => {
    it('parsuje liczby z kropką, przecinkiem i „h” na końcu', () => {
        expect(parseTimeEstimate('4')).toBe(4)
        expect(parseTimeEstimate('2,5')).toBe(2.5)
        expect(parseTimeEstimate('1.5h')).toBe(1.5)
        expect(parseTimeEstimate(' 3 H ')).toBe(3)
    })

    it('puste pole to brak estymaty, a tekst albo liczba ujemna to błąd', () => {
        expect(parseTimeEstimate('')).toBeNull()
        expect(parseTimeEstimate('  ')).toBeNull()
        expect(parseTimeEstimate('abc')).toBe('invalid')
        expect(parseTimeEstimate('-2')).toBe('invalid')
    })

    it('pole wpisywania przepuszcza tylko cyfry, jeden separator i „h” po cyfrze', () => {
        expect(sanitizeTimeEstimateInput('1a2,5,5h99')).toBe('12,55h')
        expect(sanitizeTimeEstimateInput('h5')).toBe('5')
        expect(sanitizeTimeEstimateInput('abc')).toBe('')
    })

    it('formatuje estymatę do wyświetlenia', () => {
        expect(formatTimeEstimate(8)).toBe('8h')
        expect(formatTimeEstimate(null)).toBe('')
    })
})
