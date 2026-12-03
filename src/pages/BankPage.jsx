/**
 * The program bank: the practice's shared shelf.
 *
 * Dr Joe's spec (24 Nov 2026): folders by clinical domain, any BCBA
 * contributes, a program is read in full and placed onto a client in one
 * step. This page is the shelf itself: the folders, the browse, the search.
 * Reading is open to everyone in the practice; the contribute door only
 * shows for the roles the server would let through.
 */
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Library, Search, ChevronRight, ArrowLeft, Plus } from 'lucide-react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getBankFolders, getAllBankPrograms, canWriteBank } from '../services/bank'
import { measurementBadgeLabel } from '../utils/measurement'

/** What a card says a program is measured as, shelf edition. */
export function bankMeasurementLabel(program) {
    if (program?.default_measurement_type) {
        return measurementBadgeLabel({ measurement_type: program.default_measurement_type })
            || program.default_measurement_type.replace(/_/g, ' ')
    }
    const names = {
        trial: 'Trial by trial', frequency: 'Frequency',
        duration: 'Duration', task_analysis: 'Task analysis',
    }
    return names[program?.data_type] || program?.data_type
}

export default function BankPage() {
    const navigate = useNavigate()
    const { toast } = useToast()
    const { user } = useAuth()

    const [folders, setFolders] = useState([])
    const [folder, setFolder] = useState(null)      // open folder, null = shelf front
    const [programs, setPrograms] = useState([])
    const [total, setTotal] = useState(0)
    const [subfolder, setSubfolder] = useState('All')
    const [query, setQuery] = useState('')
    const [loading, setLoading] = useState(true)
    // The first few names in each folder, so the shelf front shows what it
    // holds instead of a bar that measured nothing anyone asked about.
    const [previews, setPreviews] = useState({})

    useEffect(() => {
        const load = async () => {
            try {
                const [fs, all] = await Promise.all([getBankFolders(), getAllBankPrograms()])
                setFolders(fs)
                const byFolder = {}
                for (const p of all.items) (byFolder[p.folder_id] ||= []).push(p.name)
                setPreviews(byFolder)
            } catch (err) {
                toast.error(err.message || 'Could not load the program bank')
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [toast])

    const loadPrograms = useCallback(async ({ folderId, q } = {}) => {
        try {
            // Every match, not the first page: a folder past 50 used to
            // drop the rest without a word (3 Dec 2026).
            const data = await getAllBankPrograms({ folderId, q })
            setPrograms(data.items)
            setTotal(data.total)
        } catch (err) {
            toast.error(err.message || 'Could not load programs')
        }
    }, [toast])

    // Search spans the whole shelf; an open folder narrows to itself.
    useEffect(() => {
        const q = query.trim()
        if (!q && !folder) { setPrograms([]); return }
        const t = setTimeout(() => loadPrograms({ folderId: folder?.id, q: q || undefined }), 250)
        return () => clearTimeout(t)
    }, [query, folder, loadPrograms])

    const openFolder = (f) => { setFolder(f); setSubfolder('All'); setQuery('') }
    const backToShelf = () => { setFolder(null); setSubfolder('All'); setQuery(''); setPrograms([]) }

    const subfolders = ['All', ...new Set(programs.map((p) => p.subfolder).filter(Boolean))]
    const visible = programs.filter((p) => subfolder === 'All' || p.subfolder === subfolder)
    const searching = query.trim().length > 0

    return (
        <DashboardLayout>
            {/* Page header, same band every page wears */}
            <div className="bg-gradient-to-r from-[#159DB3] to-[#214B9D] text-white">
                <div className="px-6 py-8 max-w-screen-xl mx-auto">
                    <h1 className="font-heading text-3xl font-bold">Program Bank</h1>
                    <p className="text-white/85 mt-1 max-w-xl">
                        The practice's shelf of programs. Read one in full, then place it on a
                        client as their own editable copy.
                    </p>
                    {canWriteBank(user) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4">
                            <button
                                onClick={() => navigate('/bank/new')}
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-[#128098] font-semibold rounded-xl hover:shadow-lg transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                                <Plus size={16} /> Contribute a Program
                            </button>
                            <button
                                onClick={() => navigate('/bank/folders')}
                                className="inline-flex items-center gap-2 px-5 py-2.5 border border-white/60 text-white font-semibold rounded-xl hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                                Manage Folders
                            </button>
                            <p className="text-sm text-white/75">
                                You can also open a program you have built and choose Save to the Bank.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            <div className="px-6 py-6 max-w-screen-xl mx-auto">
                {/* Search, whole shelf at once */}
                <div className="relative max-w-md">
                    <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        id="bank-search"
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={folder ? `Search in ${folder.name}...` : 'Search the whole bank...'}
                        className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-full text-sm focus:outline-none focus:border-[#159DB3] focus:ring-2 focus:ring-[#159DB3]/20"
                    />
                </div>

                {loading ? (
                    <div className="py-16 flex justify-center">
                        <div className="w-8 h-8 border-4 border-[#159DB3] border-t-transparent rounded-full animate-spin"></div>
                    </div>
                ) : !folder && !searching ? (
                    /* ---------- The shelf front: folders ---------- */
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
                            {folders.filter((f) => f.program_count > 0).map((f) => (
                                <button
                                    key={f.id}
                                    onClick={() => openFolder(f)}
                                    className="text-left bg-white border border-gray-200 rounded-2xl p-5 hover:border-[#159DB3] hover:shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] flex flex-col"
                                >
                                    <div className="flex items-baseline justify-between gap-3">
                                        <p className="font-heading font-semibold text-gray-900 break-words">{f.name}</p>
                                        <span className="text-sm font-semibold text-[#128098] whitespace-nowrap">{f.program_count}</span>
                                    </div>
                                    <ul className="mt-3 space-y-1.5 text-sm text-gray-600">
                                        {(previews[f.id] || []).slice(0, 3).map((name) => (
                                            <li key={name} className="truncate">{name}</li>
                                        ))}
                                    </ul>
                                    {f.program_count > 3 && (
                                        <p className="text-sm text-gray-400 mt-1.5">and {f.program_count - 3} more</p>
                                    )}
                                </button>
                            ))}
                        </div>

                        {folders.some((f) => f.program_count === 0) && (
                            <div className="mt-8">
                                <p className="text-sm font-medium text-gray-500">Waiting for their first program</p>
                                <div className="flex flex-wrap gap-2 mt-2">
                                    {folders.filter((f) => f.program_count === 0).map((f) => (
                                        <button
                                            key={f.id}
                                            onClick={() => openFolder(f)}
                                            className="px-4 py-2 rounded-full border border-dashed border-gray-300 text-sm text-gray-500 hover:border-[#159DB3] hover:text-[#128098] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                                        >
                                            {f.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {folders.length === 0 && (
                            <div className="py-16 text-center">
                                <Library size={32} className="mx-auto text-gray-300 mb-2" />
                                <p className="text-gray-500">The bank has no folders yet.</p>
                            </div>
                        )}
                    </>
                ) : (
                    /* ---------- Inside a folder, or search results ---------- */
                    <div className="mt-6">
                        <button
                            onClick={backToShelf}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded"
                        >
                            <ArrowLeft size={15} /> All folders
                        </button>
                        <h2 className="font-heading text-xl font-bold text-gray-900 mt-3">
                            {searching && !folder ? `Search results (${total})` : folder?.name}
                        </h2>

                        {!searching && subfolders.length > 2 && (
                            <div className="flex flex-wrap gap-2 mt-3">
                                {subfolders.map((s) => (
                                    <button
                                        key={s}
                                        onClick={() => setSubfolder(s)}
                                        aria-pressed={subfolder === s}
                                        className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] ${subfolder === s
                                            ? 'bg-[#E0F4F7] text-[#128098] border border-[#159DB3]'
                                            : 'bg-gray-100 text-gray-500 border border-transparent hover:text-gray-700'
                                            }`}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="space-y-3 mt-4">
                            {visible.map((p) => (
                                <button
                                    key={p.id}
                                    onClick={() => navigate(`/bank/programs/${p.id}`)}
                                    className="w-full text-left bg-white border border-gray-200 rounded-2xl p-5 hover:border-[#159DB3] hover:shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] flex flex-wrap items-center gap-3"
                                >
                                    <div className="flex-1 min-w-0">
                                        <p className="font-heading font-semibold text-gray-900 break-words">{p.name}</p>
                                        <p className="text-sm text-gray-500 mt-0.5">
                                            {[p.subfolder, `by ${p.author_name}`,
                                            `${p.target_count} ${p.target_count === 1 ? 'target' : 'targets'}`]
                                                .filter(Boolean).join(' · ')}
                                        </p>
                                    </div>
                                    <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-[#E0F4F7] text-[#128098] whitespace-nowrap">
                                        {bankMeasurementLabel(p)}
                                    </span>
                                    <ChevronRight size={16} className="text-gray-300" />
                                </button>
                            ))}
                            {visible.length === 0 && (
                                <div className="py-14 text-center">
                                    <Library size={32} className="mx-auto text-gray-300 mb-2" />
                                    <p className="text-gray-500">
                                        {searching
                                            ? 'Nothing on the shelf matches that yet.'
                                            : 'This folder is waiting for its first program.'}
                                    </p>
                                    {canWriteBank(user) && (
                                        <p className="text-sm text-gray-400 mt-1">
                                            Open any program you have built and choose Save to the Bank.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </DashboardLayout>
    )
}
