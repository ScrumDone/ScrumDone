import { screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { respond } from '../../test/api'
import { renderWithProviders } from '../../test/render'
import ProjectEditModal, { type EditProjectDraft } from '../projects/ProjectEditModal'
import SprintCreateModal from './SprintCreateModal'
import SprintEditModal, { type SprintEditDraft } from './SprintEditModal'

const DATE_ERROR = 'Data zakończenia nie może być wcześniejsza niż data rozpoczęcia.'

/** Popup sprintu ze stanem jak na stronie Sprinty: draft trzyma rodzic, popup tylko go zmienia. */
function SprintModalHarness({ mode, initial, onSave }: { mode: 'create' | 'edit'; initial: SprintEditDraft; onSave: () => void }) {
    const [draft, setDraft] = useState<SprintEditDraft | null>(initial)
    const common = { isOpen: true, draft, onClose: () => {}, onSave, onDraftChange: setDraft }
    return mode === 'create' ? (
        <SprintCreateModal {...common} />
    ) : (
        <SprintEditModal
            {...common}
            onStartNextSprint={() => {}}
            onExtendSprint={() => {}}
            onShortenSprint={() => {}}
            onDeleteSprint={() => {}}
        />
    )
}

describe('Sprint – tworzenie', () => {
    const initial: SprintEditDraft = { title: 'Sprint 4', startDate: '2026-05-04', endDate: '2026-05-18' }

    it('wymagane pola: bez nazwy albo bez daty przycisk „Zapisz” jest zablokowany', async () => {
        const onSave = vi.fn()
        const { user } = renderWithProviders(<SprintModalHarness mode="create" initial={initial} onSave={onSave} />)
        const save = screen.getByRole('button', { name: 'Zapisz' })
        expect(save).toBeEnabled()

        await user.clear(screen.getByLabelText('Nazwa sprintu'))
        expect(save).toBeDisabled()
        await user.type(screen.getByLabelText('Nazwa sprintu'), 'Sprint 4')
        await user.clear(screen.getByLabelText('Data zakończenia'))
        expect(save).toBeDisabled()
        await user.keyboard('{Enter}')
        expect(onSave).not.toHaveBeenCalled()
    })

    it('koniec przed startem albo ten sam dzień: błąd pod datami i blokada zapisu (backend wymaga końca po starcie)', async () => {
        const onSave = vi.fn()
        const { user } = renderWithProviders(<SprintModalHarness mode="create" initial={initial} onSave={onSave} />)
        const end = screen.getByLabelText('Data zakończenia')

        await user.clear(end)
        await user.type(end, '2026-05-01')
        expect(screen.getByRole('alert')).toHaveTextContent('Data zakończenia musi być późniejsza niż data rozpoczęcia.')
        expect(screen.getByRole('button', { name: 'Zapisz' })).toBeDisabled()

        await user.clear(end)
        await user.type(end, '2026-05-04')
        expect(screen.getByRole('alert')).toHaveTextContent('Data zakończenia musi być późniejsza niż data rozpoczęcia.')

        await user.keyboard('{Enter}')
        expect(onSave).not.toHaveBeenCalled()
    })
})

describe('Sprint – edycja', () => {
    it('daty w formacie d.mm.rrrr: koniec przed startem blokuje zapis i Enter, poprawny zakres zapisuje Enterem', async () => {
        const onSave = vi.fn()
        const { user } = renderWithProviders(
            <SprintModalHarness mode="edit" initial={{ title: 'Sprint 4', startDate: '4.05.2026', endDate: '18.05.2026' }} onSave={onSave} />,
        )
        const end = screen.getByLabelText('Data zakończenia')

        await user.clear(end)
        await user.type(end, '1.05.2026{Enter}')
        expect(screen.getByRole('alert')).toHaveTextContent(DATE_ERROR)
        expect(screen.getByRole('button', { name: 'Zapisz zmiany' })).toBeDisabled()
        expect(onSave).not.toHaveBeenCalled()

        // Ten sam dzień przy edycji jest dozwolony (backend odrzuca dopiero start po końcu).
        await user.clear(end)
        await user.type(end, '4.05.2026{Enter}')
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(onSave).toHaveBeenCalledTimes(1)
    })
})

describe('Projekt – edycja', () => {
    const initial: EditProjectDraft = {
        name: 'Sklep',
        description: '',
        startDate: '1.05.2026',
        endDate: '30.06.2026',
        memberIds: [],
        hexColor: '#0072B2',
    }

    function ProjectEditHarness({ onSave }: { onSave: () => void }) {
        const [draft, setDraft] = useState(initial)
        return (
            <ProjectEditModal
                isOpen
                projectId="project-1"
                draft={draft}
                members={[]}
                isActive
                onClose={() => {}}
                onSave={onSave}
                onChangeClient={() => {}}
                onArchive={() => {}}
                onDelete={() => {}}
                onDraftChange={(updater) => setDraft(updater)}
                onToggleMember={() => {}}
                methodology="scrum"
                onMethodologyChange={() => {}}
            />
        )
    }

    const mockEditData = () => {
        respond('get', '/api/utils/default-colors', ['#0072B2', '#D55E00'])
        respond('get', '/api/projects/project-1/assignment-labels', [])
    }

    it('zmiana koloru i Enter zapisuje (regresja z #503)', async () => {
        mockEditData()
        const onSave = vi.fn()
        const { user } = renderWithProviders(<ProjectEditHarness onSave={onSave} />)

        // Paleta projektu – edytor etykiet w tym samym popupie ma własną paletę z tymi samymi kolorami.
        const projectPalette = screen.getByRole('radiogroup', { name: 'Kolor projektu' })
        await user.click(await within(projectPalette).findByRole('radio', { name: 'Kolor #D55E00' }))
        await user.keyboard('{Enter}')

        expect(onSave).toHaveBeenCalledTimes(1)
    })

    it('data końca przed startem: błąd pod datami, zapis i Enter zablokowane', async () => {
        mockEditData()
        const onSave = vi.fn()
        const { user } = renderWithProviders(<ProjectEditHarness onSave={onSave} />)
        const end = screen.getByLabelText('Data zakończenia')

        await user.clear(end)
        await user.type(end, '30.04.2026{Enter}')

        expect(screen.getByRole('alert')).toHaveTextContent(DATE_ERROR)
        expect(end).toHaveAttribute('aria-describedby', 'edit-project-date-error')
        expect(screen.getByRole('button', { name: 'Zapisz zmiany' })).toBeDisabled()
        expect(onSave).not.toHaveBeenCalled()
    })
})
