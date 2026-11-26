/**
 * How a program's setup choice becomes an API payload, and how mastery
 * criteria read on screen.
 *
 * Coordinator via Dena (29 Nov 2026):
 *   "When setting up data type in programs there is no option for partial or
 *    whole interval recording"
 *   "Program mastery criteria is not edible to fit the measurement that we
 *    are collecting in. Everything currently says percentage or seconds"
 *
 * Interval recording stays a TARGET fact in the data model; the program only
 * carries a default that new targets inherit. So the setup page may offer
 * "Partial Interval" as a choice, but what it stores is a frequency program
 * wearing an interval default. This file is where that translation lives, in
 * one place, tested, instead of inside a submit handler.
 */

export const INTERVAL_CHOICES = ['partial_interval', 'whole_interval']

/**
 * The payload the create-program API receives for a given setup choice.
 *
 * A plain choice passes through untouched. An interval choice becomes a
 * frequency program carrying the interval default that every new target will
 * inherit, with the interval count derived from the observation length the
 * same way the target form has always derived it.
 */
export function programPayload(form, { intervalSeconds = 30, observationMinutes = 10 } = {}) {
    const choice = form?.data_type
    if (!INTERVAL_CHOICES.includes(choice)) return { ...form }

    const secs = Math.max(1, Number(intervalSeconds) || 30)
    const mins = Math.max(1, Number(observationMinutes) || 10)
    return {
        ...form,
        data_type: 'frequency',
        default_measurement_type: choice,
        default_interval_seconds: secs,
        default_interval_count: Math.max(1, Math.round((mins * 60) / secs)),
    }
}

/**
 * The criteria sentence stored on the target, kept in step with the numbers
 * so reports never contradict what the target is judged against.
 */
export function masteryCriteriaSentence(threshold, sessions, unit = 'percent', direction = null) {
    const over = `over ${sessions} consecutive sessions`
    if (unit === 'count') {
        if (direction === 'below') return `${threshold} or fewer a session ${over}`
        if (direction === 'above') return `at least ${threshold} a session ${over}`
        return `${threshold} a session ${over}`
    }
    if (unit === 'seconds') {
        if (direction === 'below') return `${threshold} seconds or less ${over}`
        if (direction === 'above') return `at least ${threshold} seconds ${over}`
        return `${threshold} seconds ${over}`
    }
    if (direction === 'below') return `${threshold}% or less ${over}`
    return `${threshold}% accuracy ${over}`
}

/**
 * The short criteria line on target cards: "80% x 3 sessions",
 * "<=5 a session x 3 sessions". The direction symbol appears only when the
 * target states a direction; a silent target reads as it always has.
 */
export function criteriaLabel(target) {
    const t = target?.mastery_threshold
    const n = target?.mastery_consecutive_sessions
    const unit = target?.mastery_unit || 'percent'
    const sym = target?.mastery_direction === 'below' ? '≤'
        : target?.mastery_direction === 'above' ? '≥' : ''
    const figure = unit === 'count' ? `${sym}${t} a session`
        : unit === 'seconds' ? `${sym}${t}s`
            : `${sym}${t}%`
    return `${figure} × ${n} sessions`
}

/**
 * A recorded value in the target's own unit, shortest honest form.
 */
export function valueShort(target, value) {
    const v = Number(value) || 0
    const unit = target?.mastery_unit || 'percent'
    if (unit === 'count') return `${Math.round(v)}`
    if (unit === 'seconds') return `${Math.round(v)}s`
    return `${v.toFixed(0)}%`
}

/**
 * A recorded value with its unit spoken, for lines with room to say it.
 */
export function valueLine(target, value) {
    const v = Number(value) || 0
    const unit = target?.mastery_unit || 'percent'
    if (unit === 'count') return `${Math.round(v)} a session`
    if (unit === 'seconds') return `${Math.round(v)} seconds`
    return `${v.toFixed(0)}% accuracy`
}
