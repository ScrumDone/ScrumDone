import { describe, expect, it } from 'vitest'
import { buildNextSprintSchedule, closeSprintProgressPercent, toErrorMessage, type CloseSprintProgress } from './closeAndStartSprint'

const DAY = 24 * 60 * 60 * 1000
const now = new Date('2026-05-20T10:00:00Z')

const progress = (overrides: Partial<CloseSprintProgress>): CloseSprintProgress => ({
    close: 'pending',
    create: 'pending',
    move: 'pending',
    moved: 0,
    attempted: 0,
    totalToMove: 2,
    message: '',
    ...overrides,
})

describe('Zamknięcie sprintu i start następnego', () => {
    it('nowy sprint zaczyna się teraz i trwa tyle co zamykany', () => {
        const schedule = buildNextSprintSchedule('2026-05-01T00:00:00Z', '2026-05-08T00:00:00Z', now)

        expect(schedule.lengthMs).toBe(7 * DAY)
        expect(schedule.nowIso).toBe('2026-05-20T10:00:00.000Z')
        expect(schedule.endIso).toBe('2026-05-27T10:00:00.000Z')
    })

    it('bez dat albo z datą końca przed startem – domyślne 14 dni', () => {
        expect(buildNextSprintSchedule(null, null, now).lengthMs).toBe(14 * DAY)
        expect(buildNextSprintSchedule('2026-05-08T00:00:00Z', '2026-05-01T00:00:00Z', now).lengthMs).toBe(14 * DAY)
        expect(buildNextSprintSchedule('zła data', '2026-05-01T00:00:00Z', now).lengthMs).toBe(14 * DAY)
    })

    it('postęp: zamknięcie + utworzenie + każde przeniesione zadanie, maksymalnie 100%', () => {
        expect(closeSprintProgressPercent(progress({}))).toBe(0)
        expect(closeSprintProgressPercent(progress({ close: 'done' }))).toBe(25)
        expect(closeSprintProgressPercent(progress({ close: 'done', create: 'done', attempted: 2 }))).toBe(100)
        expect(closeSprintProgressPercent(progress({ close: 'done', create: 'done', attempted: 9 }))).toBe(100)
    })

    it('komunikat błędu: treść błędu albo „Nieznany błąd”', () => {
        expect(toErrorMessage(new Error('Sprint jest zamknięty'))).toBe('Sprint jest zamknięty')
        expect(toErrorMessage(new Error('  '))).toBe('Nieznany błąd')
        expect(toErrorMessage('coś')).toBe('Nieznany błąd')
    })
})
