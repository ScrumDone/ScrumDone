import { describe, expect, it } from 'vitest'
import type { EditProjectDraft } from '../components/projects/ProjectEditModal'
import { ApiError } from '../api/client'
import { makeProjectListItem } from '../test/fixtures'
import { getCalendarTaskAccentStyle, hexToRgba } from './color'
import {
    describeProjectLabelWriteError,
    hasProjectLabelName,
    LABEL_NAME_TAKEN_MESSAGE,
    normalizeHexColor,
    PROJECT_LABEL_LIMIT_MESSAGE,
    toProjectLabelCreateDto,
} from './labelDisplay'
import { formatCount, PLURALS } from './plural'
import { computeProjectProgress, formatProjectDateForDisplay, toProjectUpdateDto } from './projectDisplay'
import { deriveSprintStatus, formatSprintDisplayName, mapApiStateToSprintStatus } from './sprintDisplay'

describe('Odmiana słów', () => {
    it('1 zadanie, 2–4 zadania, 5–21 zadań, 22 zadania, 0 zadań', () => {
        expect([1, 2, 4, 5, 12, 21, 22, 25, 0].map((n) => formatCount(n, PLURALS.tasks))).toEqual([
            '1 zadanie', '2 zadania', '4 zadania', '5 zadań', '12 zadań', '21 zadań', '22 zadania', '25 zadań', '0 zadań',
        ])
        expect(formatCount(null, PLURALS.members)).toBe('0 członków')
    })
})

describe('Kolory', () => {
    it('hex na rgba; zły format daje undefined', () => {
        expect(hexToRgba('#0072B2', 0.5)).toBe('rgba(0, 114, 178, 0.5)')
        expect(hexToRgba('#abc', 1)).toBeUndefined()
        expect(hexToRgba('czerwony', 1)).toBeUndefined()
    })

    it('akcent zadania w kalendarzu: kolor projektu, a bez niego kolor priorytetu', () => {
        expect(getCalendarTaskAccentStyle('#FF0000', '#00FF00')?.borderLeftColor).toBe('#FF0000')
        expect(getCalendarTaskAccentStyle(null, '#00FF00')?.borderLeftColor).toBe('#00FF00')
        expect(getCalendarTaskAccentStyle(null, null)).toBeUndefined()
    })
})

describe('Etykiety', () => {
    it('kolor skrócony #abc rozwijany do #AABBCC; nazwa przycinana; zły kolor albo pusta nazwa → brak DTO', () => {
        expect(normalizeHexColor(' #abc ')).toBe('#AABBCC')
        expect(toProjectLabelCreateDto('  Bug ', '#f00')).toEqual({ name: 'Bug', hexColor: '#FF0000' })
        expect(toProjectLabelCreateDto('   ', '#f00')).toBeNull()
        expect(toProjectLabelCreateDto('Bug', 'czerwony')).toBeNull()
    })

    it('zajęta nazwa: wykrywana bez spacji z brzegów, z pominięciem edytowanej etykiety', () => {
        const labels = [{ id: '1', name: 'Bug' }]
        expect(hasProjectLabelName(labels, ' Bug ')).toBe(true)
        expect(hasProjectLabelName(labels, 'Bug', '1')).toBe(false)
    })

    it('błędy zapisu z serwera po polsku: zajęta nazwa, limit etykiet, inny błąd', () => {
        expect(describeProjectLabelWriteError(new ApiError('There is already a label with this name', 409))).toBe(LABEL_NAME_TAKEN_MESSAGE)
        expect(describeProjectLabelWriteError(new ApiError('Maximum number of labels reached', 409))).toBe(PROJECT_LABEL_LIMIT_MESSAGE)
        expect(describeProjectLabelWriteError(new ApiError('x', 500))).toBe('Nie udało się zapisać etykiety.')
    })
})

describe('Sprinty – wyświetlanie', () => {
    it('stan z API na polski status; bez stanu – status z dat', () => {
        expect(mapApiStateToSprintStatus('Active')).toBe('Aktywny')
        expect(mapApiStateToSprintStatus('Being planned')).toBe('Zaplanowany')
        expect(mapApiStateToSprintStatus('Finished')).toBe('Ukończony')
    })

    it('status z dat względem dzisiaj: przeszły, trwający, przyszły', () => {
        const today = new Date(2026, 4, 20, 12)
        expect(deriveSprintStatus('2026-05-01', '2026-05-10', today)).toBe('Ukończony')
        expect(deriveSprintStatus('2026-05-15', '2026-05-20', today)).toBe('Aktywny')
        expect(deriveSprintStatus('2026-05-25', '2026-06-01', today)).toBe('Zaplanowany')
        expect(deriveSprintStatus(null, null, today)).toBe('Zaplanowany')
    })

    it('sprint bez nazwy wyświetla się jako zakres dat, a bez dat jako „---”', () => {
        expect(formatSprintDisplayName({ name: ' Sprint 3 ' })).toBe('Sprint 3')
        expect(formatSprintDisplayName({ name: null, startDate: '2026-05-04T10:00:00', endDate: '2026-05-18T10:00:00' })).toBe('04.05 – 18.05')
        expect(formatSprintDisplayName({ name: '' })).toBe('---')
    })
})

describe('Projekty – wyświetlanie', () => {
    it('data projektu jako d.mm.rrrr, brak daty jako „—”', () => {
        expect(formatProjectDateForDisplay('2026-05-03T10:00:00')).toBe('3.05.2026')
        expect(formatProjectDateForDisplay(null)).toBe('—')
    })

    it('postęp: procent zadań w statusie Done, 0 dla projektu bez zadań', () => {
        const project = makeProjectListItem({
            assignmentCount: 3,
            assignmentStatusCounts: [{ statusId: 'd', statusName: 'Done', statusHexColor: '#0f0', count: 1 }],
        })
        expect(computeProjectProgress(project)).toBe(33)
        expect(computeProjectProgress(makeProjectListItem({ assignmentCount: 0 }))).toBe(0)
    })

    it('edycja: daty d.mm.rrrr zamieniane na ISO, pusty opis na null, pusta nazwa blokuje zapis', () => {
        const draft: EditProjectDraft = { name: ' Sklep ', description: '  ', startDate: '1.05.2026', endDate: '', hexColor: null, memberIds: [] }
        const dto = toProjectUpdateDto(draft)

        expect(dto).toEqual({ name: 'Sklep', description: null, startDate: new Date(2026, 4, 1).toISOString(), expectedFinishDate: null })
        expect(toProjectUpdateDto({ ...draft, name: ' ' })).toBeNull()
    })
})
