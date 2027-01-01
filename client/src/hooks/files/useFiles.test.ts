import { waitFor } from '@testing-library/react'
import { http } from 'msw'
import { expect, it } from 'vitest'
import { apiUrl, problem } from '../../test/api'
import { paged } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { useMessageFiles } from './useFiles'

it('załączniki ponad 100 wiadomości: paczki po 100 id, bo więcej API odrzuca', async () => {
    const batches: number[] = []
    server.use(
        http.get(apiUrl('/api/files'), ({ request }) => {
            const ids = new URL(request.url).searchParams.getAll('messageIds')
            batches.push(ids.length)
            return ids.length > 100 ? problem(400) : Response.json(paged(ids.map((id) => ({ id: `f-${id}`, messageId: id }))))
        }),
    )
    const messageIds = Array.from({ length: 120 }, (_, index) => `m${index}`)
    const { result } = renderHookWithProviders(() => useMessageFiles(messageIds), undefined)

    await waitFor(() => expect(result.current.data).toHaveLength(120))
    expect(batches.sort((a, b) => b - a)).toEqual([100, 20])
})
