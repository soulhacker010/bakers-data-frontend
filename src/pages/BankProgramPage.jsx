/**
 * One program on the shelf, read in full before it is taken.
 *
 * Everything the copy will carry is on this page: measurement, criteria,
 * every target, every step. The two actions are the bank's whole point:
 * place a complete, independent copy on a client, or duplicate the entry
 * into a credited variant. Both are BCBA/admin acts and hidden otherwise.
 */
import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Users, Copy, Archive, CheckCircle2, Target as TargetIcon, ListChecks, Lock, Pencil, RotateCcw } from 'lucide-react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
    getBankProgram, duplicateBankProgram, addBankProgramToClient,
    updateBankProgram, canWriteBank, mayChangeBankEntry,
} from '../services/bank'
import { getClients } from '../services/clients'
import { criteriaLabel } from '../utils/programSetup'
import { bankMeasurementLabel } from './BankPage'
import { descriptionParagraphs } from '../utils/bankShelf'

export default function BankProgramPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const { toast } = useToast()
    const { user } = useAuth()

    const [program, setProgram] = useState(null)
    const [loading, setLoading] = useState(true)
    const [picking, setPicking] = useState(false)
    const [clients, setClients] = useState([])
    const [adding, setAdding] = useState(false)
    const [added, setAdded] = useState(null)     // { clientName, programId }
    const [confirmRetire, setConfirmRetire] = useState(false)
    const [showAll, setShowAll] = useState(false)

    useEffect(() => {
        const load = async () => {
            try {
                setProgram(await getBankProgram(id))
            } catch (err) {
                toast.error(err.message || 'Could not load this bank program')
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [id, toast])

    const openPicker = async () => {
        setPicking(true)
        try {
            setClients(await getClients())
        } catch (err) {
            toast.error(err.message || 'Could not load clients')
            setPicking(false)
        }
    }

    const addTo = async (client) => {
        setAdding(true)
        try {
            const copy = await addBankProgramToClient(program.id, client.id)
            setAdded({ clientName: `${client.first_name} ${client.last_name}`, programId: copy.id })
            setPicking(false)
            setProgram({ ...program, copies_count: (program.copies_count || 0) + 1 })
        } catch (err) {
            toast.error(err.message || 'The copy could not be completed, so nothing was created')
        } finally {
            setAdding(false)
        }
    }

    const duplicate = async () => {
        try {
            const variant = await duplicateBankProgram(program.id)
            toast.success('Variant saved to the bank under your name')
            navigate(`/bank/programs/${variant.id}`)
            setProgram(variant)
        } catch (err) {
            toast.error(err.message || 'Could not duplicate')
        }
    }

    // A retire made by mistake is one press to undo.
    const restore = async () => {
        try {
            setProgram(await updateBankProgram(program.id, { is_active: true }))
            toast.success('Back on the shelf')
        } catch (err) {
            toast.error(err.message || 'Could not restore this entry')
        }
    }

    const retire = async () => {
        try {
            const updated = await updateBankProgram(program.id, { is_active: false })
            setProgram(updated)
            setConfirmRetire(false)
            toast.success('Retired from the shelf. Copies on clients are untouched.')
        } catch (err) {
            toast.error(err.message || 'Could not retire this entry')
        }
    }

    if (loading) {
        return (
            <DashboardLayout>
                <div className="py-16 flex justify-center">
                    <div className="w-8 h-8 border-4 border-[#159DB3] border-t-transparent rounded-full animate-spin"></div>
                </div>
            </DashboardLayout>
        )
    }
    if (!program) {
        return (
            <DashboardLayout>
                <div className="px-6 py-16 text-center text-gray-500">This bank program could not be loaded.</div>
            </DashboardLayout>
        )
    }

    const mayWrite = canWriteBank(user)
    const mayRetire = mayChangeBankEntry(user, program)
    const paragraphs = descriptionParagraphs(program.description)
    // Past roughly eight lines it starts to push the targets off the screen.
    const long = (program.description || '').length > 600 || paragraphs.length > 5

    return (
        <DashboardLayout>
            <div className="px-6 py-6 max-w-screen-lg mx-auto">
                <Link to={program.is_active ? '/bank' : '/bank/retired'} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">
                    <ArrowLeft size={15} /> {program.is_active ? 'Program Bank' : 'Retired programs'}
                </Link>

                <div className="mt-3">
                    <h1 className="font-heading text-2xl font-bold text-gray-900 break-words">{program.name}</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        {[program.subfolder, `contributed by ${program.author_name}`].filter(Boolean).join(' · ')}
                    </p>
                </div>

                {/* The three facts a reader weighs before taking it. One row at
                    every width: stacked on a phone they made a tower of boxes. */}
                <div className="grid grid-cols-3 bg-white border border-gray-200 rounded-2xl mt-5 divide-x divide-gray-100">
                    <div className="px-4 sm:px-5 py-4 min-w-0">
                        <p className="text-sm text-gray-500">Measured as</p>
                        <p className="font-heading text-base sm:text-lg font-bold text-[#128098] mt-0.5 break-words">{bankMeasurementLabel(program)}</p>
                    </div>
                    <div className="px-4 sm:px-5 py-4 min-w-0">
                        <p className="text-sm text-gray-500">Contents</p>
                        <p className="font-heading text-base sm:text-lg font-bold text-gray-900 mt-0.5">
                            {program.targets.length} {program.targets.length === 1 ? 'target' : 'targets'}
                            {program.task_steps.length > 0 && <span className="block sm:inline">{` ${program.task_steps.length} steps`}</span>}
                        </p>
                    </div>
                    <div className="px-4 sm:px-5 py-4 min-w-0">
                        <p className="text-sm text-gray-500">In use</p>
                        <p className="font-heading text-base sm:text-lg font-bold text-gray-900 mt-0.5">
                            {program.copies_count} {program.copies_count === 1 ? 'copy' : 'copies'}
                        </p>
                    </div>
                </div>

                {!program.is_active && (
                    <div className="mt-4 px-4 py-3 rounded-xl bg-gray-100 border border-gray-200 flex flex-wrap items-center gap-3">
                        <p className="text-sm text-gray-600 flex-1 min-w-0">
                            <strong>Retired.</strong> No longer offered on the shelf; copies already on clients are unaffected.
                        </p>
                        {mayRetire && (
                            <button
                                onClick={restore}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#159DB3] text-[#128098] text-sm font-semibold rounded-lg hover:bg-[#E0F4F7] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                            >
                                <RotateCcw size={15} /> Restore to the Shelf
                            </button>
                        )}
                    </div>
                )}

                {/* The teaching procedure, in a card like everything else on the
                    page and split at its phases: shown as typed it was one gray
                    wall floating on the background (Prince, 3 Dec 2026). */}
                {paragraphs.length > 0 && (
                    <div className="bg-white border border-gray-200 rounded-2xl mt-4 overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-100">
                            <h2 className="font-heading font-semibold text-gray-900">How it's taught</h2>
                        </div>
                        <div className="relative">
                            <div className={`px-6 py-4 space-y-3 text-gray-700 leading-relaxed break-words ${long && !showAll ? 'max-h-60 overflow-hidden' : ''}`}>
                                {paragraphs.map((para, i) => (
                                    <p key={i}>
                                        {para.label && <strong className="font-semibold text-gray-900">{para.label}: </strong>}
                                        {para.body}
                                    </p>
                                ))}
                            </div>
                            {long && !showAll && (
                                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent pointer-events-none" />
                            )}
                        </div>
                        {long && (
                            <div className="px-6 pb-4">
                                <button
                                    onClick={() => setShowAll(!showAll)}
                                    aria-expanded={showAll}
                                    className="text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded"
                                >
                                    {showAll ? 'Show less' : 'Show all'}
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* Exactly what the copy carries, readable top to bottom */}
                <div className="bg-white border border-gray-200 rounded-2xl mt-4 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-100">
                        <h2 className="font-heading font-semibold text-gray-900">What arrives on a client</h2>
                        {program.mastery_criteria && (
                            <p className="text-sm text-gray-500 mt-0.5">Mastered at {program.mastery_criteria}</p>
                        )}
                    </div>

                    {program.targets.length > 0 && (
                        <div className="px-6 py-4">
                            <p className="flex items-center gap-2 text-sm font-medium text-gray-500">
                                <TargetIcon size={14} /> Targets
                            </p>
                            <div className="mt-1 divide-y divide-gray-100">
                                {program.targets.map((t, i) => (
                                    <div key={t.id} className="py-3 flex items-start sm:items-center gap-4">
                                        <span className="w-7 h-7 rounded-lg bg-[#E0F4F7] text-[#128098] text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                                        {/* Criteria sit under the name on a phone and beside it on
                                            wider screens, so the name never wraps to make room. */}
                                        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-4">
                                            <p className="font-medium text-gray-900 break-words">{t.name}</p>
                                            <p className="text-xs font-medium text-gray-500 sm:whitespace-nowrap">{criteriaLabel(t)}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {program.task_steps.length > 0 && (
                        <div className="px-6 py-4 border-t border-gray-100">
                            <p className="flex items-center gap-2 text-sm font-medium text-gray-500">
                                <ListChecks size={14} /> Task steps
                            </p>
                            <ol className="mt-2 space-y-1.5 text-sm text-gray-700">
                                {program.task_steps.map((step, i) => (
                                    <li key={step.id} className="flex gap-3">
                                        <span className="text-gray-400 font-medium w-5 text-right shrink-0">{i + 1}.</span>
                                        <span className="break-words">{step.name}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    )}
                </div>

                <p className="flex items-center gap-2 text-xs text-gray-500 mt-4">
                    <Lock size={13} className="shrink-0" />
                    Copies are independent of this original: editing one never changes the other.
                </p>

                {mayWrite && program.is_active && (
                    <div className="flex flex-wrap gap-3 mt-5">
                        <button
                            onClick={openPicker}
                            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#159DB3] to-[#214B9D] text-white font-semibold rounded-xl hover:shadow-lg transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                        >
                            <Users size={16} /> Add to a Client
                        </button>
                        <button
                            onClick={duplicate}
                            className="inline-flex items-center gap-2 px-6 py-3 border-2 border-[#159DB3] text-[#128098] font-semibold rounded-xl hover:bg-[#E0F4F7] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                        >
                            <Copy size={16} /> Duplicate into the Bank
                        </button>
                        {mayRetire && (
                            <button
                                onClick={() => navigate(`/bank/programs/${program.id}/edit`)}
                                className="inline-flex items-center gap-2 px-4 py-3 text-[#128098] font-semibold rounded-xl hover:bg-[#E0F4F7] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                            >
                                <Pencil size={16} /> Edit
                            </button>
                        )}
                        {mayRetire && (confirmRetire ? (
                            <span className="inline-flex items-center gap-2 text-sm">
                                <span className="text-gray-600">Retire this from the shelf?</span>
                                <button onClick={retire} className="font-semibold text-red-600 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 rounded">Retire</button>
                                <button onClick={() => setConfirmRetire(false)} className="font-semibold text-gray-500 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">Keep</button>
                            </span>
                        ) : (
                            <button
                                onClick={() => setConfirmRetire(true)}
                                className="inline-flex items-center gap-2 px-4 py-3 text-gray-500 font-medium rounded-xl hover:text-gray-700 hover:bg-gray-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                            >
                                <Archive size={16} /> Retire
                            </button>
                        ))}
                    </div>
                )}

                {/* It landed: say where, and what that means */}
                {added && (
                    <div className="mt-5 px-5 py-4 rounded-2xl bg-green-50 border border-green-200 flex flex-wrap items-center gap-3">
                        <CheckCircle2 size={20} className="text-green-600 shrink-0" />
                        <p className="text-sm text-green-800 flex-1 min-w-0">
                            <strong>Added to {added.clientName}.</strong> Their copy is independent:
                            customize it for them without touching this original.
                        </p>
                        <Link
                            to={`/programs/${added.programId}/progress`}
                            className="text-sm font-semibold text-green-700 hover:text-green-800 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 rounded"
                        >
                            Open their copy
                        </Link>
                    </div>
                )}
            </div>

            {/* Client picker */}
            {picking && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl max-h-[80vh] overflow-y-auto">
                        <h3 className="font-heading text-lg font-bold text-gray-900">Add to which client?</h3>
                        <p className="text-sm text-gray-500 mt-1 mb-4">
                            The full program arrives on their profile: {program.targets.length}{' '}
                            {program.targets.length === 1 ? 'target' : 'targets'}
                            {program.task_steps.length > 0 ? `, ${program.task_steps.length} steps` : ''}, measurement and criteria included.
                        </p>
                        <div className="space-y-2">
                            {clients.map((c) => (
                                <button
                                    key={c.id}
                                    disabled={adding}
                                    onClick={() => addTo(c)}
                                    className="w-full text-left px-4 py-3 rounded-xl border border-gray-200 hover:border-[#159DB3] transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                                >
                                    <span className="font-medium text-gray-900">{c.first_name} {c.last_name}</span>
                                </button>
                            ))}
                            {clients.length === 0 && (
                                <p className="text-sm text-gray-500 py-4 text-center">No clients available.</p>
                            )}
                        </div>
                        <div className="flex justify-end mt-4">
                            <button
                                onClick={() => setPicking(false)}
                                className="px-4 py-2 text-gray-600 font-medium hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}
