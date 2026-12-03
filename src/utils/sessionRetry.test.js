/**
 * The retry queue must never lose a data point quietly.
 *
 * Found 3 Dec 2026: every failed save was queued, including ones the server
 * had refused outright (a program put on hold mid-session); the queue was
 * tried once at End Session, anything still failing after five tries was
 * dropped with a console line, and a successful end wiped the whole queue,
 * other sessions' points included, under a "Session saved" toast.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
    isPermanentFailure, recordWithRetry, processRetryQueue,
    getRetryQueueCount, clearRetryQueue, queuedDataPoints,
} from './sessionRetry'

const fail = (status, message = 'nope') => Object.assign(new Error(message), { status })
const offline = () => fail(0, 'Network error. Please check your connection.')

// The shared test setup mocks localStorage with stubs that store nothing;
// the queue's whole job is storing, so it gets a real in-memory one here.
beforeEach(() => {
    const store = new Map()
    globalThis.localStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
        clear: () => store.clear(),
    }
})

describe('isPermanentFailure', () => {
    it('treats a refusal as permanent', () => {
        expect(isPermanentFailure(fail(400))).toBe(true)
        expect(isPermanentFailure(fail(403))).toBe(true)
        expect(isPermanentFailure(fail(404))).toBe(true)
        expect(isPermanentFailure(fail(422))).toBe(true)
    })

    it('treats a dropped connection, a busy server or an expired login as worth retrying', () => {
        expect(isPermanentFailure(offline())).toBe(false)
        expect(isPermanentFailure(fail(500))).toBe(false)
        expect(isPermanentFailure(fail(503))).toBe(false)
        expect(isPermanentFailure(fail(429))).toBe(false)
        expect(isPermanentFailure(fail(401))).toBe(false)
        expect(isPermanentFailure(new Error('no status at all'))).toBe(false)
    })
})

describe('recordWithRetry', () => {
    it('says saved when the server took it', async () => {
        expect(await recordWithRetry(vi.fn().mockResolvedValue({}), 1, { count: 1 }, 'a')).toBe(true)
        expect(getRetryQueueCount(1)).toBe(0)
    })

    it('queues a point that never arrived', async () => {
        expect(await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { count: 1 }, 'a')).toBe(false)
        expect(getRetryQueueCount(1)).toBe(1)
    })

    it('throws a refusal instead of queueing it, so the screen can say so', async () => {
        await expect(recordWithRetry(vi.fn().mockRejectedValue(fail(400, 'Program is on hold')), 1, {}, 'a'))
            .rejects.toThrow('Program is on hold')
        expect(getRetryQueueCount(1)).toBe(0)
    })
})

describe('processRetryQueue', () => {
    it('keeps retrying a point that still cannot reach the server, however many times', async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { count: 1 }, 'a')
        const down = vi.fn().mockRejectedValue(offline())
        for (let i = 0; i < 8; i++) await processRetryQueue(down, { sessionId: 1 })
        expect(getRetryQueueCount(1)).toBe(1)
        const up = vi.fn().mockResolvedValue({})
        const result = await processRetryQueue(up, { sessionId: 1 })
        expect(result).toEqual({ succeeded: 1, rejected: [], remaining: 0 })
        expect(up).toHaveBeenCalledWith(1, { count: 1 })
    })

    it('hands back a point the server refuses on retry, with its screen id and reason', async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { count: 1 }, 'local-7')
        const result = await processRetryQueue(vi.fn().mockRejectedValue(fail(400, 'Program is on hold')), { sessionId: 1 })
        expect(result.rejected).toEqual([{ localId: 'local-7', message: 'Program is on hold' }])
        expect(result.remaining).toBe(0)
        expect(getRetryQueueCount(1)).toBe(0)
    })

    it('only touches the session it was asked about', async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { n: 1 }, 'a')
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 2, { n: 2 }, 'b')
        const up = vi.fn().mockResolvedValue({})
        await processRetryQueue(up, { sessionId: 1 })
        expect(up).toHaveBeenCalledTimes(1)
        expect(getRetryQueueCount(1)).toBe(0)
        expect(getRetryQueueCount(2)).toBe(1)
    })

    it('sends each point once when two retries overlap (a double tap on End Session)', async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { n: 1 }, 'a')
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { n: 2 }, 'b')
        const up = vi.fn().mockResolvedValue({})
        await Promise.all([processRetryQueue(up, { sessionId: 1 }), processRetryQueue(up, { sessionId: 1 })])
        expect(up).toHaveBeenCalledTimes(2)
    })

    it('keeps a point recorded while a retry was running', async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { n: 1 }, 'a')
        let release
        const slow = vi.fn(() => new Promise((r) => { release = r }))
        const running = processRetryQueue(slow, { sessionId: 1 })
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { n: 2 }, 'b')
        release({})
        await running
        expect(getRetryQueueCount(1)).toBe(1)
    })
})

describe('queuedDataPoints', () => {
    it("lists a session's waiting points so a refreshed screen still counts them", async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, { count: 1 }, 'local-1')
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 2, { count: 1 }, 'local-2')
        const waiting = queuedDataPoints(1)
        expect(waiting).toHaveLength(1)
        expect(waiting[0]).toMatchObject({ localId: 'local-1', dataPoint: { count: 1 } })
        expect(typeof waiting[0].timestamp).toBe('number')
    })
})

describe('clearRetryQueue', () => {
    it("clears one session's points and leaves the others", async () => {
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 1, {}, 'a')
        await recordWithRetry(vi.fn().mockRejectedValue(offline()), 2, {}, 'b')
        clearRetryQueue(1)
        expect(getRetryQueueCount(1)).toBe(0)
        expect(getRetryQueueCount(2)).toBe(1)
    })
})
