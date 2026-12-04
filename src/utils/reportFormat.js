/**
 * How the Client Report writes a program's latest figure (4 Dec 2026).
 */

// A program's latest figure, in the unit it is recorded in.
export function latestFigure(latest) {
    if (!latest) return ''
    const v = latest.value
    if (latest.kind === 'percent') return `${v}%`
    if (latest.kind === 'count') return `${v} ${v === 1 ? 'time' : 'times'}`
    if (latest.kind === 'seconds') return v >= 60 ? `${Math.floor(v / 60)}m ${v % 60}s` : `${v} sec`
    if (latest.kind === 'latency') return `${v} sec to respond`
    return String(v)
}
