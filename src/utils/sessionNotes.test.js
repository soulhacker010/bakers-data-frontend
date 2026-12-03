/**
 * Session notes survive a refresh, a wellness check-in and a dead tablet.
 *
 * Found 3 Dec 2026: notes lived only in the page until End Session while a
 * badge said "Auto-saved". They are now kept on the device on every change
 * and saved to the server a few seconds after typing stops.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { loadNotesDraft, saveNotesDraft, clearNotesDraft, startingNotes, notesStatusLabel } from './sessionNotes'

beforeEach(() => {
    const store = new Map()
    globalThis.localStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
    }
})

describe('the device copy', () => {
    it('keeps notes per session', () => {
        saveNotesDraft(5, 'Calm start')
        saveNotesDraft(6, 'Other session')
        expect(loadNotesDraft(5)).toBe('Calm start')
        expect(loadNotesDraft(6)).toBe('Other session')
        clearNotesDraft(5)
        expect(loadNotesDraft(5)).toBeNull()
        expect(loadNotesDraft(6)).toBe('Other session')
    })

    it('keeps working when the browser refuses storage', () => {
        globalThis.localStorage = {
            getItem: () => { throw new Error('blocked') },
            setItem: () => { throw new Error('blocked') },
            removeItem: () => { throw new Error('blocked') },
        }
        expect(() => saveNotesDraft(5, 'x')).not.toThrow()
        expect(loadNotesDraft(5)).toBeNull()
        expect(() => clearNotesDraft(5)).not.toThrow()
    })
})

describe('startingNotes', () => {
    it('uses the server copy when the device has nothing newer', () => {
        expect(startingNotes('From server', null)).toEqual({ notes: 'From server', unsynced: false })
        expect(startingNotes('Same', 'Same')).toEqual({ notes: 'Same', unsynced: false })
        expect(startingNotes(null, null)).toEqual({ notes: '', unsynced: false })
    })

    it('prefers the device copy that never reached the server', () => {
        expect(startingNotes('Old', 'Old plus what I typed offline'))
            .toEqual({ notes: 'Old plus what I typed offline', unsynced: true })
    })

    it('honours a deliberate clear made on the device', () => {
        expect(startingNotes('Old', '')).toEqual({ notes: '', unsynced: true })
    })
})

describe('notesStatusLabel', () => {
    it('says only what is true', () => {
        expect(notesStatusLabel('saving')).toBe('Saving...')
        expect(notesStatusLabel('saved')).toBe('Saved')
        expect(notesStatusLabel('offline')).toBe('Not saved yet, kept on this device')
        expect(notesStatusLabel('idle')).toBeNull()
    })
})
