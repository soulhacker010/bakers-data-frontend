/**
 * Arrange the bank's shelf: rename, add and reorder the folders.
 *
 * The program bank quote told Dr Joe the folders "can be renamed, added or
 * reordered to match how your practice thinks". The endpoints existed from
 * the first build but no screen did, found when the build was checked line
 * by line against the quote (28 Nov 2026). Reordering renumbers every folder
 * from zero through moveFolder (utils/bankForm.js), tested, so the order set
 * here is the order every reader sees.
 */
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowUp, ArrowDown, Plus, Check } from 'lucide-react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../services/api'
import { getBankFolders, canWriteBank } from '../services/bank'
import { moveFolder } from '../utils/bankForm'

const FIELD = 'w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent'
const ICON_BTN = 'p-2 rounded-lg text-gray-500 hover:text-[#128098] hover:bg-[#E0F4F7] disabled:opacity-30 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]'

export default function BankFoldersPage() {
    const { user } = useAuth()
    const { toast } = useToast()
    const [folders, setFolders] = useState([])
    const [names, setNames] = useState({})        // edits in progress, by folder id
    const [adding, setAdding] = useState('')
    const [busy, setBusy] = useState(false)

    const load = async () => {
        const fs = await getBankFolders()
        setFolders(fs)
        setNames(Object.fromEntries(fs.map((f) => [f.id, f.name])))
    }

    useEffect(() => {
        load().catch((err) => toast.error(err.message || 'Could not load the folders'))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [toast])

    const rename = async (f) => {
        const name = (names[f.id] || '').trim()
        if (!name) { toast.error('A folder needs a name.'); return }
        setBusy(true)
        try {
            await api.put(`/api/bank/folders/${f.id}`, { name })
            toast.success(`Renamed to ${name}`)
            await load()
        } catch (err) {
            toast.error(err.message || 'Could not rename the folder')
        } finally {
            setBusy(false)
        }
    }

    const move = async (index, dir) => {
        const next = moveFolder(folders, index, dir)
        setFolders(next)
        setBusy(true)
        try {
            // Only the folders whose position actually changed are written.
            const changed = next.filter((f) => folders.find((o) => o.id === f.id)?.position !== f.position)
            await Promise.all(changed.map((f) => api.put(`/api/bank/folders/${f.id}`, { position: f.position })))
        } catch (err) {
            toast.error(err.message || 'Could not save the new order')
            await load()
        } finally {
            setBusy(false)
        }
    }

    const add = async (e) => {
        e.preventDefault()
        const name = adding.trim()
        if (!name) return
        setBusy(true)
        try {
            await api.post('/api/bank/folders', { name, position: folders.length })
            setAdding('')
            toast.success(`Added ${name}`)
            await load()
        } catch (err) {
            toast.error(err.message || 'Could not add the folder')
        } finally {
            setBusy(false)
        }
    }

    if (!canWriteBank(user)) {
        return (
            <DashboardLayout>
                <div className="px-6 py-16 max-w-xl mx-auto text-center text-gray-500">
                    Arranging the bank's folders is done by BCBAs and admins.
                    <div className="mt-4"><Link to="/bank" className="font-semibold text-[#128098]">Back to the Program Bank</Link></div>
                </div>
            </DashboardLayout>
        )
    }

    return (
        <DashboardLayout>
            <div className="px-6 py-6 max-w-screen-md mx-auto">
                <Link to="/bank" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">
                    <ArrowLeft size={15} /> Program Bank
                </Link>
                <h1 className="font-heading text-2xl font-bold text-gray-900 mt-3">Manage folders</h1>
                <p className="text-gray-500 mt-1">Rename, add and reorder the folders so the shelf matches how your practice works. Programs stay in their folder when it is renamed.</p>

                <div className="bg-white border border-gray-200 rounded-2xl mt-6 divide-y divide-gray-100">
                    {folders.map((f, i) => {
                        const dirty = (names[f.id] || '').trim() !== f.name
                        return (
                            <div key={f.id} className="flex items-center gap-2 px-4 py-3">
                                <span className="w-6 text-sm text-gray-400 text-right shrink-0">{i + 1}</span>
                                <input
                                    aria-label={`Folder ${i + 1} name`}
                                    className={FIELD}
                                    value={names[f.id] ?? ''}
                                    onChange={(e) => setNames({ ...names, [f.id]: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && dirty) rename(f) }}
                                />
                                {dirty && (
                                    <button onClick={() => rename(f)} disabled={busy} aria-label={`Save name for folder ${i + 1}`}
                                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#159DB3] text-white text-sm font-semibold disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] whitespace-nowrap">
                                        <Check size={15} /> Save
                                    </button>
                                )}
                                <span className="text-sm text-gray-400 whitespace-nowrap hidden sm:inline">
                                    {f.program_count} {f.program_count === 1 ? 'program' : 'programs'}
                                </span>
                                <button onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`Move ${f.name} up`} className={ICON_BTN}><ArrowUp size={16} /></button>
                                <button onClick={() => move(i, 1)} disabled={busy || i === folders.length - 1} aria-label={`Move ${f.name} down`} className={ICON_BTN}><ArrowDown size={16} /></button>
                            </div>
                        )
                    })}
                </div>

                <form onSubmit={add} className="flex items-center gap-2 mt-4">
                    <input aria-label="New folder name" className={FIELD} value={adding}
                        onChange={(e) => setAdding(e.target.value)} placeholder="New folder, e.g., Toileting" />
                    <button type="submit" disabled={busy || !adding.trim()}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-gradient-to-r from-[#159DB3] to-[#214B9D] text-white font-semibold rounded-xl disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] whitespace-nowrap">
                        <Plus size={16} /> Add Folder
                    </button>
                </form>
            </div>
        </DashboardLayout>
    )
}
