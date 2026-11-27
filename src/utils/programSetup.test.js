/**
 * The translation between what a BCBA chooses at setup and what the API
 * stores, plus how criteria read on screen. See programSetup.js for why the
 * interval choices map onto a frequency program wearing a default.
 */
import { describe, it, expect } from 'vitest'
import {
    programPayload,
    masteryCriteriaSentence,
    criteriaLabel,
    valueShort,
    valueLine,
} from './programSetup'

describe('programPayload', () => {
    it('turns an interval choice into a frequency program wearing the default', () => {
        const out = programPayload(
            { name: 'Out of seat', program_type: 'behavior', data_type: 'partial_interval' },
            { intervalSeconds: 30, observationMinutes: 10 },
        )
        expect(out.data_type).toBe('frequency')
        expect(out.default_measurement_type).toBe('partial_interval')
        expect(out.default_interval_seconds).toBe(30)
        expect(out.default_interval_count).toBe(20)
        expect(out.name).toBe('Out of seat')
    })

    it('passes a plain choice through untouched', () => {
        const out = programPayload({ name: 'Labeling', data_type: 'trial' })
        expect(out.data_type).toBe('trial')
        expect(out.default_measurement_type).toBeUndefined()
    })

    it('never produces a broken interval setup from empty inputs', () => {
        const out = programPayload(
            { data_type: 'whole_interval' },
            { intervalSeconds: '', observationMinutes: '' },
        )
        expect(out.default_interval_seconds).toBeGreaterThan(0)
        expect(out.default_interval_count).toBeGreaterThan(0)
    })
})

describe('masteryCriteriaSentence', () => {
    it('keeps the historical percent sentence word for word', () => {
        expect(masteryCriteriaSentence(80, 3)).toBe(
            '80% accuracy over 3 consecutive sessions'
        )
    })

    it('writes a count ceiling the way a BCBA would say it', () => {
        expect(masteryCriteriaSentence(5, 3, 'count', 'below')).toBe(
            '5 or fewer a session over 3 consecutive sessions'
        )
    })

    it('writes a count floor for acquisition', () => {
        expect(masteryCriteriaSentence(10, 3, 'count', 'above')).toBe(
            'at least 10 a session over 3 consecutive sessions'
        )
    })

    it('writes seconds as seconds', () => {
        expect(masteryCriteriaSentence(120, 3, 'seconds', 'below')).toBe(
            '120 seconds or less over 3 consecutive sessions'
        )
    })
})

describe('criteriaLabel', () => {
    it('reads as it always has for a plain percent target', () => {
        expect(criteriaLabel({
            mastery_threshold: 80, mastery_consecutive_sessions: 3,
        })).toBe('80% × 3 sessions')
    })

    it('says the direction in words, only when the target states one', () => {
        // Words, not the ≤ and ≥ symbols: the app's Nexa face has no glyph for
        // them and the browser's fallback drew a tiny mark that read as "s10%".
        expect(criteriaLabel({
            mastery_threshold: 5, mastery_consecutive_sessions: 3,
            mastery_unit: 'count', mastery_direction: 'below',
        })).toBe('at most 5 a session × 3 sessions')
    })

    it('writes seconds compactly', () => {
        expect(criteriaLabel({
            mastery_threshold: 120, mastery_consecutive_sessions: 3,
            mastery_unit: 'seconds', mastery_direction: 'above',
        })).toBe('at least 120s × 3 sessions')
    })
})

describe('values in the target\'s own unit', () => {
    it('short form per unit', () => {
        expect(valueShort({ mastery_unit: 'count' }, 4.2)).toBe('4')
        expect(valueShort({ mastery_unit: 'seconds' }, 95)).toBe('95s')
        expect(valueShort({}, 40.4)).toBe('40%')
    })

    it('spoken form per unit', () => {
        expect(valueLine({ mastery_unit: 'count' }, 4)).toBe('4 a session')
        expect(valueLine({ mastery_unit: 'seconds' }, 95)).toBe('95 seconds')
        expect(valueLine({}, 40)).toBe('40% accuracy')
    })
})
