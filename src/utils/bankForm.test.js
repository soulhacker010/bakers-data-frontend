/**
 * The contribute form's payload: what a BCBA types becomes what the bank
 * API accepts. The spec settled two doors into the bank before any code was
 * written, a form and saving an existing program; the form's screen was left
 * out of the first build and caught when Prince asked who adds programs
 * (28 Nov 2026). These tests hold the one part of it that has to be right.
 */
import { describe, it, expect } from 'vitest'
import { bankContributionPayload, validateContribution, formFromBankProgram, bankEditPayload, moveFolder } from './bankForm'

const base = {
    folderId: '3', name: '  Labeling Common Objects  ', subfolder: 'Labeling',
    description: 'Labels everyday objects.', programType: 'skill', dataType: 'trial',
    intervalSeconds: 30, observationMinutes: 10,
    targets: [
        { name: 'Labels 5 objects', threshold: '80', unit: 'percent', direction: '', sessions: '3' },
        { name: '   ', threshold: '80', unit: 'percent', direction: '', sessions: '3' },
    ],
    steps: [],
}

describe('bankContributionPayload', () => {
    it('trims, numbers, and drops blank target rows', () => {
        const p = bankContributionPayload(base)
        expect(p.folder_id).toBe(3)
        expect(p.name).toBe('Labeling Common Objects')
        expect(p.targets).toHaveLength(1)
        expect(p.targets[0]).toMatchObject({
            name: 'Labels 5 objects', mastery_threshold: 80,
            mastery_unit: 'percent', mastery_direction: null,
            mastery_consecutive_sessions: 3, position: 0,
        })
        expect(p.mastery_criteria).toBe('80% accuracy over 3 consecutive sessions')
    })

    it('turns an interval choice into the frequency-plus-default shape, targets included', () => {
        const p = bankContributionPayload({
            ...base, programType: 'behavior', dataType: 'partial_interval',
            targets: [{ name: 'Out of seat', threshold: '10', unit: 'percent', direction: 'below', sessions: '3' }],
        })
        expect(p.data_type).toBe('frequency')
        expect(p.default_measurement_type).toBe('partial_interval')
        expect(p.default_interval_count).toBe(20)
        // Every target carries the setup itself, so a copy is complete even
        // if the client program's default were ever changed.
        expect(p.targets[0]).toMatchObject({
            measurement_type: 'partial_interval', interval_seconds: 30, interval_count: 20,
        })
    })

    it('carries task steps only for task analysis, in order, blanks dropped', () => {
        const p = bankContributionPayload({
            ...base, dataType: 'task_analysis',
            steps: ['Turns on water', '', 'Wets hands'],
        })
        expect(p.task_steps.map((s) => [s.name, s.position])).toEqual([
            ['Turns on water', 0], ['Wets hands', 1],
        ])
        expect(bankContributionPayload({ ...base, steps: ['x'] }).task_steps).toEqual([])
    })
})

describe('validateContribution', () => {
    it('names what is missing in plain words', () => {
        expect(validateContribution({ ...base, name: ' ' })).toBe('Give the program a name.')
        expect(validateContribution({ ...base, folderId: '' })).toBe('Choose a folder.')
        expect(validateContribution({ ...base, targets: [] })).toBe('Add at least one target.')
    })

    it('refuses a percent above 100, but not a count or seconds', () => {
        const over = { name: 'T', threshold: '120', unit: 'percent', direction: '', sessions: '3' }
        expect(validateContribution({ ...base, targets: [over] }))
            .toBe('A percentage threshold cannot be above 100 (target "T").')
        expect(validateContribution({ ...base, targets: [{ ...over, unit: 'seconds' }] })).toBeNull()
    })

    it('passes a complete form', () => {
        expect(validateContribution(base)).toBeNull()
    })
})

describe('formFromBankProgram, for editing an entry', () => {
    const saved = {
        id: 5, folder_id: 3, name: 'Out of seat', subfolder: 'Classroom', description: 'd',
        program_type: 'behavior', data_type: 'frequency',
        default_measurement_type: 'partial_interval', default_interval_seconds: 30, default_interval_count: 20,
        targets: [{ id: 1, name: 'T1', mastery_threshold: 10, mastery_unit: 'percent',
            mastery_direction: 'below', mastery_consecutive_sessions: 3, position: 0 }],
        task_steps: [],
    }

    it('fills the form the way it was contributed', () => {
        const f = formFromBankProgram(saved)
        expect(f).toMatchObject({
            folderId: '3', name: 'Out of seat', subfolder: 'Classroom',
            programType: 'behavior', dataType: 'partial_interval',
            intervalSeconds: 30, observationMinutes: 10,
        })
        expect(f.targets[0]).toEqual({ name: 'T1', threshold: '10', unit: 'percent', direction: 'below', sessions: '3' })
        expect(f.steps).toEqual([''])
    })

    it('round-trips: saving an untouched form changes nothing that matters', () => {
        const p = bankContributionPayload(formFromBankProgram(saved))
        expect(p.data_type).toBe('frequency')
        expect(p.default_measurement_type).toBe('partial_interval')
        expect(p.targets[0]).toMatchObject({ name: 'T1', mastery_threshold: 10, mastery_direction: 'below' })
    })

    it('clears an interval setup when an edit moves the program off interval', () => {
        const f = { ...formFromBankProgram(saved), dataType: 'trial' }
        const p = bankEditPayload(f)
        expect(p.data_type).toBe('trial')
        expect(p.default_measurement_type).toBeNull()
        expect(p.default_interval_seconds).toBeNull()
        expect(p.default_interval_count).toBeNull()
    })
})

describe('moveFolder, for reordering the shelf', () => {
    const folders = [{ id: 1, position: 0 }, { id: 2, position: 1 }, { id: 3, position: 2 }]

    it('swaps a folder with its neighbour and renumbers from zero', () => {
        expect(moveFolder(folders, 2, -1).map((f) => [f.id, f.position])).toEqual([[1, 0], [3, 1], [2, 2]])
    })

    it('does nothing past either end', () => {
        expect(moveFolder(folders, 0, -1).map((f) => f.id)).toEqual([1, 2, 3])
        expect(moveFolder(folders, 2, 1).map((f) => f.id)).toEqual([1, 2, 3])
    })
})
