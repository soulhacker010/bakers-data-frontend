/**
 * Session notes, kept safe while a session runs.
 *
 * Until 3 Dec 2026 notes lived only in the page until End Session while a
 * badge claimed "Auto-saved"; a refresh, a wellness check-in or a dead tablet
 * lost them. Every change is now kept on the device, and the page saves to
 * the server a few seconds after typing stops. The device copy is the newer
 * one whenever the two differ, because it only differs when a save has not
 * gone through yet.
 */

const key = (sessionId) => `session_notes_draft_${sessionId}`

export function loadNotesDraft(sessionId) {
    try {
        return localStorage.getItem(key(sessionId))
    } catch {
        return null
    }
}

export function saveNotesDraft(sessionId, text) {
    try { localStorage.setItem(key(sessionId), text) } catch { /* the server copy still saves */ }
}

export function clearNotesDraft(sessionId) {
    try { localStorage.removeItem(key(sessionId)) } catch { /* nothing to clear */ }
}

/** Which notes to open the session with, and whether they still need saving. */
export function startingNotes(serverNotes, draft) {
    const server = serverNotes || ''
    if (draft != null && draft !== server) return { notes: draft, unsynced: true }
    return { notes: server, unsynced: false }
}

/** The badge beside the notes box: never claims a save that did not happen. */
export function notesStatusLabel(status) {
    return {
        saving: 'Saving...',
        saved: 'Saved',
        offline: 'Not saved yet, kept on this device',
    }[status] || null
}
