import { describe, it, expect } from 'vitest'
import { isHolidaySeason } from './season'

describe('isHolidaySeason', () => {
    it('is on from 1 December to 6 January', () => {
        expect(isHolidaySeason(new Date(2026, 11, 1))).toBe(true)
        expect(isHolidaySeason(new Date(2026, 11, 25))).toBe(true)
        expect(isHolidaySeason(new Date(2027, 0, 6))).toBe(true)
    })

    it('is off the rest of the year', () => {
        expect(isHolidaySeason(new Date(2026, 10, 30))).toBe(false)
        expect(isHolidaySeason(new Date(2027, 0, 7))).toBe(false)
        expect(isHolidaySeason(new Date(2027, 6, 4))).toBe(false)
    })
})

import { festiveAlreadyPlayed, markFestivePlayed, resetFestive } from './season'

describe('the festive layer plays once per visit', () => {
    it('tracks each place on its own', () => {
        resetFestive()
        markFestivePlayed('login')
        expect(festiveAlreadyPlayed('login')).toBe(true)
        expect(festiveAlreadyPlayed('dashboard')).toBe(false)
    })

    it('is marked played, and a new login resets it', () => {
        resetFestive()
        expect(festiveAlreadyPlayed()).toBe(false)
        markFestivePlayed()
        expect(festiveAlreadyPlayed()).toBe(true)
        resetFestive()
        expect(festiveAlreadyPlayed()).toBe(false)
    })
})
