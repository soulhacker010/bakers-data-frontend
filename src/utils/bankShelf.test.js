/**
 * Keeping a busy shelf readable.
 *
 * Found on production 3 Dec 2026, after Dena put 105 programs on the shelf in
 * two nights: subfolders split by capitals ("communication" beside
 * "Communication"), two programs saved twice under the same name, and folder
 * lists long enough to scroll for a while.
 */
import { describe, it, expect } from 'vitest'
import { mergeSubfolders, sortPrograms, findSameName, subfolderSuggestions } from './bankShelf'

const p = (id, name, subfolder = null, created_at = '2026-12-01T00:00:00', folder_id = 1) =>
    ({ id, name, subfolder, created_at, folder_id })

describe('mergeSubfolders', () => {
    it('treats the same word in different capitals as one subfolder', () => {
        const chips = mergeSubfolders([
            p(1, 'A', 'Communication'), p(2, 'B', 'communication'),
            p(3, 'C', 'Communication'), p(4, 'D', 'Attending'),
        ])
        expect(chips).toEqual([
            { key: 'attending', label: 'Attending', count: 1 },
            { key: 'communication', label: 'Communication', count: 3 },
        ])
    })

    it('labels a chip with the spelling most people used', () => {
        const chips = mergeSubfolders([p(1, 'A', 'labeling'), p(2, 'B', 'labeling'), p(3, 'C', 'Labeling')])
        expect(chips[0].label).toBe('labeling')
    })

    it('breaks a tie in favour of the capitalised spelling', () => {
        const chips = mergeSubfolders([p(1, 'A', 'attending'), p(2, 'B', 'Attending')])
        expect(chips[0].label).toBe('Attending')
    })

    it('ignores stray spaces and programs with no subfolder', () => {
        const chips = mergeSubfolders([p(1, 'A', ' Vocal '), p(2, 'B', 'Vocal'), p(3, 'C', null), p(4, 'D', '  ')])
        expect(chips).toEqual([{ key: 'vocal', label: 'Vocal', count: 2 }])
    })
})

describe('sortPrograms', () => {
    const list = [
        p(1, 'manding', null, '2026-12-01T10:00:00'),
        p(2, 'Attending to name', null, '2026-12-02T10:00:00'),
        p(3, 'Labeling', null, '2026-11-30T10:00:00'),
    ]

    it('sorts A to Z without caring about capitals', () => {
        expect(sortPrograms(list, 'az').map((x) => x.id)).toEqual([2, 3, 1])
    })

    it('sorts newest first', () => {
        expect(sortPrograms(list, 'newest').map((x) => x.id)).toEqual([2, 1, 3])
    })

    it('leaves the list it was given alone', () => {
        sortPrograms(list, 'az')
        expect(list.map((x) => x.id)).toEqual([1, 2, 3])
    })
})

describe('findSameName', () => {
    const shelf = [p(1, 'Social cues'), p(2, 'Maintains eye contact')]

    it('finds a program of the same name, ignoring capitals and spaces', () => {
        expect(findSameName(shelf, '  social CUES ')?.id).toBe(1)
    })

    it('does not count the program being edited as its own duplicate', () => {
        expect(findSameName(shelf, 'Social cues', 1)).toBeNull()
    })

    it('says nothing for a blank or new name', () => {
        expect(findSameName(shelf, '   ')).toBeNull()
        expect(findSameName(shelf, 'Tacting')).toBeNull()
    })
})

describe('subfolderSuggestions', () => {
    it('offers the subfolders already used in that folder, merged', () => {
        const shelf = [
            p(1, 'A', 'Vocal', undefined, 1), p(2, 'B', 'vocal', undefined, 1),
            p(3, 'C', 'Labeling', undefined, 1), p(4, 'D', 'Classroom', undefined, 2),
        ]
        expect(subfolderSuggestions(shelf, 1)).toEqual(['Labeling', 'Vocal'])
        expect(subfolderSuggestions(shelf, '2')).toEqual(['Classroom'])
        expect(subfolderSuggestions(shelf, null)).toEqual([])
    })
})
