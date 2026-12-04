/**
 * TargetsManager - Manage targets for a program
 * Displays list of targets with add/edit/delete functionality
 */
import { useState, useEffect } from 'react'
import { getTargets, createTarget, updateTarget, deleteTarget } from '../../services/targets'
import { getTaskSteps, createTaskStep, updateTaskStep, deleteTaskStep } from '../../services/taskSteps'
import { Plus, Edit3, Trash2, Target, ListChecks, Check, X, GripVertical } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { canAmendData, canSuperviseData } from '../../utils/permissions'
import { measurementBadgeLabel } from '../../utils/measurement'
import { masteryCriteriaSentence } from '../../utils/programSetup'

// Interval-style measurement methods (need an interval length + count).
const INTERVAL_METHODS = ['partial_interval', 'whole_interval', 'momentary_time_sampling']

// Single Target Row Component
function TargetRow({ target, onEdit, onDelete }) {
    const methodLabel = measurementBadgeLabel(target)
    return (
        <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl group hover:bg-gray-100 transition-colors">
            <GripVertical size={16} className="text-gray-300 cursor-grab" />
            <Target size={18} className="text-[#159DB3] flex-shrink-0" />
            <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 truncate">{target.name}</p>
                {target.description && (
                    <p className="text-sm text-gray-500 truncate">{target.description}</p>
                )}
                {methodLabel && (
                    <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-full bg-[#E0F4F7] text-[#0E7C8F] text-xs font-medium">
                        {methodLabel}
                    </span>
                )}
            </div>
            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                    onClick={() => onEdit(target)}
                    aria-label={`Edit ${target.name}`}
                    className="p-2 text-gray-400 hover:text-[#159DB3] hover:bg-white rounded-lg transition-colors"
                >
                    <Edit3 size={16} />
                </button>
                {onDelete && <button
                    onClick={() => onDelete(target.id)}
                    aria-label={`Delete ${target.name}`}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-white rounded-lg transition-colors"
                >
                    <Trash2 size={16} />
                </button>}
            </div>
        </div>
    )
}

// Single Step Row Component
function StepRow({ step, index, onEdit, onDelete }) {
    return (
        <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl group hover:bg-gray-100 transition-colors">
            <span className="w-6 h-6 bg-[#159DB3] text-white rounded-full text-xs flex items-center justify-center font-bold flex-shrink-0">
                {index + 1}
            </span>
            <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 truncate">{step.name}</p>
                {step.description && (
                    <p className="text-sm text-gray-500 truncate">{step.description}</p>
                )}
            </div>
            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                    onClick={() => onEdit(step)}
                    className="p-2 text-gray-400 hover:text-[#159DB3] hover:bg-white rounded-lg transition-colors"
                >
                    <Edit3 size={16} />
                </button>
                {onDelete && <button
                    onClick={() => onDelete(step.id)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-white rounded-lg transition-colors"
                >
                    <Trash2 size={16} />
                </button>}
            </div>
        </div>
    )
}

// Add/Edit Modal
function ItemModal({ isOpen, onClose, onSave, item, type, canSetCriteria = true, canSetStatus = true }) {
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [status, setStatus] = useState('active')
    const [measurementType, setMeasurementType] = useState('')
    const [intervalSeconds, setIntervalSeconds] = useState(30)
    const [observationMinutes, setObservationMinutes] = useState(10)
    // Mastery lives on the target and is read there by the mastery calculation,
    // so it has to be reachable from the page where targets are revisited, not
    // only from the one where the program was first created (Dena, 22 Sept 2026).
    const [masteryThreshold, setMasteryThreshold] = useState(80)
    const [masteryUnit, setMasteryUnit] = useState('percent')
    const [masteryDirection, setMasteryDirection] = useState('')
    const [masterySessions, setMasterySessions] = useState(3)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        if (item) {
            setName(item.name || '')
            setDescription(item.description || '')
            setStatus(item.status || 'active')
            const secs = item.interval_seconds || 30
            const count = item.interval_count || 20
            setMeasurementType(item.measurement_type || '')
            setIntervalSeconds(secs)
            setObservationMinutes(Math.max(1, Math.round((count * secs) / 60)))
            setMasteryThreshold(item.mastery_threshold ?? 80)
            setMasteryUnit(item.mastery_unit || 'percent')
            setMasteryDirection(item.mastery_direction || '')
            setMasterySessions(item.mastery_consecutive_sessions ?? 3)
        } else {
            setName('')
            setDescription('')
            setStatus('active')
            setMeasurementType('')
            setIntervalSeconds(30)
            setObservationMinutes(10)
            setMasteryThreshold(80)
            setMasteryUnit('percent')
            setMasteryDirection('')
            setMasterySessions(3)
        }
    }, [item])

    if (!isOpen) return null

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!name.trim()) return

        setSaving(true)
        try {
            // Steps (task analysis) only carry name + description.
            let data
            if (type === 'Target') {
                data = {
                    name: name.trim(),
                    description: description.trim(),
                    status,
                    // empty string => clear the override (inherit program default)
                    measurement_type: measurementType || null,
                    mastery_threshold: Number(masteryThreshold),
                    mastery_unit: masteryUnit,
                    // Empty means automatic: the direction follows the program
                    // type, acquisition up, reduction down.
                    mastery_direction: masteryDirection || null,
                    mastery_consecutive_sessions: Number(masterySessions),
                    // Kept in step with the numbers above. It is prose shown on
                    // reports, and left alone it goes stale and contradicts the
                    // criteria the target is actually judged against.
                    mastery_criteria: masteryCriteriaSentence(Number(masteryThreshold), Number(masterySessions), masteryUnit, masteryDirection || null),
                }
                if (INTERVAL_METHODS.includes(measurementType)) {
                    data.interval_seconds = Number(intervalSeconds)
                    data.interval_count = Math.max(1, Math.round((Number(observationMinutes) * 60) / Number(intervalSeconds || 1)))
                }
            } else {
                data = { name: name.trim(), description: description.trim() }
            }
            await onSave(data)
            onClose()
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto">
                <form onSubmit={handleSubmit}>
                    <div className="p-6">
                        <h3 className="font-heading text-xl font-bold text-gray-900 mb-4">
                            {item ? `Edit ${type}` : `Add ${type}`}
                        </h3>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    {type} Name *
                                </label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                    placeholder={`Enter ${type.toLowerCase()} name...`}
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Description (Optional)
                                </label>
                                <textarea
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="w-full px-4 py-3 border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                    rows={2}
                                    placeholder="Add a description..."
                                />
                            </div>

                            {/* Status selector - only for Targets */}
                            {type === 'Target' && (
                                <fieldset disabled={!canSetStatus} className="disabled:opacity-60">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Initial Status
                                    </label>
                                    <select
                                        value={status}
                                        onChange={(e) => setStatus(e.target.value)}
                                        className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                    >
                                        <option value="baseline">Baseline probe - Measured before treatment begins</option>
                                        <option value="active">Active - Visible to therapists</option>
                                        <option value="on-hold">On Hold - Saved for later (hidden from therapists)</option>
                                    </select>
                                    <p className="text-xs text-gray-400 mt-1">
                                        {canSetStatus
                                            ? `"On Hold" targets won't appear during sessions until activated`
                                            : 'Status is set by a BCBA.'}
                                    </p>
                                </fieldset>
                            )}

                            {/* Mastery criteria - only for Targets */}
                            {type === 'Target' && (
                                <fieldset disabled={!canSetCriteria} className="grid grid-cols-2 gap-3 disabled:opacity-60">
                                    <div>
                                        <label htmlFor="target-mastery-threshold" className="block text-sm font-medium text-gray-700 mb-2">
                                            Mastery threshold ({masteryUnit === 'count' ? 'per session' : masteryUnit === 'seconds' ? 'seconds' : '%'})
                                        </label>
                                        <input
                                            id="target-mastery-threshold"
                                            type="number"
                                            min={0}
                                            max={masteryUnit === 'percent' ? 100 : undefined}
                                            value={masteryThreshold}
                                            onChange={(e) => setMasteryThreshold(e.target.value)}
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="target-mastery-sessions" className="block text-sm font-medium text-gray-700 mb-2">
                                            Consecutive sessions
                                        </label>
                                        <input
                                            id="target-mastery-sessions"
                                            type="number"
                                            min={1}
                                            value={masterySessions}
                                            onChange={(e) => setMasterySessions(e.target.value)}
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="target-mastery-unit" className="block text-sm font-medium text-gray-700 mb-2">
                                            Measured in
                                        </label>
                                        <select
                                            id="target-mastery-unit"
                                            value={masteryUnit}
                                            onChange={(e) => setMasteryUnit(e.target.value)}
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                        >
                                            <option value="percent">Percent correct</option>
                                            <option value="count">Count per session</option>
                                            <option value="seconds">Seconds</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="target-mastery-direction" className="block text-sm font-medium text-gray-700 mb-2">
                                            Mastered when
                                        </label>
                                        <select
                                            id="target-mastery-direction"
                                            value={masteryDirection}
                                            onChange={(e) => setMasteryDirection(e.target.value)}
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                        >
                                            <option value="">Automatic (by program type)</option>
                                            <option value="above">At or above the threshold</option>
                                            <option value="below">At or below the threshold</option>
                                        </select>
                                    </div>
                                    <p className="col-span-2 text-xs text-gray-400">
                                        {canSetCriteria
                                            ? 'The run must be consecutive. Changing either applies to the sessions already recorded.'
                                            : 'Mastery criteria are set by a BCBA or coordinator.'}
                                    </p>
                                </fieldset>
                            )}

                            {/* Measurement method - only for Targets */}
                            {type === 'Target' && (
                                <fieldset disabled={!canSetStatus} className="disabled:opacity-60">
                                    <label htmlFor="target-measurement-method" className="block text-sm font-medium text-gray-700 mb-2">
                                        Measurement method
                                    </label>
                                    <select
                                        id="target-measurement-method"
                                        value={measurementType}
                                        onChange={(e) => setMeasurementType(e.target.value)}
                                        className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                    >
                                        <option value="">Inherit program default</option>
                                        <option value="partial_interval">Partial Interval</option>
                                        <option value="whole_interval">Whole Interval</option>
                                        <option value="momentary_time_sampling">Momentary Time Sampling</option>
                                        <option value="latency">Latency</option>
                                    </select>
                                    <p className="text-xs text-gray-400 mt-1">
                                        Leave on "Inherit program default" to use the program's data type.
                                    </p>
                                </fieldset>
                            )}

                            {/* Interval settings - only when an interval method is chosen */}
                            {type === 'Target' && INTERVAL_METHODS.includes(measurementType) && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label htmlFor="target-interval-seconds" className="block text-sm font-medium text-gray-700 mb-2">
                                            Interval length (sec)
                                        </label>
                                        <input
                                            id="target-interval-seconds"
                                            type="number"
                                            min="1"
                                            value={intervalSeconds}
                                            onChange={(e) => setIntervalSeconds(e.target.value)}
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="target-observation-minutes" className="block text-sm font-medium text-gray-700 mb-2">
                                            Observation (min)
                                        </label>
                                        <input
                                            id="target-observation-minutes"
                                            type="number"
                                            min="1"
                                            value={observationMinutes}
                                            onChange={(e) => setObservationMinutes(e.target.value)}
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#159DB3] focus:border-transparent"
                                        />
                                    </div>
                                    <p className="col-span-2 text-xs text-gray-400">
                                        = {Math.max(1, Math.round((Number(observationMinutes) * 60) / Number(intervalSeconds || 1)))} intervals per session
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-3 px-6 py-4 bg-gray-50 rounded-b-2xl">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-gray-600 font-medium hover:text-gray-800 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!name.trim() || saving}
                            className="px-6 py-2 bg-[#159DB3] text-white font-semibold rounded-xl hover:bg-[#0E8499] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                        >
                            {saving ? 'Saving...' : (
                                <>
                                    <Check size={16} />
                                    {item ? 'Update' : 'Add'}
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

/**
 * Manages one list belonging to a program: its task steps, or its targets.
 *
 * `mode` chooses which. Left unset it follows the program's data type, which is
 * how every existing caller behaves. A task analysis programme has both, and
 * before 20 Aug 2026 the type alone decided, so on a task analysis the targets
 * could not be reached from anywhere in the app. Dena asked to "modify targets
 * in addition to adding steps"; the editor now renders this twice for that
 * program type.
 */
export default function TargetsManager({ programId, dataType, mode }) {
    const { toast } = useToast()
    // Mirrors the server: mastery criteria and removing targets or steps are
    // BCBA or coordinator decisions; status and method are BCBA ones
    // (app/api/targets.py, 3 Dec 2026).
    const { user } = useAuth()
    const canSetCriteria = canAmendData(user)
    const canSetStatus = canSuperviseData(user)
    const [items, setItems] = useState([])
    const [loading, setLoading] = useState(true)
    const [modalOpen, setModalOpen] = useState(false)
    const [editingItem, setEditingItem] = useState(null)

    const isTaskAnalysis = mode ? mode === 'steps' : dataType === 'task_analysis'
    const itemType = isTaskAnalysis ? 'Step' : 'Target'

    // Load items
    useEffect(() => {
        const loadItems = async () => {
            try {
                setLoading(true)
                const data = isTaskAnalysis
                    ? await getTaskSteps(programId)
                    : await getTargets(programId)
                setItems(data)
            } catch (err) {
                console.error('Failed to load items:', err)
            } finally {
                setLoading(false)
            }
        }
        loadItems()
    }, [programId, isTaskAnalysis])

    const handleAdd = () => {
        setEditingItem(null)
        setModalOpen(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setModalOpen(true)
    }

    const handleSave = async (data) => {
        try {
            if (editingItem) {
                // Update
                if (isTaskAnalysis) {
                    await updateTaskStep(editingItem.id, data)
                } else {
                    await updateTarget(editingItem.id, data)
                }
                setItems(prev => prev.map(item =>
                    item.id === editingItem.id ? { ...item, ...data } : item
                ))
                toast.success(`${itemType} updated!`)
            } else {
                // Create
                let newItem
                if (isTaskAnalysis) {
                    newItem = await createTaskStep(programId, { ...data, position: items.length + 1 })
                } else {
                    newItem = await createTarget(programId, data)
                }
                setItems(prev => [...prev, newItem])
                toast.success(`${itemType} added!`)
            }
        } catch (err) {
            toast.error(err.message || `Failed to save ${itemType.toLowerCase()}`)
            throw err
        }
    }

    const handleDelete = async (itemId) => {
        if (!window.confirm(`Delete this ${itemType.toLowerCase()}?`)) return

        try {
            if (isTaskAnalysis) {
                await deleteTaskStep(itemId)
            } else {
                await deleteTarget(itemId)
            }
            setItems(prev => prev.filter(item => item.id !== itemId))
            toast.success(`${itemType} deleted!`)
        } catch (err) {
            toast.error(err.message || `Failed to delete ${itemType.toLowerCase()}`)
        }
    }

    if (loading) {
        return (
            <div className="p-8 text-center">
                <div className="w-6 h-6 border-2 border-[#159DB3] border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
        )
    }

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
                <div className="flex items-center gap-3">
                    {isTaskAnalysis ? (
                        <ListChecks size={24} className="text-[#159DB3]" />
                    ) : (
                        <Target size={24} className="text-[#159DB3]" />
                    )}
                    <div>
                        <h3 className="font-heading text-lg font-bold text-gray-900">
                            {isTaskAnalysis ? 'Task Steps' : 'Targets'}
                        </h3>
                        <p className="text-sm text-gray-500">
                            {isTaskAnalysis
                                ? 'Define the steps for this task analysis'
                                : 'Add specific targets to track for this program'
                            }
                        </p>
                    </div>
                </div>
                <button
                    onClick={handleAdd}
                    className="flex items-center gap-2 px-4 py-2 bg-[#159DB3] text-white font-semibold rounded-xl hover:bg-[#0E8499] transition-colors"
                >
                    <Plus size={18} />
                    Add {itemType}
                </button>
            </div>

            {/* Content */}
            <div className="p-6">
                {items.length === 0 ? (
                    <div className="text-center py-8">
                        <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
                            {isTaskAnalysis ? (
                                <ListChecks size={32} className="text-gray-400" />
                            ) : (
                                <Target size={32} className="text-gray-400" />
                            )}
                        </div>
                        <p className="text-gray-500 mb-2">
                            No {isTaskAnalysis ? 'steps' : 'targets'} yet
                        </p>
                        <p className="text-sm text-gray-400">
                            {isTaskAnalysis
                                ? 'Add steps to break down this task'
                                : 'Add targets to track specific skills within this program'
                            }
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {items.map((item, index) => (
                            isTaskAnalysis ? (
                                <StepRow
                                    key={item.id}
                                    step={item}
                                    index={index}
                                    onEdit={handleEdit}
                                    onDelete={canSetCriteria ? handleDelete : null}
                                />
                            ) : (
                                <TargetRow
                                    key={item.id}
                                    target={item}
                                    onEdit={handleEdit}
                                    onDelete={canSetCriteria ? handleDelete : null}
                                />
                            )
                        ))}
                    </div>
                )}
            </div>

            {/* Modal */}
            <ItemModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                onSave={handleSave}
                item={editingItem}
                type={itemType}
                canSetCriteria={canSetCriteria}
                canSetStatus={canSetStatus}
            />
        </div>
    )
}
