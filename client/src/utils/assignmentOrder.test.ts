import { describe, expect, it } from 'vitest'
import { makeAssignment, PRIORITY_HIGH, PRIORITY_LOW } from '../test/fixtures'
import { compareAssignments, insertAssignmentSorted } from './assignmentOrder'

describe('Kolejność zadań (jak GET /assignments)', () => {
    const early = makeAssignment({ id: 'early', dueDate: '2026-05-01T00:00:00Z' })
    const lateLow = makeAssignment({ id: 'late-low', dueDate: '2026-05-10T00:00:00Z', priority: PRIORITY_LOW })
    const lateHigh = makeAssignment({ id: 'late-high', dueDate: '2026-05-10T00:00:00Z', priority: PRIORITY_HIGH })
    const noDue = makeAssignment({ id: 'no-due' })

    it('termin rosnąco, bez terminu na końcu, przy równym terminie wyższy priorytet pierwszy', () => {
        const sorted = [noDue, lateLow, early, lateHigh].sort(compareAssignments).map((a) => a.id)
        expect(sorted).toEqual(['early', 'late-high', 'late-low', 'no-due'])
    })

    it('wstawienie zadania po edycji: trafia na właściwe miejsce i nie dubluje się', () => {
        const list = [early, lateHigh, noDue]
        const moved = { ...early, dueDate: '2026-06-01T00:00:00Z' }

        expect(insertAssignmentSorted(list, moved).map((a) => a.id)).toEqual(['late-high', 'early', 'no-due'])
        expect(insertAssignmentSorted(list, lateLow).map((a) => a.id)).toEqual(['early', 'late-high', 'late-low', 'no-due'])
    })
})
