/** The Client Report shows each program's latest figure in its own unit (4 Dec 2026). */
import { describe, it, expect } from 'vitest'
import { latestFigure } from './reportFormat'

describe('latestFigure', () => {
    it('writes each kind in its unit', () => {
        expect(latestFigure({ kind: 'percent', value: 75 })).toBe('75%')
        expect(latestFigure({ kind: 'count', value: 4 })).toBe('4 times')
        expect(latestFigure({ kind: 'count', value: 1 })).toBe('1 time')
        expect(latestFigure({ kind: 'seconds', value: 50 })).toBe('50 sec')
        expect(latestFigure({ kind: 'seconds', value: 135 })).toBe('2m 15s')
        expect(latestFigure({ kind: 'latency', value: 2.5 })).toBe('2.5 sec to respond')
        expect(latestFigure(null)).toBe('')
    })
})
