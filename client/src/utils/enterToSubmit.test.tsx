import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ENTER_SUBMIT_OFF, getEnterToSubmitProps } from './enterToSubmit'

function Popup({ onSubmit, canSubmit = true }: { onSubmit: () => void; canSubmit?: boolean }) {
    return (
        <div role="dialog" {...getEnterToSubmitProps(onSubmit, canSubmit)}>
            <input aria-label="Nazwa" />
            <textarea aria-label="Opis" />
            <input aria-label="Szukaj" {...ENTER_SUBMIT_OFF} />
            <button type="button">Anuluj</button>
            <div role="radio" aria-checked="false" tabIndex={0} aria-label="Kolor" />
            <form onSubmit={(e) => e.preventDefault()}>
                <input aria-label="Nowa etykieta" />
            </form>
            <div role="dialog" aria-label="Zagnieżdżony">
                <input aria-label="Pole w zagnieżdżonym" />
            </div>
        </div>
    )
}

const setup = (canSubmit = true) => {
    const onSubmit = vi.fn()
    render(<Popup onSubmit={onSubmit} canSubmit={canSubmit} />)
    return { onSubmit, user: userEvent.setup() }
}

describe('Enter w popupach', () => {
    it('Enter w zwykłym polu zatwierdza; Shift+Enter nie', async () => {
        const { onSubmit, user } = setup()
        await user.click(screen.getByLabelText('Nazwa'))

        await user.keyboard('{Shift>}{Enter}{/Shift}')
        expect(onSubmit).not.toHaveBeenCalled()
        await user.keyboard('{Enter}')
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    it('w opisie Enter robi nową linię, a zatwierdza Ctrl+Enter', async () => {
        const { onSubmit, user } = setup()
        await user.click(screen.getByLabelText('Opis'))

        await user.keyboard('{Enter}')
        expect(onSubmit).not.toHaveBeenCalled()
        await user.keyboard('{Control>}{Enter}{/Control}')
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    it('nie zatwierdza na przycisku, w polu oznaczonym jako „off”, w zagnieżdżonym formularzu ani w zagnieżdżonym popupie', async () => {
        const { onSubmit, user } = setup()

        for (const label of ['Szukaj', 'Nowa etykieta', 'Pole w zagnieżdżonym']) {
            await user.click(screen.getByLabelText(label))
            await user.keyboard('{Enter}')
        }
        screen.getByRole('button', { name: 'Anuluj' }).focus()
        await user.keyboard('{Enter}')

        expect(onSubmit).not.toHaveBeenCalled()
    })

    it('na kontrolce wyboru (np. próbce koloru) Enter zatwierdza', async () => {
        const { onSubmit, user } = setup()
        screen.getByLabelText('Kolor').focus()

        await user.keyboard('{Enter}')
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    it('gdy zapis jest niedozwolony (np. pusta nazwa albo trwa zapis), Enter nic nie robi', async () => {
        const { onSubmit, user } = setup(false)
        await user.click(screen.getByLabelText('Nazwa'))

        await user.keyboard('{Enter}')
        expect(onSubmit).not.toHaveBeenCalled()
    })
})
