import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { apiUrl } from '../test/api'
import { server } from '../test/server'
import {
    clearProfilePictureCache,
    ensureProfilePictureSrc,
    peekProfilePictureSrc,
    resetProfilePictureMemoryCache,
} from './profilePictureCache'

const PICTURE_PATH = '/api/users/user-1/profile-picture'
const PICTURE_URL = `${PICTURE_PATH}?v=1`
const PNG_BYTES = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
    (char) => char.charCodeAt(0),
)

describe('Cache zdjęć profilowych', () => {
    afterEach(() => {
        clearProfilePictureCache()
    })

    it('drugie pobranie tego samego zdjęcia nie idzie ponownie do API', async () => {
        let requests = 0
        server.use(
            http.get(apiUrl(PICTURE_PATH), () => {
                requests += 1
                return new HttpResponse(PNG_BYTES, { headers: { 'Content-Type': 'image/png' } })
            }),
        )

        const first = await ensureProfilePictureSrc(PICTURE_URL)
        const second = await ensureProfilePictureSrc(PICTURE_URL)

        expect(first).toBeTruthy()
        expect(second).toBe(first)
        expect(requests).toBe(1)
    })

    it('po odświeżeniu strony bierze zdjęcie z localStorage', async () => {
        let requests = 0
        server.use(
            http.get(apiUrl(PICTURE_PATH), () => {
                requests += 1
                return new HttpResponse(PNG_BYTES, { headers: { 'Content-Type': 'image/png' } })
            }),
        )

        await ensureProfilePictureSrc(PICTURE_URL)
        resetProfilePictureMemoryCache()

        const restored = peekProfilePictureSrc(PICTURE_URL)
        expect(restored).toMatch(/^data:image\//)
        expect(await ensureProfilePictureSrc(PICTURE_URL)).toBe(restored)
        expect(requests).toBe(1)
    })
})
