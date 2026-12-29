import { screen, within } from '@testing-library/react'
import { DndContext, MouseSensor, useSensor, useSensors } from '@dnd-kit/core'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { respond } from '../../test/api'
import { makeAssignment, paged } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import type { CalendarTask } from '../../types/calendar'
import CalendarNoDeadlineTasks from './CalendarNoDeadlineTasks'
import MonthCalendar from './MonthCalendar'

/** Kontekst przeciągania jak w kalendarzu (useCalendarDueDateDrag): drag dopiero po 8 px, więc zwykłe kliknięcie to kliknięcie. */
function CalendarDnd({ children }: { children: ReactNode }) {
    const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 8 } }))
    return <DndContext sensors={sensors}>{children}</DndContext>
}

const task = (id: string, date: string, title = `Zadanie ${id}`): CalendarTask => ({ id, title, date, colorVariant: 'blue' })

/** Komórka dnia w siatce miesiąca – po numerze dnia (pierwsze wystąpienie w bieżącym miesiącu). */
const dayCell = (day: number) => {
    const numbers = screen.getAllByText(String(day), { selector: 'p' })
    // Siatka zaczyna się od końcówki poprzedniego miesiąca – bierzemy numer dnia w kolorze bieżącego miesiąca.
    const current = numbers.find((element) => element.className.includes('text-slate-900')) ?? numbers[0]!
    return current.parentElement as HTMLElement
}

const renderMonth = (tasks: CalendarTask[], extra: Partial<React.ComponentProps<typeof MonthCalendar>> = {}) =>
    renderWithProviders(
        <CalendarDnd>
            <MonthCalendar currentDate={new Date(2026, 4, 15)} tasks={tasks} {...extra} />
        </CalendarDnd>,
    )

describe('Kalendarz miesiąca', () => {
    it('zadania są w komórkach swoich dni, a kliknięcie otwiera zadanie', async () => {
        const { user } = renderMonth([task('a', '2026-05-04', 'Spotkanie'), task('b', '2026-05-20', 'Wdrożenie')])

        expect(within(dayCell(4)).getByText('Spotkanie')).toBeInTheDocument()
        expect(within(dayCell(20)).getByText('Wdrożenie')).toBeInTheDocument()
        expect(within(dayCell(5)).queryByText('Spotkanie')).not.toBeInTheDocument()

        await user.click(screen.getByText('Wdrożenie'))
        expect(screen.getByTestId('location')).toHaveTextContent('/task/b')
    })

    it('„+N więcej”, gdy dzień ma więcej zadań niż wczytano; kliknięcie przekazuje dzień', async () => {
        const onShowMore = vi.fn()
        const { user } = renderMonth([task('a', '2026-05-12'), task('b', '2026-05-12')], {
            dayTotals: { '2026-05-12': 5 },
            onShowMore,
        })

        await user.click(within(dayCell(12)).getByRole('button', { name: '+3 więcej' }))

        expect(onShowMore).toHaveBeenCalledWith('2026-05-12')
        // Dzień, w którym wszystko się zmieściło, nie ma przycisku.
        expect(screen.getAllByRole('button', { name: /więcej/ })).toHaveLength(1)
    })
})

describe('Zadania bez terminu', () => {
    it('pokazuje tylko zadania bez terminu (z licznikiem) i dzieli je na strony po 9', async () => {
        const noDue = Array.from({ length: 10 }, (_, i) => makeAssignment({ id: `n${i}`, name: `Bez terminu ${i + 1}` }))
        respond('get', '/api/assignments', paged([...noDue, makeAssignment({ id: 'd', name: 'Z terminem', dueDate: '2026-05-10T00:00:00Z' })]))
        renderWithProviders(
            <CalendarDnd>
                <CalendarNoDeadlineTasks />
            </CalendarDnd>,
        )

        expect(await screen.findByRole('heading', { name: 'Zadania bez deadline (10)' })).toBeInTheDocument()
        expect(screen.getByText('Bez terminu 1')).toBeInTheDocument()
        expect(screen.queryByText('Bez terminu 10')).not.toBeInTheDocument()
        expect(screen.queryByText('Z terminem')).not.toBeInTheDocument()
    })
})
