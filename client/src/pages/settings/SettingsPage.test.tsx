import { fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl } from '../../test/api'
import { renderApp, TEST_USER } from '../../test/render'
import { server } from '../../test/server'

const PNG_BYTES = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
    (char) => char.charCodeAt(0),
)

describe('Ustawienia profilu', () => {
    it('zmiana zdjęcia wysyła plik do API i pokazuje zapisany avatar', async () => {
        const pictureUrl = `/api/users/${TEST_USER.id}/profile-picture?v=1`
        let uploaded = false

        const { user } = renderApp('/ustawienia')
        server.use(
            http.put(apiUrl('/api/users/current/profile-picture'), async ({ request }) => {
                const form = await request.formData()
                uploaded = form.get('File') != null || form.get('file') != null
                return HttpResponse.json({ ...TEST_USER, profilePictureUrl: pictureUrl })
            }),
            http.get(apiUrl('/api/users/current'), () =>
                HttpResponse.json(uploaded ? { ...TEST_USER, profilePictureUrl: pictureUrl } : TEST_USER),
            ),
            http.get(apiUrl(`/api/users/${TEST_USER.id}/profile-picture`), () =>
                new HttpResponse(PNG_BYTES, { headers: { 'Content-Type': 'image/png' } }),
            ),
        )

        expect(await screen.findByRole('heading', { name: 'Ustawienia' })).toBeInTheDocument()
        expect(screen.getByText('Imię i zdjęcie są zapisywane na serwerze.')).toBeInTheDocument()
        expect(screen.queryByText('Mock — zdjęcie nie jest wysyłane do API.')).not.toBeInTheDocument()

        const input = document.querySelector('input[type="file"]') as HTMLInputElement
        const file = new File([PNG_BYTES], 'avatar.png', { type: 'image/png' })
        await user.upload(input, file)

        await waitFor(() => {
            expect(uploaded).toBe(true)
        })
        expect(await screen.findByRole('status')).toHaveTextContent('Zdjęcie zostało zapisane.')
        expect(await screen.findByRole('button', { name: 'Usuń zdjęcie' })).toBeInTheDocument()
        expect(screen.getAllByLabelText('Avatar AT').length).toBeGreaterThan(0)
    })

    it('odrzuca plik, który nie jest obsługiwanym obrazem', async () => {
        renderApp('/ustawienia')

        expect(await screen.findByRole('heading', { name: 'Ustawienia' })).toBeInTheDocument()

        const input = document.querySelector('input[type="file"]') as HTMLInputElement
        const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
        fireEvent.change(input, { target: { files: [file] } })

        expect(await screen.findByRole('alert')).toHaveTextContent('Wybierz plik JPEG, PNG, WEBP albo GIF.')
    })
})
