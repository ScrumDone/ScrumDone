import { describe, expect, it } from 'vitest'
import { makeMessage } from '../test/fixtures'
import { buildMessageThreads } from './messageThreads'

describe('Wątki wiadomości', () => {
    it('odpowiedzi trafiają pod wiadomość nadrzędną, a odpowiedź na odpowiedź – do tego samego wątku', () => {
        const root = makeMessage({ id: 'a' })
        const other = makeMessage({ id: 'b' })
        const reply = makeMessage({ id: 'a1', parentMessageId: 'a', createdAt: '2026-05-01T09:00:00Z' })
        const replyToReply = makeMessage({ id: 'a2', parentMessageId: 'a1', createdAt: '2026-05-01T10:00:00Z' })

        const threads = buildMessageThreads([root, reply, other, replyToReply])

        expect(threads.map((t) => t.root.id)).toEqual(['a', 'b'])
        expect(threads[0]?.replies.map((m) => m.id)).toEqual(['a1', 'a2'])
        expect(threads[1]?.replies).toEqual([])
    })

    it('odpowiedzi w wątku są od najstarszej', () => {
        const threads = buildMessageThreads([
            makeMessage({ id: 'a' }),
            makeMessage({ id: 'late', parentMessageId: 'a', createdAt: '2026-05-02T12:00:00Z' }),
            makeMessage({ id: 'early', parentMessageId: 'a', createdAt: '2026-05-02T08:00:00Z' }),
        ])

        expect(threads[0]?.replies.map((m) => m.id)).toEqual(['early', 'late'])
    })

    it('odpowiedź, której wiadomości nadrzędnej nie ma na liście, staje się osobnym wątkiem (nie znika)', () => {
        const threads = buildMessageThreads([makeMessage({ id: 'orphan', parentMessageId: 'deleted' })])
        expect(threads.map((t) => t.root.id)).toEqual(['orphan'])
    })
})
