/**
 * Sessions Service - CRUD operations for data collection sessions
 */
import api from './api'

/**
 * Get all sessions, optionally filtered
 * @param {Object} options - { clientId, dateFrom, dateTo, limit }
 * @returns {Array} - List of sessions
 */
function sessionParams(options = {}) {
    const params = new URLSearchParams()

    // Both spellings, because the pages pass both and dropping the filter is
    // silent: the client page asked with client_id and listed the most recent
    // sessions across every client instead of that one's (Dena, 28 Oct 2026).
    // getPrograms has accepted both for the same reason since July.
    const clientId = options.clientId ?? options.client_id
    if (clientId != null && clientId !== '') {
        params.append('client_id', clientId)
    }
    if (options.dateFrom) {
        params.append('date_from', options.dateFrom)
    }
    if (options.dateTo) {
        params.append('date_to', options.dateTo)
    }
    // Search and status run on the server, across the whole history. Search
    // used to filter only the sessions already loaded (3 Dec 2026).
    if (options.search && options.search.trim()) {
        params.append('search', options.search.trim())
    }
    if (options.status) {
        params.append('status', options.status)
    }
    return params
}

export const getSessions = async (options = {}) => {
    const params = sessionParams(options)
    if (options.limit) {
        params.append('limit', options.limit)
    }
    if (options.offset) {
        params.append('offset', options.offset)
    }
    const response = await api.get(`/api/sessions?${params.toString()}`)
    return response.data
}

/**
 * How many sessions match the same filters, for "Showing 100 of 1,240".
 * A list capped at a page size used to read as the whole history.
 */
export const countSessions = async (options = {}) => {
    const response = await api.get(`/api/sessions/count?${sessionParams(options).toString()}`)
    return response.data.total
}

/**
 * Get a single session by ID with full details
 * @param {number} sessionId 
 * @returns {Object} - Session data with session_data
 */
export const getSession = async (sessionId) => {
    const response = await api.get(`/api/sessions/${sessionId}`)
    return response.data
}

/**
 * Start a new therapy session
 * @param {number} clientId - Client to start session for
 * @param {string|null} sessionDate - Optional date for backdating (YYYY-MM-DD)
 * @returns {Object} - Created session with details
 */
export const startSession = async (clientId, sessionDate = null) => {
    const payload = { client_id: clientId }
    if (sessionDate) {
        payload.session_date = sessionDate
    }
    const response = await api.post('/api/sessions/start', payload)
    return response.data
}

/**
 * Record a data point during a session
 * @param {number} sessionId 
 * @param {Object} dataPoint - { program_id, data_type, result, prompt_level, count, duration_seconds, notes }
 * @returns {Object} - Created session data
 */
export const recordSessionData = async (sessionId, dataPoint) => {
    const response = await api.post(`/api/sessions/${sessionId}/data`, dataPoint)
    return response.data
}

/**
 * End a therapy session
 * @param {number} sessionId 
 * @param {Object} endData - { notes }
 * @returns {Object} - Completed session with summary
 */
export const endSession = async (sessionId, notes = '') => {
    const response = await api.put(`/api/sessions/${sessionId}/end`, { notes })
    return response.data
}

/**
 * Save notes while the session runs (they used to reach the server only at End)
 * @param {number} sessionId
 * @param {string} notes
 */
export const saveSessionNotes = async (sessionId, notes) => {
    const response = await api.put(`/api/sessions/${sessionId}/notes`, { notes })
    return response.data
}

/**
 * Delete a session
 * @param {number} sessionId
 */
export const deleteSession = async (sessionId) => {
    await api.delete(`/api/sessions/${sessionId}`)
}

/**
 * Edit session data (BCBA only)
 * @param {number} dataId - Session data ID
 * @param {Object} updateData - { result, prompt_level, count, duration_seconds, notes, edit_reason }
 * @returns {Object} - Updated session data
 */
export const editSessionData = async (dataId, updateData) => {
    const response = await api.put(`/api/sessions/data/${dataId}`, updateData)
    return response.data
}

/**
 * Delete session data point
 *
 * The reason is recorded against the row and in the audit entry. Correcting a
 * value has always required one; removing it outright did not, which left the
 * more destructive of the two as the less accountable.
 *
 * @param {number} dataId - Session data ID to delete
 * @param {string} [reason] - why the value is being removed
 */
export const deleteSessionData = async (dataId, reason) => {
    const query = reason ? `?reason=${encodeURIComponent(reason)}` : ''
    await api.delete(`/api/sessions/data/${dataId}${query}`)
}

/**
 * Enter a percentage for a past session without re-keying every trial.
 * @param {Object} entry - { client_id, program_id, date, percentage, notes? }
 */
export const recordSummaryEntry = async (entry) => {
    const response = await api.post('/api/sessions/summary', entry)
    return response.data
}

/**
 * Pause an active therapy session
 * @param {number} sessionId 
 * @returns {Object} - Pause confirmation with pause_started_at
 */
export const pauseSession = async (sessionId) => {
    const response = await api.post(`/api/sessions/${sessionId}/pause`)
    return response.data
}

/**
 * Resume a paused therapy session
 * @param {number} sessionId 
 * @returns {Object} - Resume confirmation with total_paused_seconds
 */
export const resumeSession = async (sessionId) => {
    const response = await api.post(`/api/sessions/${sessionId}/resume`)
    return response.data
}

/**
 * Edit session start/end times (BCBA/admin only)
 * @param {number} sessionId
 * @param {Object} timeData - { start_time?, end_time?, edit_reason }
 */
export const editSessionTimes = async (sessionId, timeData) => {
    const response = await api.put(`/api/sessions/${sessionId}/edit-times`, timeData)
    return response.data
}

export default {
    getSessions,
    countSessions,
    getSession,
    startSession,
    recordSessionData,
    endSession,
    saveSessionNotes,
    deleteSession,
    editSessionData,
    deleteSessionData,
    recordSummaryEntry,
    pauseSession,
    resumeSession,
    editSessionTimes,
}

