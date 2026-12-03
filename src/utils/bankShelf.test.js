/**
 * Keeping a busy shelf readable.
 *
 * Found on production 3 Dec 2026, after Dena put 105 programs on the shelf in
 * two nights: subfolders split by capitals ("communication" beside
 * "Communication"), two programs saved twice under the same name, and folder
 * lists long enough to scroll for a while.
 */
import { describe, it, expect } from 'vitest'
import { mergeSubfolders, sortPrograms, findSameName, subfolderSuggestions, descriptionParagraphs } from './bankShelf'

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

describe('descriptionParagraphs', () => {
    // Dena writes teaching procedures in phases on one line; shown as typed
    // they read as one wall of text (3 Dec 2026).
    it('starts each phase on its own paragraph with its label apart', () => {
        const text = 'PHASE A: Present picture. (+) PHASE B: Partial model "SSS..." (-) PHASE C: No prompt.'
        expect(descriptionParagraphs(text)).toEqual([
            { label: 'PHASE A', body: 'Present picture. (+)' },
            { label: 'PHASE B', body: 'Partial model "SSS..." (-)' },
            { label: 'PHASE C', body: 'No prompt.' },
        ])
    })

    it('keeps the line breaks that were typed', () => {
        expect(descriptionParagraphs('First line.\n\nSecond line.')).toEqual([
            { label: null, body: 'First line.' },
            { label: null, body: 'Second line.' },
        ])
    })

    it('keeps text before the first phase, and any capitals of "phase"', () => {
        expect(descriptionParagraphs('Materials: cards. Phase 1: Model. phase 2 : Fade.')).toEqual([
            { label: null, body: 'Materials: cards.' },
            { label: 'Phase 1', body: 'Model.' },
            { label: 'phase 2', body: 'Fade.' },
        ])
    })

    it('takes a named phase, "PHASE A (Short Walk):", as one label', () => {
        // Grocery Store Navigation on production writes its phases this way.
        expect(descriptionParagraphs('PHASE A (Short Walk & Single Item): Walks beside the cart.\nPHASE B (Extended Walking): Walks the trip.')).toEqual([
            { label: 'PHASE A (Short Walk & Single Item)', body: 'Walks beside the cart.' },
            { label: 'PHASE B (Extended Walking)', body: 'Walks the trip.' },
        ])
    })

    it('does not split on the word phase without a label and colon', () => {
        expect(descriptionParagraphs('Move to the next phase when mastered.')).toEqual([
            { label: null, body: 'Move to the next phase when mastered.' },
        ])
    })

    it('gives nothing for an empty description', () => {
        expect(descriptionParagraphs('')).toEqual([])
        expect(descriptionParagraphs(null)).toEqual([])
    })
})
