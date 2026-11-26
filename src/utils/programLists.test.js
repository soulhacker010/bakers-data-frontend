/**
 * On hold is paused, not put away. See programLists.js for the bug this
 * fences: the All Programs page reporting zero programs while an on-hold
 * program sat in the practice.
 */
import { describe, it, expect } from 'vitest'
import { visiblePrograms, archivedPrograms } from './programLists'

const sample = [
    { id: 1, name: 'Running', is_active: true, status: 'active' },
    { id: 2, name: 'Paused', is_active: false, status: 'on-hold' },
    { id: 3, name: 'Put away', is_active: false, status: 'archived' },
    { id: 4, name: 'Finished', is_active: false, status: 'mastered' },
]

describe('the program buckets', () => {
    it('keeps an on-hold program with the visible ones', () => {
        expect(visiblePrograms(sample).map((p) => p.id)).toEqual([1, 2])
    })

    it('keeps the archived tab for programs somebody put away', () => {
        expect(archivedPrograms(sample).map((p) => p.id)).toEqual([3, 4])
    })

    it('never loses a program between the two buckets', () => {
        const all = [...visiblePrograms(sample), ...archivedPrograms(sample)]
        expect(all.map((p) => p.id).sort()).toEqual([1, 2, 3, 4])
    })
})
