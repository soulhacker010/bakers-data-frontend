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
