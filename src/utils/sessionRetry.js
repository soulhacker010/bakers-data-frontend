/**
 * Session Data Retry Queue
 *
 * Buffers data points that never reached the server (dropped wifi, a busy
 * server, an expired login being refreshed) in localStorage and retries them.
 *
 * Critical for production: therapists collecting behavioral data cannot lose
 * data points, and must never be told a point saved when it did not.
 *
 * Until 3 Dec 2026 every failure was queued, refusals included (a program
 * put on hold mid-session); the queue was tried once at End Session, points
 * still failing after five tries were dropped with only a console line, and
 * a successful end wiped the whole queue, other sessions' points included.
 * Now: a refusal is thrown back to the screen at once, a point that never
 * arrived is retried until it does, and each session's points are its own.
 */

const RETRY_QUEUE_KEY = 'session_retry_queue'
const MAX_QUEUE_AGE_MS = 24 * 60 * 60 * 1000  // 24 hours

/**
 * Whether retrying can never help: the server answered and refused (a 4xx),
 * other than an expired login (401), a timeout (408) or rate limiting (429).
 * No status means the request never got an answer, which is worth retrying.
 */
export const isPermanentFailure = (err) => {
    if (err?.message?.includes('ended session')) return true
    const status = err?.status
    if (!status) return false
    return status >= 400 && status < 500 && ![401, 408, 429].includes(status)
}

const getQueue = () => {
    try {
        const data = localStorage.getItem(RETRY_QUEUE_KEY)
        if (!data) return []
        const queue = JSON.parse(data)
        const cutoff = Date.now() - MAX_QUEUE_AGE_MS
        return queue.filter(item => item.timestamp > cutoff)
    } catch {
        return []
    }
}

const saveQueue = (queue) => {
    try {
        localStorage.setItem(RETRY_QUEUE_KEY, JSON.stringify(queue))
    } catch (e) {
        console.error('Failed to save retry queue:', e)
    }
}

let nextKey = 0
const newKey = () => `${Date.now()}-${nextKey++}-${Math.random().toString(36).slice(2, 8)}`

/**
 * Add a data point that never reached the server. `localId` is the id the
 * screen shows it under, so a later refusal can take it back off the screen.
 */
export const enqueueDataPoint = (sessionId, dataPoint, localId = null) => {
    const queue = getQueue()
    queue.push({ key: newKey(), sessionId, dataPoint, localId, timestamp: Date.now() })
    saveQueue(queue)
}

// One retry pass at a time per session: a double tap on End Session, or the
// background retry firing during the end, must not post every point twice.
const inFlight = new Map()

/**
 * Try every waiting point for a session (or all sessions when none is given).
 *
 * @returns {{ succeeded: number, rejected: {localId, message}[], remaining: number }}
 *   `rejected` are points the server refused; they are out of the queue and
 *   the screen must say so. `remaining` still could not reach the server.
 */
export const processRetryQueue = (recordFn, { sessionId } = {}) => {
    const flightKey = sessionId ?? '*'
    if (inFlight.has(flightKey)) return inFlight.get(flightKey)

    const run = (async () => {
        const mine = (item) => sessionId == null || item.sessionId === sessionId
        const batch = getQueue().filter(mine)
        let succeeded = 0
        const rejected = []
        const done = new Set()

        for (const item of batch) {
            try {
                await recordFn(item.sessionId, item.dataPoint)
                succeeded++
                done.add(item.key)
            } catch (err) {
                if (isPermanentFailure(err)) {
                    rejected.push({ localId: item.localId ?? null, message: err.message })
                    done.add(item.key)
                }
            }
        }

        // Re-read: points recorded while this pass ran were added meanwhile.
        const left = getQueue().filter(item => !done.has(item.key))
        saveQueue(left)
        return { succeeded, rejected, remaining: left.filter(mine).length }
    })()

    inFlight.set(flightKey, run)
    return run.finally(() => inFlight.delete(flightKey))
}

/** How many points are waiting, for one session or all. */
export const getRetryQueueCount = (sessionId) => {
    const queue = getQueue()
    return sessionId == null ? queue.length : queue.filter(item => item.sessionId === sessionId).length
}

/** A session's waiting points, so a refreshed screen still shows them. */
export const queuedDataPoints = (sessionId) =>
    getQueue().filter(item => item.sessionId === sessionId)

/** Drop a session's waiting points (all sessions' when none is given). */
export const clearRetryQueue = (sessionId) => {
    if (sessionId == null) {
        try { localStorage.removeItem(RETRY_QUEUE_KEY) } catch { /* nothing to clear */ }
        return
    }
    saveQueue(getQueue().filter(item => item.sessionId !== sessionId))
}

/**
 * Record a data point, queueing it if it never reached the server.
 *
 * @returns {Promise<boolean>} true if saved now, false if queued for retry
 * @throws the server's refusal, which no retry can fix
 */
export const recordWithRetry = async (recordFn, sessionId, dataPoint, localId = null) => {
    try {
        await recordFn(sessionId, dataPoint)
        return true
    } catch (err) {
        if (isPermanentFailure(err)) throw err
        enqueueDataPoint(sessionId, dataPoint, localId)
        return false
    }
}
