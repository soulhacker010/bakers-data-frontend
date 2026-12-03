/**
 * Write a program straight onto the bank shelf, no client needed.
 *
 * The first of the two doors the program bank spec settled on; the second,
 * Save to the Bank on a client program's edit page, shipped first and this
 * one was caught missing when Prince asked who adds programs (28 Nov 2026).
 * The payload translation and validation live in utils/bankForm.js, tested.
 */
import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getBankFolders, getBankProgram, getAllBankPrograms, contributeBankProgram, updateBankProgram, canWriteBank } from '../services/bank'
import { bankContributionPayload, bankEditPayload, formFromBankProgram, validateContribution, emptyTarget } from '../utils/bankForm'
import { INTERVAL_CHOICES } from '../utils/programSetup'
import { findSameName, subfolderSuggestions } from '../utils/bankShelf'
import SameNameNotice from '../components/bank/SameNameNotice'

const DATA_TYPES = [
    { value: 'trial', label: 'Trial by trial' },
    { value: 'frequency', label: 'Frequency' },
    { value: 'duration', label: 'Duration' },
    { value: 'task_analysis', label: 'Task analysis' },
    { value: 'partial_interval', label: 'Partial interval' },
    { value: 'whole_interval', label: 'Whole interval' },
]

const FIELD = 'w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent'
const LABEL = 'block text-sm font-medium text-gray-700 mb-1.5'

export default function BankContributePage() {
    const navigate = useNavigate()
    // With an id this page edits a shelf entry; without one it contributes a
    // new entry. One form, so the two can never drift apart.
    const { id } = useParams()
    const editing = Boolean(id)
    const { toast } = useToast()
    const { user } = useAuth()

    const [folders, setFolders] = useState([])
    const [saving, setSaving] = useState(false)
    const [problem, setProblem] = useState(null)
    const [shelf, setShelf] = useState([])
    const [form, setForm] = useState({
        folderId: '', name: '', subfolder: '', description: '',
        programType: 'skill', dataType: 'trial',
        intervalSeconds: 30, observationMinutes: 10,
        targets: [emptyTarget()], steps: [''],
    })

    useEffect(() => {
        getBankFolders()
            .then((fs) => {
                setFolders(fs)
                setForm((f) => ({ ...f, folderId: f.folderId || String(fs[0]?.id ?? '') }))
            })
            .catch((err) => toast.error(err.message || 'Could not load the bank folders'))
        // The shelf as it stands, for subfolder suggestions and the same-name
        // notice. Optional: the form works the same if this fails.
        getAllBankPrograms().then((data) => setShelf(data.items)).catch(() => {})
    }, [toast])

    useEffect(() => {
        if (!editing) return
        getBankProgram(id)
            .then((p) => setForm(formFromBankProgram(p)))
            .catch((err) => toast.error(err.message || 'Could not load this bank program'))
    }, [editing, id, toast])

    const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
    const setTarget = (i, key, value) => setForm({
        ...form, targets: form.targets.map((t, j) => (j === i ? { ...t, [key]: value } : t)),
    })
    const setStep = (i, value) => setForm({ ...form, steps: form.steps.map((s, j) => (j === i ? value : s)) })

    const submit = async (e) => {
        e.preventDefault()
        const issue = validateContribution(form)
        setProblem(issue)
        if (issue) return
        setSaving(true)
        try {
            if (editing) {
                await updateBankProgram(id, bankEditPayload(form))
                toast.success('Changes saved. Copies already on clients are untouched.')
                navigate(`/bank/programs/${id}`)
            } else {
                const created = await contributeBankProgram(bankContributionPayload(form))
                toast.success('Added to the bank under your name')
                navigate(`/bank/programs/${created.id}`)
            }
        } catch (err) {
            setProblem(err.message || 'The program could not be saved to the bank.')
        } finally {
            setSaving(false)
        }
    }

    if (!canWriteBank(user)) {
        return (
            <DashboardLayout>
                <div className="px-6 py-16 max-w-xl mx-auto text-center text-gray-500">
                    Adding programs to the bank is done by BCBAs and admins.
                    <div className="mt-4"><Link to="/bank" className="font-semibold text-[#128098]">Back to the Program Bank</Link></div>
                </div>
            </DashboardLayout>
        )
    }

    const interval = INTERVAL_CHOICES.includes(form.dataType)
    const unitLabel = (u) => (u === 'count' ? 'per session' : u === 'seconds' ? 'seconds' : '%')

    return (
        <DashboardLayout>
            <form onSubmit={submit} className="px-6 py-6 max-w-screen-md mx-auto">
                <Link to={editing ? `/bank/programs/${id}` : '/bank'} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">
                    <ArrowLeft size={15} /> {editing ? 'Back to the program' : 'Program Bank'}
                </Link>
                <h1 className="font-heading text-2xl font-bold text-gray-900 mt-3">{editing ? 'Edit bank program' : 'Contribute a program'}</h1>
                <p className="text-gray-500 mt-1">
                    {editing
                        ? 'Changes apply to the bank entry only. Copies already placed on clients keep their own version.'
                        : 'Written once, credited to you, and available to every BCBA in the practice.'}
                </p>

                {/* The program */}
                <div className="bg-white border border-gray-200 rounded-2xl p-6 mt-6 space-y-4">
                    <div>
                        <label htmlFor="bc-name" className={LABEL}>Program name</label>
                        <input id="bc-name" className={FIELD} value={form.name} onChange={set('name')} placeholder="e.g., Labeling Common Objects" />
                        <SameNameNotice match={findSameName(shelf, form.name, editing ? Number(id) : null)} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="bc-folder" className={LABEL}>Folder</label>
                            <select id="bc-folder" className={FIELD} value={form.folderId} onChange={set('folderId')}>
                                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="bc-sub" className={LABEL}>Subfolder label (optional)</label>
                            <input id="bc-sub" list="bc-sub-options" autoComplete="off" className={FIELD} value={form.subfolder} onChange={set('subfolder')} placeholder="e.g., Labeling" />
                            {/* Reuse a label already in this folder rather than start a near twin of it */}
                            <datalist id="bc-sub-options">
                                {subfolderSuggestions(shelf, form.folderId).map((s) => <option key={s} value={s} />)}
                            </datalist>
                        </div>
                    </div>
                    <div>
                        <label htmlFor="bc-desc" className={LABEL}>Description</label>
                        <textarea id="bc-desc" rows={3} className={FIELD} value={form.description} onChange={set('description')} placeholder="What the learner does, and how it is taught." />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="bc-ptype" className={LABEL}>Program type</label>
                            <select id="bc-ptype" className={FIELD} value={form.programType} onChange={set('programType')}>
                                <option value="skill">Skill acquisition</option>
                                <option value="behavior">Behavior reduction</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="bc-dtype" className={LABEL}>Measured as</label>
                            <select id="bc-dtype" className={FIELD} value={form.dataType} onChange={set('dataType')}>
                                {DATA_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                            </select>
                        </div>
                    </div>
                    {interval && (
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="bc-isec" className={LABEL}>Interval length (sec)</label>
                                <input id="bc-isec" type="number" min="1" className={FIELD} value={form.intervalSeconds} onChange={set('intervalSeconds')} />
                            </div>
                            <div>
                                <label htmlFor="bc-imin" className={LABEL}>Observation (min)</label>
                                <input id="bc-imin" type="number" min="1" className={FIELD} value={form.observationMinutes} onChange={set('observationMinutes')} />
                            </div>
                        </div>
                    )}
                </div>

                {/* Targets */}
                <div className="bg-white border border-gray-200 rounded-2xl p-6 mt-4">
                    <h2 className="font-heading font-semibold text-gray-900">Targets</h2>
                    <div className="space-y-4 mt-3">
                        {form.targets.map((t, i) => (
                            <div key={i} className="border border-gray-100 rounded-xl p-4">
                                <div className="flex items-center gap-3">
                                    <span className="w-7 h-7 rounded-lg bg-[#E0F4F7] text-[#128098] text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                                    <input aria-label={`Target ${i + 1} name`} className={FIELD} value={t.name} onChange={(e) => setTarget(i, 'name', e.target.value)} placeholder="e.g., Labels 5 objects" />
                                    {form.targets.length > 1 && (
                                        <button type="button" onClick={() => setForm({ ...form, targets: form.targets.filter((_, j) => j !== i) })}
                                            aria-label={`Remove target ${i + 1}`}
                                            className="p-2 text-gray-400 hover:text-red-500 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]">
                                            <Trash2 size={16} />
                                        </button>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                                    <div>
                                        <label htmlFor={`bc-t${i}-th`} className="block text-xs text-gray-500 mb-1">Threshold ({unitLabel(t.unit)})</label>
                                        <input id={`bc-t${i}-th`} type="number" min="0" className={FIELD} value={t.threshold} onChange={(e) => setTarget(i, 'threshold', e.target.value)} />
                                    </div>
                                    <div>
                                        <label htmlFor={`bc-t${i}-u`} className="block text-xs text-gray-500 mb-1">Measured in</label>
                                        <select id={`bc-t${i}-u`} className={FIELD} value={t.unit} onChange={(e) => setTarget(i, 'unit', e.target.value)}>
                                            <option value="percent">Percent</option>
                                            <option value="count">Count</option>
                                            <option value="seconds">Seconds</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor={`bc-t${i}-d`} className="block text-xs text-gray-500 mb-1">Mastered when</label>
                                        <select id={`bc-t${i}-d`} className={FIELD} value={t.direction} onChange={(e) => setTarget(i, 'direction', e.target.value)}>
                                            <option value="">Automatic</option>
                                            <option value="above">At or above</option>
                                            <option value="below">At or below</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor={`bc-t${i}-s`} className="block text-xs text-gray-500 mb-1">Sessions in a row</label>
                                        <input id={`bc-t${i}-s`} type="number" min="1" className={FIELD} value={t.sessions} onChange={(e) => setTarget(i, 'sessions', e.target.value)} />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                    <button type="button" onClick={() => setForm({ ...form, targets: [...form.targets, emptyTarget()] })}
                        className="inline-flex items-center gap-1.5 mt-3 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">
                        <Plus size={15} /> Add a target
                    </button>
                </div>

                {/* Steps, task analysis only */}
                {form.dataType === 'task_analysis' && (
                    <div className="bg-white border border-gray-200 rounded-2xl p-6 mt-4">
                        <h2 className="font-heading font-semibold text-gray-900">Task steps</h2>
                        <div className="space-y-2 mt-3">
                            {form.steps.map((s, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    <span className="text-sm text-gray-400 w-6 text-right">{i + 1}.</span>
                                    <input aria-label={`Step ${i + 1}`} className={FIELD} value={s} onChange={(e) => setStep(i, e.target.value)} placeholder="e.g., Turns on water" />
                                </div>
                            ))}
                        </div>
                        <button type="button" onClick={() => setForm({ ...form, steps: [...form.steps, ''] })}
                            className="inline-flex items-center gap-1.5 mt-3 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">
                            <Plus size={15} /> Add a step
                        </button>
                    </div>
                )}

                {problem && (
                    <p role="alert" className="mt-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{problem}</p>
                )}

                <div className="flex flex-wrap items-center gap-3 mt-5">
                    <button type="submit" disabled={saving}
                        className="px-6 py-3 bg-gradient-to-r from-[#159DB3] to-[#214B9D] text-white font-semibold rounded-xl hover:shadow-lg transition-shadow disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]">
                        {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add to the Bank'}
                    </button>
                    <Link to={editing ? `/bank/programs/${id}` : '/bank'} className="px-4 py-3 text-gray-600 font-medium hover:text-gray-800 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]">Cancel</Link>
                </div>
            </form>
        </DashboardLayout>
    )
}
