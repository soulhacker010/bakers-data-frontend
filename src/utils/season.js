/**
 * The holiday touch: on from 1 December to 6 January, off by itself after.
 *
 * Dr Joe asked for something festive on the site for the holidays, not too
 * much (Dec 2026). It is a hat on the logo, a greeting and a little snow on
 * the dashboard banner, and nothing on the screens where work is done.
 *
 * For a preview outside the season, open any page with ?holiday=on (or
 * ?holiday=off to hide it); the choice lasts for the browser tab.
 */

const KEY = 'holiday_preview'

// THE SWITCH. Set to false to take every holiday touch off the site at once
// (hat, greeting, snow, baubles), then push. Nothing else depends on it.
export const HOLIDAY_ENABLED = true

export function isHolidaySeason(now = new Date()) {
    const month = now.getMonth()
    return month === 11 || (month === 0 && now.getDate() <= 6)
}

function preview() {
    try {
        const asked = new URLSearchParams(window.location.search).get('holiday')
        if (asked === 'on' || asked === 'off') sessionStorage.setItem(KEY, asked)
        return sessionStorage.getItem(KEY)
    } catch {
        return null
    }
}

export function holidayOn(now = new Date()) {
    if (!HOLIDAY_ENABLED) return false
    const forced = preview()
    if (forced === 'on') return true
    if (forced === 'off') return false
    return isHolidaySeason(now)
}

// The snow and baubles play once per page load in each place (the login
// page, the dashboard), then fade away: moving around the app does not bring
// them back, a refresh or a new login does (Prince, Dec 2026). Module state,
// so a reload resets it.
const played = new Set()
export const FESTIVE_SHOW_MS = 12000
export function festiveAlreadyPlayed(place = 'dashboard') { return played.has(place) }
export function markFestivePlayed(place = 'dashboard') { played.add(place) }
// A new login is a new visit: it plays again.
export function resetFestive() { played.clear() }
