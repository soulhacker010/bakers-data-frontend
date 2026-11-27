/**
 * The bank's contribute form: what a BCBA types becomes what the bank API
 * accepts.
 *
 * The program bank spec settled two doors into the shelf before any code was
 * written: a form for writing a program from scratch, and saving a program
 * already built on a client. The first build shipped only the second door's
 * screen, which Prince caught by asking who adds programs (28 Nov 2026). This
 * is the first door, with its translation kept here and tested rather than
 * buried in a submit handler.
 *
 * Interval choices follow the same rule as program setup (programSetup.js):
 * the program is stored as frequency wearing an interval default. Each target
 * also carries the interval setup itself, so the copy that lands on a client
 * is complete on its own.
 */
import { INTERVAL_CHOICES, masteryCriteriaSentence, programPayload } from './programSetup'

export function emptyTarget() {
    return { name: '', threshold: '80', unit: 'percent', direction: '', sessions: '3' }
}

/** A sentence naming the first problem, or null when the form is complete. */
export function validateContribution(form) {
    if (!String(form?.name || '').trim()) return 'Give the program a name.'
    if (!form?.folderId) return 'Choose a folder.'
    const targets = (form.targets || []).filter((t) => String(t.name || '').trim())
    if (!targets.length) return 'Add at least one target.'
    for (const t of targets) {
        const n = Number(t.threshold)
        if (!Number.isFinite(n) || n < 0) return `Enter a threshold for "${t.name.trim()}".`
        if ((t.unit || 'percent') === 'percent' && n > 100) {
            return `A percentage threshold cannot be above 100 (target "${t.name.trim()}").`
        }
        if (!(Number(t.sessions) >= 1)) return `Enter how many sessions for "${t.name.trim()}".`
    }
    return null
}

export function bankContributionPayload(form) {
    const shaped = programPayload(
        { data_type: form.dataType },
        { intervalSeconds: form.intervalSeconds, observationMinutes: form.observationMinutes },
    )
    const interval = INTERVAL_CHOICES.includes(form.dataType)

    const targets = (form.targets || [])
        .filter((t) => String(t.name || '').trim())
        .map((t, i) => ({
            name: t.name.trim(),
            mastery_threshold: Number(t.threshold),
            mastery_unit: t.unit || 'percent',
            mastery_direction: t.direction || null,
            mastery_consecutive_sessions: Number(t.sessions),
            mastery_criteria: masteryCriteriaSentence(
                Number(t.threshold), Number(t.sessions), t.unit || 'percent', t.direction || null),
            position: i,
            ...(interval ? {
                measurement_type: shaped.default_measurement_type,
                interval_seconds: shaped.default_interval_seconds,
                interval_count: shaped.default_interval_count,
            } : {}),
        }))

    const first = targets[0]
    return {
        folder_id: Number(form.folderId),
        name: form.name.trim(),
        subfolder: String(form.subfolder || '').trim() || null,
        description: String(form.description || '').trim() || null,
        program_type: form.programType,
        data_type: shaped.data_type,
        ...(interval ? {
            default_measurement_type: shaped.default_measurement_type,
            default_interval_seconds: shaped.default_interval_seconds,
            default_interval_count: shaped.default_interval_count,
        } : {}),
        // The program's own sentence follows its first target, which is how
        // the existing add-program page writes it.
        mastery_criteria: first ? first.mastery_criteria : null,
        targets,
        task_steps: form.dataType === 'task_analysis'
            ? (form.steps || []).map((s) => String(s || '').trim()).filter(Boolean)
                .map((name, i) => ({ name, position: i }))
            : [],
    }
}

/**
 * A saved shelf entry turned back into the form it was contributed with, so
 * the quote's promise of a variant that can be "adjusted" has a screen.
 * An interval entry is stored as frequency wearing an interval default; the
 * form shows it as the interval choice the BCBA actually made.
 */
export function formFromBankProgram(p) {
    const intervalChoice = INTERVAL_CHOICES.includes(p?.default_measurement_type)
        ? p.default_measurement_type : null
    const secs = p?.default_interval_seconds || 30
    const count = p?.default_interval_count || 20
    const steps = (p?.task_steps || []).map((s) => s.name)
    return {
        folderId: String(p?.folder_id ?? ''),
        name: p?.name || '',
        subfolder: p?.subfolder || '',
        description: p?.description || '',
        programType: p?.program_type || 'skill',
        dataType: intervalChoice || p?.data_type || 'trial',
        intervalSeconds: secs,
        observationMinutes: Math.max(1, Math.round((count * secs) / 60)),
        targets: (p?.targets?.length ? p.targets : [null]).map((t) => (t ? {
            name: t.name || '',
            threshold: String(t.mastery_threshold ?? 80),
            unit: t.mastery_unit || 'percent',
            direction: t.mastery_direction || '',
            sessions: String(t.mastery_consecutive_sessions ?? 3),
        } : emptyTarget())),
        steps: steps.length ? steps : [''],
    }
}

/**
 * The payload for an edit. Same as a contribution, except an entry moved off
 * interval has its interval setup explicitly cleared: left out, the old
 * default would survive on the server and every future copy would inherit a
 * measurement the BCBA just removed.
 */
export function bankEditPayload(form) {
    const p = bankContributionPayload(form)
    if (!INTERVAL_CHOICES.includes(form.dataType)) {
        p.default_measurement_type = null
        p.default_interval_seconds = null
        p.default_interval_count = null
    }
    return p
}

/**
 * Move one folder up (-1) or down (+1) and renumber positions from zero, so
 * the order the practice sets is the order every reader sees.
 */
export function moveFolder(folders, index, dir) {
    const list = [...(folders || [])]
    const to = index + dir
    if (to < 0 || to >= list.length) return list.map((f, i) => ({ ...f, position: i }))
    ;[list[index], list[to]] = [list[to], list[index]]
    return list.map((f, i) => ({ ...f, position: i }))
}
