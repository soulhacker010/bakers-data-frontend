/**
 * Programs retired from the shelf.
 *
 * Retiring hides an entry, it never deletes one, but until 3 Dec 2026 a
 * retired entry had no way back from the screen. This list is that way back:
 * each one can be read, and its author or an admin can restore it.
 */
import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Archive, RotateCcw } from 'lucide-react'
import DashboardLayout from '../components/layout/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getAllBankPrograms, updateBankProgram, mayChangeBankEntry } from '../services/bank'
import { sortPrograms, mergeSubfolders, subfolderKey } from '../utils/bankShelf'
import { bankMeasurementLabel } from './BankPage'

export default function BankRetiredPage() {
    const navigate = useNavigate()
    const { toast } = useToast()
    const { user } = useAuth()

    const [programs, setPrograms] = useState([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const load = async () => {
            try {
                const data = await getAllBankPrograms({ retired: true })
                setPrograms(sortPrograms(data.items, 'az'))
            } catch (err) {
                toast.error(err.message || 'Could not load retired programs')
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [toast])

    const restore = async (p) => {
        try {
            await updateBankProgram(p.id, { is_active: true })
            setPrograms((list) => list.filter((x) => x.id !== p.id))
            toast.success(`${p.name} is back on the shelf`)
        } catch (err) {
            toast.error(err.message || 'Could not restore this entry')
        }
    }

    const labelOf = Object.fromEntries(mergeSubfolders(programs).map((s) => [s.key, s.label]))

    return (
        <DashboardLayout>
            <div className="px-6 py-6 max-w-screen-lg mx-auto">
                <Link to="/bank" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#128098] hover:text-[#0E8499] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded">
                    <ArrowLeft size={15} /> Program Bank
                </Link>
                <h1 className="font-heading text-2xl font-bold text-gray-900 mt-3">Retired programs</h1>
                <p className="text-sm text-gray-500 mt-1 max-w-xl">
                    No longer offered on the shelf. Copies already on clients are unaffected.
                    The author or an admin can restore one.
                </p>

                {loading ? (
                    <div className="py-16 flex justify-center">
                        <div className="w-8 h-8 border-4 border-[#159DB3] border-t-transparent rounded-full animate-spin"></div>
                    </div>
                ) : programs.length === 0 ? (
                    <div className="py-16 text-center">
                        <Archive size={32} className="mx-auto text-gray-300 mb-2" />
                        <p className="text-gray-500">Nothing has been retired.</p>
                    </div>
                ) : (
                    <div className="space-y-3 mt-5">
                        {programs.map((p) => (
                            <div key={p.id} className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-wrap items-center gap-3">
                                <button
                                    onClick={() => navigate(`/bank/programs/${p.id}`)}
                                    className="flex-1 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3] rounded"
                                >
                                    <p className="font-heading font-semibold text-gray-900 break-words hover:text-[#128098]">{p.name}</p>
                                    <p className="text-sm text-gray-500 mt-0.5">
                                        {[labelOf[subfolderKey(p.subfolder)] || p.subfolder, `by ${p.author_name}`, bankMeasurementLabel(p)].filter(Boolean).join(' · ')}
                                    </p>
                                </button>
                                {mayChangeBankEntry(user, p) && (
                                    <button
                                        onClick={() => restore(p)}
                                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#159DB3] text-[#128098] text-sm font-semibold rounded-lg hover:bg-[#E0F4F7] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                                    >
                                        <RotateCcw size={15} /> Restore
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </DashboardLayout>
    )
}
