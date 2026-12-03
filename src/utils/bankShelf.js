/**
 * Keeping a busy shelf readable: subfolders merged across capitals, the sort
 * orders, the same-name check and the subfolder suggestions. Pure, so every
 * bank screen agrees on what counts as "the same".
 */

export const subfolderKey = (s) => (s || '').trim().toLowerCase()
const nameKey = subfolderKey

/**
 * One chip per subfolder however it was capitalised, labelled with the
 * spelling most programs used (a tie goes to the capitalised one).
 */
export function mergeSubfolders(programs) {
    const groups = new Map()
    for (const prog of programs) {
        const key = subfolderKey(prog.subfolder)
        if (!key) continue
        const spelling = prog.subfolder.trim()
        const g = groups.get(key) || { key, count: 0, spellings: new Map() }
        g.count += 1
        g.spellings.set(spelling, (g.spellings.get(spelling) || 0) + 1)
        groups.set(key, g)
    }
    const isCapital = (s) => s[0] !== s[0].toLowerCase()
    return [...groups.values()]
        .map(({ key, count, spellings }) => {
            const [label] = [...spellings.entries()].sort((a, b) =>
                b[1] - a[1] || isCapital(b[0]) - isCapital(a[0]))[0]
            return { key, label, count }
        })
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
}

/** 'az' or 'newest'. Returns a new list. */
export function sortPrograms(programs, mode) {
    const list = [...programs]
    if (mode === 'newest') {
        return list.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

/** The shelf entry already using this name, if any, other than excludeId. */
export function findSameName(programs, name, excludeId = null) {
    const key = nameKey(name)
    if (!key) return null
    return programs.find((prog) => prog.id !== excludeId && nameKey(prog.name) === key) || null
}

/** Subfolder names already in use in a folder, for a datalist. */
export function subfolderSuggestions(programs, folderId) {
    if (folderId == null || folderId === '') return []
    return mergeSubfolders(programs.filter((prog) => String(prog.folder_id) === String(folderId)))
        .map((chip) => chip.label)
}

// "PHASE A:", "Phase 2 :", "PHASE A (Short Walk):" and the like. One letter
// or a number, an optional name in brackets, then a colon, so "the next
// phase when mastered" is never taken for a heading.
const PHASE = /\b(phase\s+(?:[a-z]|\d+)(?:\s*\([^()\n]{1,80}\))?)\s*:\s*/gi

/**
 * A teaching procedure as paragraphs: the line breaks that were typed, and a
 * new paragraph at each phase, with the phase label kept apart for bolding.
 */
export function descriptionParagraphs(text) {
    if (!text || !text.trim()) return []
    const out = []
    for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue
        let last = 0
        let label = null
        for (const m of line.matchAll(PHASE)) {
            const before = line.slice(last, m.index).trim()
            if (before || label) out.push({ label, body: before })
            label = m[1]
            last = m.index + m[0].length
        }
        const rest = line.slice(last).trim()
        if (rest || label) out.push({ label, body: rest })
    }
    return out
}
