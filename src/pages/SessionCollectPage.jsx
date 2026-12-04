import { useState, useEffect, useCallback, useRef } from 'react'
import { valueShort } from '../utils/programSetup'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getClient } from '../services/clients'
import { getProgram, getPrograms } from '../services/programs'
import { getTargets } from '../services/targets'
import { unavailableTargetsNotice, collectableTargets  } from '../utils/targetAvailability'
import { pauseSession, resumeSession } from '../services/sessions'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { useNotifications, NOTIFICATION_TYPES } from '../context/NotificationContext'
import { getUserSettings } from '../services/settings'
import { Check, X, StopCircle, Plus, Minus, Play, Square, RotateCcw, ChevronLeft, ChevronRight, Target, FileText, ListChecks, Pause, CircleSlash, Timer, Smile, CheckCircle } from 'lucide-react'
import { TaskAnalysisCollector, IntervalCollector, LatencyCollector } from '../components/data'
import {
    saveActiveSession,
    clearActiveSession,
    acquireSessionLock
} from '../utils/sessionStorage'
import {
    recordWithRetry,
    processRetryQueue,
    getRetryQueueCount,
    clearRetryQueue,
    queuedDataPoints
} from '../utils/sessionRetry'
import { loadNotesDraft, saveNotesDraft, clearNotesDraft, startingNotes, notesStatusLabel } from '../utils/sessionNotes'
import {
    createTimer,
    elapsedSeconds,
    start as startTimerState,
    stop as stopTimerState,
    reset as resetTimerState,
    adjust as adjustTimerState,
    hydrate as hydrateTimerState
} from '../utils/durationTimer'
import { saveTimers, loadTimers, clearTimers } from '../utils/durationTimerStore'
import { sessionElapsedSeconds, formatClock } from '../utils/sessionClock'
import {
    restoredEntries,
    restoredNotes,
    zeroRecordedProgramIds,
    findResumableSession
} from '../utils/sessionResume'
import { observableTogether } from '../utils/intervalRun'

// The session clock is derived from the server's session record (see
// utils/sessionClock.js) rather than counted here, so it survives leaving the
// page — switching programs, refreshing, or handing the tablet over for a
// wellness check-in no longer restarts it at zero.

// Points recorded on this device that have not reached the server yet. The
// server's copy of the session cannot include them, so after a refresh they
// are put back from the retry queue and the tallies stay true.
function waitingEntries(sessionId) {
    return queuedDataPoints(sessionId).map(item => ({
        id: item.localId || item.key,
        ...item.dataPoint,
        timestamp: new Date(item.timestamp).toISOString(),
    }))
}

// Trial Data Collection Component
function TrialDataCollector({ onRecord, stats, showPromptLevels = true, disabled = false }) {
    const [selectedPrompt, setSelectedPrompt] = useState(null)

    const promptLevels = [
        { key: 'independent', label: 'Ind', full: 'Independent' },
        { key: 'verbal', label: 'Ver', full: 'Verbal' },
        { key: 'gestural', label: 'Ges', full: 'Gestural' },
        { key: 'physical', label: 'Phy', full: 'Physical' },
    ]

    const handleRecord = (result) => {
        if (disabled) return
        onRecord({ result, prompt_level: selectedPrompt })
        setSelectedPrompt(null)
    }

    const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0

    return (
        <div className="bg-white rounded-3xl shadow-lg border border-gray-100 p-8">
            <p className="label-uppercase text-center mb-2">D A T A &nbsp; C O L L E C T I O N</p>
            <h2 className="font-heading text-2xl font-bold text-gray-900 text-center mb-8">
                Trial-Based Recording
            </h2>

            {/* Correct/Incorrect Buttons */}
            <div className="grid grid-cols-2 gap-4 mb-8">
                <button
                    onClick={() => handleRecord('correct')}
                    disabled={disabled}
                    className={`bg-green-500 hover:bg-green-600 active:scale-95 text-white py-12 sm:py-16 px-2 sm:px-6 rounded-2xl text-xl sm:text-2xl font-heading font-bold min-w-0 transition-all duration-150 flex flex-col items-center justify-center gap-3 shadow-lg hover:shadow-xl ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <Check size={48} strokeWidth={3} />
                    CORRECT
                </button>
                <button
                    onClick={() => handleRecord('incorrect')}
                    disabled={disabled}
                    className={`bg-red-500 hover:bg-red-600 active:scale-95 text-white py-12 sm:py-16 px-2 sm:px-6 rounded-2xl text-xl sm:text-2xl font-heading font-bold min-w-0 transition-all duration-150 flex flex-col items-center justify-center gap-3 shadow-lg hover:shadow-xl ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <X size={48} strokeWidth={3} />
                    INCORRECT
                </button>
            </div>

            {/* Prompt Level - Only show if setting enabled */}
            {showPromptLevels && (
                <div className="mb-8">
                    <p className="label-uppercase text-center mb-4">PROMPT LEVEL (OPTIONAL)</p>
                    <div className="grid grid-cols-4 gap-3">
                        {promptLevels.map((prompt) => (
                            <button
                                key={prompt.key}
                                onClick={() => setSelectedPrompt(selectedPrompt === prompt.key ? null : prompt.key)}
                                className={`py-4 px-3 rounded-xl text-sm font-semibold transition-all duration-150 border-2 ${selectedPrompt === prompt.key
                                    ? 'bg-[#E0F4F7] border-[#159DB3] text-[#159DB3]'
                                    : 'bg-gray-50 border-transparent text-gray-500 hover:border-gray-300'
                                    }`}
                            >
                                {prompt.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Session Stats */}
            <div className="bg-gray-50 rounded-2xl p-6">
                <p className="label-uppercase mb-4">SESSION STATS</p>
                <div className="grid grid-cols-3 gap-6 mb-6">
                    <div className="text-center">
                        <p className="font-heading text-4xl font-bold text-green-600">{stats.correct}</p>
                        <p className="text-xs text-gray-500 mt-1 uppercase tracking-wide">Correct</p>
                    </div>
                    <div className="text-center">
                        <p className="font-heading text-4xl font-bold text-red-500">{stats.incorrect}</p>
                        <p className="text-xs text-gray-500 mt-1 uppercase tracking-wide">Incorrect</p>
                    </div>
                    <div className="text-center">
                        <p className="font-heading text-4xl font-bold text-gray-900">{stats.total}</p>
                        <p className="text-xs text-gray-500 mt-1 uppercase tracking-wide">Total</p>
                    </div>
                </div>
                <div className="pt-4 border-t border-gray-200 text-center">
                    <p className="text-sm text-gray-500 mb-1">Accuracy</p>
                    <p className="font-heading text-3xl font-bold text-[#159DB3]">{accuracy}%</p>
                </div>
            </div>
        </div>
    )
}

// Frequency Data Collection Component
function FrequencyDataCollector({ onRecord, onSubtract, onRecordZero, count, disabled = false, zeroRecorded = false }) {
    return (
        <div className="bg-white rounded-3xl shadow-lg border border-gray-100 p-8">
            <p className="label-uppercase text-center mb-2">D A T A &nbsp; C O L L E C T I O N</p>
            <h2 className="font-heading text-2xl font-bold text-gray-900 text-center mb-8">
                Frequency Counting
            </h2>

            {/* Count Display */}
            <div className="text-center mb-8 py-8">
                <p className="font-heading text-8xl font-bold text-[#159DB3]">{count}</p>
                <p className="text-gray-500 mt-2 uppercase tracking-wider text-sm">Occurrences</p>
            </div>

            {/* Record Zero Button */}
            {count === 0 && (
                <div className="mb-4">
                    <button
                        onClick={() => !disabled && onRecordZero && onRecordZero()}
                        disabled={disabled || zeroRecorded}
                        className={`w-full py-4 rounded-2xl text-lg font-heading font-bold transition-all duration-150 flex items-center justify-center gap-3 border-2 ${zeroRecorded
                                ? 'bg-green-50 border-green-300 text-green-700 cursor-default'
                                : disabled
                                    ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                                    : 'bg-amber-50 border-amber-400 text-amber-700 hover:bg-amber-100 hover:border-amber-500 active:scale-95 shadow-md hover:shadow-lg'
                            }`}
                    >
                        {zeroRecorded
                            ? <><Check size={22} /> Zero Recorded for Today</>
                            : <><CircleSlash size={22} /> Record Zero — No Behaviors Occurred</>
                        }
                    </button>
                    {!zeroRecorded && (
                        <p className="text-xs text-gray-400 text-center mt-2">
                            Use this to confirm the behavior was tracked but did not occur
                        </p>
                    )}
                </div>
            )}

            {/* Add and Subtract Buttons */}
            <div className="flex gap-4">
                {/* Subtract Button */}
                <button
                    onClick={() => !disabled && count > 0 && onSubtract && onSubtract()}
                    disabled={disabled || count === 0}
                    className={`flex-1 bg-red-500 hover:bg-red-600 active:scale-95 text-white py-6 rounded-2xl text-xl font-heading font-bold transition-all duration-150 flex items-center justify-center gap-2 shadow-lg hover:shadow-xl ${(disabled || count === 0) ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <Minus size={28} />
                    Remove
                </button>

                {/* Add Button */}
                <button
                    onClick={() => !disabled && onRecord({ count: 1 })}
                    disabled={disabled}
                    className={`flex-1 bg-[#159DB3] hover:bg-[#0E8499] active:scale-95 text-white py-6 rounded-2xl text-xl font-heading font-bold transition-all duration-150 flex items-center justify-center gap-2 shadow-lg hover:shadow-xl ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <Plus size={28} />
                    Add
                </button>
            </div>
        </div>
    )
}

// Duration Data Collection Component
// Now receives timer state from parent so it persists across tab switches
export function DurationDataCollector({ onRecord, onStart, onStop, onReset, onAdjust, onRecordZero, durationSeconds, isTracking, disabled = false, zeroRecorded = false }) {
    const formatDuration = (secs) => {
        const mins = Math.floor(secs / 60)
        const remainingSecs = secs % 60
        return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`
    }

    const handleStop = () => {
        onStop()
        onRecord({ duration_seconds: durationSeconds })
    }

    return (
        <div className="bg-white rounded-3xl shadow-lg border border-gray-100 p-8">
            <p className="label-uppercase text-center mb-2">D A T A &nbsp; C O L L E C T I O N</p>
            <h2 className="font-heading text-2xl font-bold text-gray-900 text-center mb-8">
                Duration Tracking
            </h2>

            {/* Timer Display */}
            <div className="text-center mb-8 py-8">
                <p className={`font-heading text-8xl font-bold font-mono tracking-tight ${isTracking ? 'text-red-500 animate-pulse' : 'text-[#159DB3]'}`}>
                    {formatDuration(durationSeconds)}
                </p>
                {isTracking && (
                    <p className="text-red-400 text-sm mt-3 font-medium uppercase tracking-wider animate-pulse">● Recording...</p>
                )}
            </div>

            {/* Manual +/- Adjustment — correct the count without stopping the timer */}
            <div className="mb-6">
                <p className="text-center text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Adjust</p>
                <div className="grid grid-cols-4 gap-2">
                    {[-5, -1, 1, 5].map((delta) => (
                        <button
                            key={delta}
                            onClick={() => onAdjust(delta)}
                            disabled={disabled}
                            className={`flex items-center justify-center gap-1 py-3 rounded-xl font-heading font-bold text-base border-2 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${delta < 0
                                ? 'border-gray-200 text-gray-600 hover:bg-gray-100'
                                : 'border-[#159DB3]/30 text-[#159DB3] hover:bg-[#159DB3]/10'}`}
                        >
                            {delta < 0 ? <Minus size={16} /> : <Plus size={16} />}
                            {Math.abs(delta)}s
                        </button>
                    ))}
                </div>
            </div>

            {/* A behaviour that was watched for and did not happen is real data.
                Without this the only route was Start then immediately Stop,
                which records a second of something that never occurred
                (Dena, 22 Sept 2026). Offered only with the clock at zero and
                stopped: once there is time on it, the behaviour did occur. */}
            {!isTracking && durationSeconds === 0 && (
                <div className="mb-4">
                    <button
                        onClick={() => !disabled && onRecordZero && onRecordZero()}
                        disabled={disabled || zeroRecorded}
                        className={`w-full py-4 rounded-2xl text-lg font-heading font-bold transition-all duration-150 flex items-center justify-center gap-3 border-2 ${zeroRecorded
                                ? 'bg-green-50 border-green-300 text-green-700 cursor-default'
                                : disabled
                                    ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                                    : 'bg-amber-50 border-amber-400 text-amber-700 hover:bg-amber-100 hover:border-amber-500 active:scale-95 shadow-md hover:shadow-lg'
                            }`}
                    >
                        {zeroRecorded
                            ? <><Check size={22} /> Zero Recorded for Today</>
                            : <><CircleSlash size={22} /> Record Zero — Behavior Did Not Occur</>
                        }
                    </button>
                    {!zeroRecorded && (
                        <p className="text-xs text-gray-400 text-center mt-2">
                            Use this to confirm the behavior was tracked but did not occur
                        </p>
                    )}
                </div>
            )}

            {/* Start/Stop Buttons */}
            <div className="grid grid-cols-2 gap-4 mb-4">
                <button
                    onClick={onStart}
                    disabled={isTracking || disabled}
                    className={`bg-green-500 hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed text-white py-10 rounded-2xl text-xl font-heading font-bold transition-all flex items-center justify-center gap-3 shadow-lg`}
                >
                    <Play size={28} />
                    Start
                </button>
                <button
                    onClick={handleStop}
                    disabled={!isTracking || disabled}
                    className={`bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white py-10 rounded-2xl text-xl font-heading font-bold transition-all flex items-center justify-center gap-3 shadow-lg`}
                >
                    <Square size={28} />
                    Stop
                </button>
            </div>

            {/* Reset Button */}
            <button
                onClick={onReset}
                disabled={isTracking}
                className="w-full bg-gray-100 text-gray-600 py-4 rounded-xl font-semibold hover:bg-gray-200 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                <RotateCcw size={18} />
                Reset Timer
            </button>
        </div>
    )
}

// Floating Duration Timer Pills — shows active timers from any tab
function FloatingDurationPills({ durationTimers, programs, currentProgramId, onJumpToProgram, onStopTimer, now }) {
    const activeTimers = Array.from(durationTimers.entries()).filter(([, t]) => t.isRunning)
    if (activeTimers.length === 0) return null

    const formatDuration = (secs) => {
        const mins = Math.floor(secs / 60)
        const remainingSecs = secs % 60
        return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`
    }

    // Don't show pill for the program currently being viewed
    const otherTimers = activeTimers.filter(([pid]) => pid !== currentProgramId)
    if (otherTimers.length === 0) return null

    return (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2">
            {otherTimers.map(([programId, timer]) => {
                const prog = programs.find(p => p.id === programId)
                return (
                    <div
                        key={programId}
                        className="flex items-center gap-3 bg-red-500 text-white px-4 py-3 rounded-2xl shadow-2xl cursor-pointer hover:bg-red-600 transition-all animate-pulse-subtle group"
                        onClick={() => onJumpToProgram(prog)}
                    >
                        <Timer size={18} className="shrink-0" />
                        <div className="min-w-0">
                            <p className="text-xs font-medium opacity-80 truncate max-w-[140px]">{prog?.name || 'Duration'}</p>
                            <p className="font-heading font-bold text-lg font-mono">{formatDuration(elapsedSeconds(timer, now))}</p>
                        </div>
                        <button
                            onClick={(e) => { e.stopPropagation(); onStopTimer(programId) }}
                            className="ml-2 bg-white/20 hover:bg-white/30 rounded-lg p-1.5 transition-colors"
                            title="Stop timer"
                        >
                            <Square size={14} />
                        </button>
                    </div>
                )
            })}
        </div>
    )
}

export default function SessionCollectPage() {
    const { id } = useParams()
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const { toast } = useToast()
    const { user } = useAuth()
    const { addNotification } = useNotifications()
    const [notes, setNotes] = useState('')
    const [sessionData, setSessionData] = useState([])
    const [client, setClient] = useState(null)
    const [program, setProgram] = useState(null)
    const [programs, setPrograms] = useState([])
    const [targets, setTargets] = useState([])
    // Why there is nothing to collect against, when that is the case. An empty
    // sidebar reads as a broken program, which cost Dena a working day
    // (3 Sept 2026); the screen has to say what happened.
    const [targetsNotice, setTargetsNotice] = useState(null)
    const [selectedTarget, setSelectedTarget] = useState(null)
    const [loading, setLoading] = useState(true)
    const [sessionId, setSessionId] = useState(null)
    const [saving, setSaving] = useState(false)
    // On a phone the program list is a drawer over the screen, closed until
    // asked for. Open beside the content it left the data buttons a strip 54
    // pixels wide on a 390-pixel phone (3 Dec 2026). Tablets and desktops
    // keep it open alongside, as before.
    const phoneQuery = '(max-width: 767px)'
    const [isPhone, setIsPhone] = useState(() => {
        try { return window.matchMedia(phoneQuery).matches } catch { return false }
    })
    const [sidebarOpen, setSidebarOpen] = useState(() => !isPhone)
    useEffect(() => {
        let mq
        try { mq = window.matchMedia(phoneQuery) } catch { return }
        const onChange = (e) => {
            setIsPhone(e.matches)
            setSidebarOpen(!e.matches)
        }
        mq.addEventListener?.('change', onChange)
        return () => mq.removeEventListener?.('change', onChange)
    }, [])
    const closeDrawerOnPhone = () => { if (isPhone) setSidebarOpen(false) }
    const [isPaused, setIsPaused] = useState(false)
    // The server's session record — start time plus pause bookkeeping. This is
    // the single source of truth for the session clock.
    const [session, setSession] = useState(null)

    // Duration timer state — wall-clock based so a running timer survives a
    // page close / refresh / crash and stays accurate across tab throttling.
    // Map<programId, timerState> (shape defined in utils/durationTimer.js)
    const [durationTimers, setDurationTimers] = useState(new Map())
    // Current clock, refreshed each tick so running timers re-render.
    const [now, setNow] = useState(() => Date.now())
    // Latest sessionId reachable inside callbacks without stale closures.
    const sessionIdRef = useRef(null)
    useEffect(() => { sessionIdRef.current = sessionId }, [sessionId])

    // Apply a change to the timer map and persist it in the same step.
    const updateTimers = useCallback((mutator) => {
        setDurationTimers(prev => {
            const next = mutator(new Map(prev))
            saveTimers(sessionIdRef.current, next)
            return next
        })
    }, [])

    // Restore saved timers once the session id is known.
    useEffect(() => {
        if (!sessionId) return
        const loaded = loadTimers(sessionId)
        if (loaded.size === 0) return
        const t = Date.now()
        let anyFlagged = false
        const restored = new Map()
        for (const [pid, state] of loaded) {
            const { timer: restoredTimer, flagged } = hydrateTimerState(state, t)
            restored.set(pid, restoredTimer)
            if (flagged) anyFlagged = true
        }
        // Don't clobber a timer the user may have already started this render.
        setDurationTimers(prev => (prev.size > 0 ? prev : restored))
        setNow(t)
        saveTimers(sessionId, restored)
        if (anyFlagged) {
            toast.info('A duration timer was left running for a while — please check its time before recording.')
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sessionId])

    // While any timer runs: refresh the clock (so the display advances) and
    // heartbeat lastTickAt (this is what lets us separate real run-time from
    // closed-gap time when restoring after a crash).
    useEffect(() => {
        const hasActive = Array.from(durationTimers.values()).some(t => t.isRunning)
        if (!hasActive) return

        const interval = setInterval(() => {
            const t = Date.now()
            setNow(t)
            setDurationTimers(prev => {
                let changed = false
                const next = new Map(prev)
                for (const [pid, tm] of next) {
                    if (tm.isRunning) {
                        next.set(pid, { ...tm, lastTickAt: t })
                        changed = true
                    }
                }
                if (changed) {
                    saveTimers(sessionIdRef.current, next)
                    return next
                }
                return prev
            })
        }, 1000)

        return () => clearInterval(interval)
    }, [durationTimers])

    // Advance the displayed session clock once a second. Nothing is
    // accumulated here — the tick only re-renders so the derived value is
    // recomputed. While paused the reading is constant, so no tick is needed.
    useEffect(() => {
        if (!session || session.end_time || session.is_paused) return
        const interval = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(interval)
    }, [session])

    // Session elapsed time, recomputed from the server record every render.
    const formatTime = formatClock(sessionElapsedSeconds(session, now))

    // Duration timer helpers
    const startDurationTimer = useCallback((programId) => {
        updateTimers(next => {
            const existing = next.get(programId) || createTimer()
            next.set(programId, startTimerState(existing, Date.now()))
            return next
        })
        setNow(Date.now())
    }, [updateTimers])

    const stopDurationTimer = useCallback((programId) => {
        updateTimers(next => {
            const existing = next.get(programId)
            if (existing) next.set(programId, stopTimerState(existing, Date.now()))
            return next
        })
    }, [updateTimers])

    const resetDurationTimer = useCallback((programId) => {
        updateTimers(next => {
            next.set(programId, resetTimerState())
            return next
        })
    }, [updateTimers])

    const adjustDurationTimer = useCallback((programId, deltaSeconds) => {
        updateTimers(next => {
            const existing = next.get(programId) || createTimer()
            next.set(programId, adjustTimerState(existing, deltaSeconds, Date.now()))
            return next
        })
        setNow(Date.now())
    }, [updateTimers])

    // ---- Saving data points -------------------------------------------------
    // How many of this session's points have not reached the server yet. Shown
    // on screen, retried in the background, and End Session waits for them.
    const [pendingCount, setPendingCount] = useState(0)
    const refreshPending = useCallback(() => {
        setPendingCount(sessionIdRef.current ? getRetryQueueCount(sessionIdRef.current) : 0)
    }, [])
    // Unique per point: two taps inside one millisecond got the same id.
    const localSeq = useRef(0)
    const newLocalId = () => `local-${Date.now()}-${++localSeq.current}`

    /**
     * Show a point at once and save it. Returns 'saved', 'queued' (never
     * reached the server, retried until it does) or 'rejected' (the server
     * refused it: it comes back off the screen and the therapist is told why,
     * instead of a tally that counts data the server does not have).
     */
    const saveDataPoint = useCallback(async (dataPoint) => {
        const localId = newLocalId()
        setSessionData(prev => [...prev, { id: localId, ...dataPoint, timestamp: new Date().toISOString() }])
        try {
            const { recordSessionData } = await import('../services/sessions')
            const saved = await recordWithRetry(recordSessionData, sessionIdRef.current, dataPoint, localId)
            refreshPending()
            return saved ? 'saved' : 'queued'
        } catch (err) {
            setSessionData(prev => prev.filter(d => d.id !== localId))
            if (err.message?.includes('ended session')) {
                toast.error('Session has been ended - redirecting...')
                navigate('/sessions')
            } else {
                toast.error(`Not saved: ${err.message || 'the server refused this data point'}`)
            }
            return 'rejected'
        }
    }, [toast, navigate, refreshPending])

    /** Send this session's waiting points; take back any the server refuses. */
    const flushPending = useCallback(async () => {
        const sid = sessionIdRef.current
        if (!sid) return null
        const { recordSessionData } = await import('../services/sessions')
        const result = await processRetryQueue(recordSessionData, { sessionId: sid })
        if (result.rejected.length) {
            const refused = new Set(result.rejected.map(r => r.localId))
            setSessionData(prev => prev.filter(d => !refused.has(d.id)))
            const n = result.rejected.length
            toast.error(`${n} data ${n === 1 ? 'point was' : 'points were'} not saved: ${result.rejected[0].message}`)
        }
        setPendingCount(result.remaining)
        return result
    }, [toast])

    // A duration episode: the timer goes back to zero the moment it is
    // recorded, so the next episode is timed on its own. It used to keep the
    // running total, and each Stop recorded every earlier episode again
    // (30s then 20s saved as 30 + 50). Refused, the time is put back.
    const recordDurationEpisode = useCallback(async (programId, dataPoint) => {
        const seconds = dataPoint.duration_seconds || 0
        resetDurationTimer(programId)
        const outcome = await saveDataPoint(dataPoint)
        if (outcome === 'rejected') {
            updateTimers(next => {
                const current = next.get(programId)
                const untouched = !current || (!current.isRunning && elapsedSeconds(current, Date.now()) === 0)
                if (untouched) next.set(programId, { ...createTimer(), accumulatedMs: seconds * 1000 })
                return next
            })
        }
        return outcome
    }, [resetDurationTimer, saveDataPoint, updateTimers])

    // Stop a timer from the floating pill and record the data
    const stopAndRecordDurationTimer = useCallback(async (programId) => {
        const timerState = durationTimers.get(programId)
        if (!timerState || !sessionId) return
        const seconds = elapsedSeconds(timerState, Date.now())
        await recordDurationEpisode(programId, {
            program_id: programId,
            data_type: 'duration',
            duration_seconds: seconds,
            target_id: null
        })
    }, [durationTimers, sessionId, recordDurationEpisode])

    const [userSettings, setUserSettings] = useState({
        show_prompt_levels: true,
        auto_save_interval: 30,
        default_mastery_criteria: 80
    })

    // ---- Notes ---------------------------------------------------------------
    // Kept on the device on every change and saved to the server a few
    // seconds after typing stops. The badge used to say "Auto-saved" while
    // nothing was saved until End Session (3 Dec 2026).
    const [notesStatus, setNotesStatus] = useState('idle')
    const notesRef = useRef('')
    const notesDirty = useRef(false)
    useEffect(() => { notesRef.current = notes }, [notes])

    const openNotes = useCallback((sess) => {
        const { notes: start, unsynced } = startingNotes(restoredNotes(sess), loadNotesDraft(sess.id))
        setNotes(start)
        notesRef.current = start
        notesDirty.current = unsynced
        setNotesStatus(unsynced ? 'offline' : 'idle')
    }, [])

    const saveNotesNow = useCallback(async () => {
        const sid = sessionIdRef.current
        if (!sid || !notesDirty.current) return true
        const text = notesRef.current
        setNotesStatus('saving')
        try {
            const { saveSessionNotes } = await import('../services/sessions')
            await saveSessionNotes(sid, text)
            // Typing that carried on during the save is still waiting.
            if (notesRef.current === text) {
                notesDirty.current = false
                setNotesStatus('saved')
            }
            return true
        } catch (err) {
            console.error('Notes save failed:', err)
            setNotesStatus('offline')
            return false
        }
    }, [])

    const changeNotes = (text) => {
        setNotes(text)
        notesRef.current = text
        notesDirty.current = true
        if (sessionIdRef.current) saveNotesDraft(sessionIdRef.current, text)
    }

    useEffect(() => {
        if (!sessionId || !notesDirty.current) return
        const t = setTimeout(saveNotesNow, 3000)
        return () => clearTimeout(t)
    }, [notes, sessionId, saveNotesNow])

    // Waiting points and unsaved notes are retried every 15 seconds, and at
    // once when the connection comes back, not only at End Session.
    useEffect(() => {
        if (!sessionId) return
        refreshPending()
        const tick = () => {
            if (getRetryQueueCount(sessionId) > 0) flushPending()
            if (notesDirty.current) saveNotesNow()
        }
        const interval = setInterval(tick, 15000)
        window.addEventListener('online', tick)
        return () => {
            clearInterval(interval)
            window.removeEventListener('online', tick)
        }
    }, [sessionId, refreshPending, flushPending, saveNotesNow])

    // Get client and program from params
    const clientId = searchParams.get('client') || 1
    const programId = searchParams.get('program') || 1
    const sessionDate = searchParams.get('session_date') || null  // For backdating

    // Ref to prevent multiple session starts
    const hasInitialized = useRef(false)

    // Fetch client and program data, then start or continue session
    useEffect(() => {
        // Prevent running multiple times
        if (hasInitialized.current) return
        hasInitialized.current = true

        const initSession = async () => {
            try {
                setLoading(true)

                // Check if we're continuing an existing session
                if (id) {
                    // Load existing session
                    const { getSession } = await import('../services/sessions')
                    const existingSession = await getSession(id)

                    // Check if session is already ended
                    if (existingSession.end_time) {
                        toast.error('This session has already been ended')
                        navigate(`/sessions/${id}`)  // Go to session detail instead
                        return
                    }

                    setSessionId(existingSession.id)
                    setSession(existingSession)
                    setIsPaused(!!existingSession.is_paused)

                    // Put back what has already been collected. Without this the
                    // tallies restart at zero on every return to the page and the
                    // session looks as though it began again.
                    const alreadyRecorded = restoredEntries(existingSession)
                    setSessionData([...alreadyRecorded, ...waitingEntries(existingSession.id)])
                    openNotes(existingSession)
                    setZeroRecordedPrograms(zeroRecordedProgramIds(alreadyRecorded))

                    // Get client and program from the session
                    // Note: backend returns client as nested object {id, first_name, last_name}
                    const clientData = await getClient(existingSession.client.id)
                    setClient(clientData)

                    // Get program - use first from session or fallback to URL param
                    if (existingSession.programs?.[0]?.id) {
                        const programData = await getProgram(existingSession.programs[0].id)
                        setProgram(programData)
                    } else {
                        const programData = await getProgram(programId)
                        setProgram(programData)
                    }
                    toast.info(
                        alreadyRecorded.length
                            ? `Continuing session — ${alreadyRecorded.length} ${alreadyRecorded.length === 1 ? 'entry' : 'entries'} already recorded`
                            : 'Continuing session'
                    )
                } else {
                    // Create a new session
                    const [clientData, programData] = await Promise.all([
                        getClient(clientId),
                        getProgram(programId)
                    ])

                    // Validate program belongs to this client
                    if (programData.client_id !== clientData.id) {
                        toast.error('This program does not belong to this client')
                        navigate(`/clients/${clientData.id}`)
                        return
                    }

                    setClient(clientData)
                    setProgram(programData)

                    // Reaching this page again without a session id in the address
                    // bar — a refresh, a locked screen, a re-tapped link — used to
                    // open a second session against the same learner and leave the
                    // first one running with data in it. Continue today's instead.
                    // Backdating is exempt: that is a deliberate request for a
                    // session on another date.
                    if (!sessionDate) {
                        const { getSessions, getSession: fetchSession } = await import('../services/sessions')
                        const openToday = findResumableSession(
                            await getSessions({ clientId: parseInt(clientId) }),
                            { userId: user?.id }
                        )

                        if (openToday) {
                            const resumed = await fetchSession(openToday.id)
                            const alreadyRecorded = restoredEntries(resumed)

                            setSessionId(resumed.id)
                            setSession(resumed)
                            setIsPaused(!!resumed.is_paused)
                            setSessionData([...alreadyRecorded, ...waitingEntries(resumed.id)])
                            openNotes(resumed)
                            setZeroRecordedPrograms(zeroRecordedProgramIds(alreadyRecorded))

                            saveActiveSession(resumed.id, clientId)
                            acquireSessionLock(resumed.id)

                            toast.info(
                                alreadyRecorded.length
                                    ? `Continuing today's session — ${alreadyRecorded.length} ${alreadyRecorded.length === 1 ? 'entry' : 'entries'} already recorded`
                                    : "Continuing today's session"
                            )
                            return
                        }
                    }

                    const { startSession } = await import('../services/sessions')
                    const newSession = await startSession(parseInt(clientId), sessionDate)
                    setSessionId(newSession.id)
                    setSession(newSession)
                    toast.success('Session started')

                    // Save session for recovery (browser refresh)
                    saveActiveSession(newSession.id, clientId)
                    acquireSessionLock(newSession.id)
                }
            } catch (err) {
                console.error('Failed to initialize session:', err)
                toast.error(err.message || 'Failed to load session')
                navigate('/sessions')
            } finally {
                setLoading(false)
            }
        }
        initSession()
    }, []) // Empty deps - only run once on mount

    // Load user settings
    useEffect(() => {
        const loadSettings = async () => {
            try {
                const settings = await getUserSettings()
                setUserSettings(settings)
            } catch (err) {
                console.error('Failed to load user settings:', err)
            }
        }
        loadSettings()
    }, [])

    // Load all programs for client (for sidebar)
    useEffect(() => {
        const loadPrograms = async () => {
            if (!client?.id) return
            try {
                const allPrograms = await getPrograms({ clientId: client.id })
                // An on-hold program stays visible on the program pages but
                // is paused here: on hold means the team decided not to run
                // it, and the API refuses its data anyway.
                setPrograms(allPrograms.filter(p => p.is_active !== false))
            } catch (err) {
                console.error('Failed to load programs:', err)
            }
        }
        loadPrograms()
    }, [client?.id])

    // Load targets when program changes
    useEffect(() => {
        const loadTargets = async () => {
            if (!program?.id) return
            try {
                const programTargets = await getTargets(program.id)
                // Only collectable statuses appear in a session: active and
                // baseline. A baseline probe is collected like anything else,
                // it is simply the before picture.
                const activeTargets = collectableTargets(programTargets)
                setTargets(activeTargets)
                // Held from every target, not the active ones, because the whole
                // point is to account for the ones that are missing from the list.
                setTargetsNotice(unavailableTargetsNotice(programTargets))
                // Select first active target by default
                setSelectedTarget(activeTargets[0] || null)
            } catch (err) {
                console.error('Failed to load targets:', err)
                setTargets([])
                setTargetsNotice(null)
            }
        }
        loadTargets()
    }, [program?.id])

    // Switch to different program
    const handleProgramSwitch = async (newProgram) => {
        if (newProgram.id === program?.id) return
        try {
            const programData = await getProgram(newProgram.id)
            setProgram(programData)
            toast.info(`Switched to ${newProgram.name}`)
        } catch (err) {
            toast.error(err.message || 'Failed to switch program')
        }
    }

    // Calculate stats - FILTERED BY CURRENT PROGRAM
    const currentProgramData = sessionData.filter(d => d.program_id === program?.id)

    const trialStats = {
        correct: currentProgramData.filter(d => d.result === 'correct').length,
        incorrect: currentProgramData.filter(d => d.result === 'incorrect').length,
        total: currentProgramData.filter(d => d.result).length
    }

    const frequencyCount = currentProgramData.reduce((sum, d) => sum + (d.count || 0), 0)

    const handleRecord = useCallback(async (data) => {
        if (!program || !sessionId) return

        const dataPoint = {
            program_id: program.id,
            data_type: data.data_type || program.data_type,
            target_id: selectedTarget?.id || null,  // Include target for progress tracking
            ...data
        }
        return saveDataPoint(dataPoint)
    }, [program, sessionId, selectedTarget, saveDataPoint])

    // Handle subtract for frequency counting (records with negative count)
    const handleFrequencySubtract = useCallback(async () => {
        if (!program || !sessionId || frequencyCount <= 0) return

        const dataPoint = {
            program_id: program.id,
            data_type: 'frequency',
            target_id: selectedTarget?.id || null,
            count: -1  // Negative count for subtraction
        }
        await saveDataPoint(dataPoint)
    }, [program, sessionId, selectedTarget, frequencyCount, saveDataPoint])

    // Track whether zero has been recorded for current program
    const [zeroRecordedPrograms, setZeroRecordedPrograms] = useState(new Set())
    const isZeroRecorded = program ? zeroRecordedPrograms.has(program.id) : false

    // Handle record zero for frequency and duration programs.
    // The zero means the same thing either way — the behaviour was watched for
    // and did not happen — but each program type records it in its own field,
    // and sending the wrong one is rejected by the server as a type mismatch.
    const handleRecordZero = useCallback(async () => {
        if (!program || !sessionId) return

        const isDuration = program.data_type === 'duration'
        const dataPoint = {
            program_id: program.id,
            data_type: isDuration ? 'duration' : 'frequency',
            target_id: selectedTarget?.id || null,
            // Explicit zero — behavior tracked but did not occur
            ...(isDuration ? { duration_seconds: 0 } : { count: 0 }),
        }

        // Mark as zero recorded for this program
        const programId = program.id
        setZeroRecordedPrograms(prev => new Set([...prev, programId]))

        const outcome = await saveDataPoint(dataPoint)
        if (outcome === 'rejected') {
            setZeroRecordedPrograms(prev => {
                const next = new Set(prev)
                next.delete(programId)
                return next
            })
        } else {
            toast.success(outcome === 'saved'
                ? 'Zero recorded — no behaviors occurred'
                : 'Zero recorded on this device — it will send when the connection is back')
        }
    }, [program, sessionId, selectedTarget, toast, saveDataPoint])

    // Handle pause session
    const handlePause = async () => {
        if (!sessionId) return
        try {
            const result = await pauseSession(sessionId)
            setIsPaused(true)
            // Mirror the server's pause bookkeeping so the clock holds steady.
            setSession(prev => prev && {
                ...prev,
                is_paused: true,
                pause_started_at: result?.pause_started_at ?? prev.pause_started_at,
            })
            toast.info('Session paused')
        } catch (err) {
            console.error('Failed to pause session:', err)
            toast.error(err.message || 'Failed to pause session')
        }
    }

    // Handle resume session
    const handleResume = async () => {
        if (!sessionId) return
        try {
            const result = await resumeSession(sessionId)
            setIsPaused(false)
            // The server banks the closed pause into total_paused_seconds.
            setSession(prev => prev && {
                ...prev,
                is_paused: false,
                pause_started_at: null,
                total_paused_seconds: result?.total_paused_seconds ?? prev.total_paused_seconds,
            })
            toast.info('Session resumed')
        } catch (err) {
            console.error('Failed to resume session:', err)
            toast.error(err.message || 'Failed to resume session')
        }
    }

    // Points still unsaved when End was pressed: the session does not end over
    // them unless the therapist chooses to discard them, knowingly.
    const [unsavedAtEnd, setUnsavedAtEnd] = useState(0)
    const ending = useRef(false)

    const handleEndSession = async ({ discardUnsaved = false } = {}) => {
        if (!sessionId) {
            navigate('/sessions')
            return
        }
        // A second tap while ending (the header button had no guard) used to
        // post every waiting point twice.
        if (ending.current) return
        ending.current = true

        setSaving(true)
        try {
            const result = await flushPending()
            if (result && result.remaining > 0 && !discardUnsaved) {
                setUnsavedAtEnd(result.remaining)
                return
            }

            // A deliberate edit to the notes reaches the server before the end.
            await saveNotesNow()

            const { endSession } = await import('../services/sessions')
            await endSession(sessionId, notes)
            setUnsavedAtEnd(0)

            // Add notification
            addNotification(
                NOTIFICATION_TYPES.SESSION_COMPLETED,
                `Session for ${client?.first_name} ${client?.last_name} completed with ${sessionData.length} data points`
            )

            toast.success('Session saved successfully!')

            // Clear session recovery data and retry queue
            clearActiveSession()
            clearRetryQueue(sessionId)
            clearNotesDraft(sessionId)
            clearTimers(sessionId)

            navigate('/sessions')
        } catch (err) {
            console.error('Failed to end session:', err)
            toast.error(err.message || 'Failed to save session')
        } finally {
            ending.current = false
            setSaving(false)
        }
    }

    // Show loading state
    if (loading || !client || !program) {
        return (
            <div className="min-h-screen bg-[#F8FAFB] flex items-center justify-center">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-[#159DB3] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-gray-500">Starting session...</p>
                </div>
            </div>
        )
    }


    return (
        <div className="min-h-screen bg-[#F8FAFB]">
            {/* Session Header */}
            <header className={`fixed top-0 left-0 right-0 h-16 z-50 shadow-lg ${isPaused ? 'bg-amber-500' : 'hero-gradient'}`}>
                {/* One row at every width: on a phone the names move under the
                    bar and Wellness becomes an icon, or the row ran off the
                    screen and made the whole page wider than the phone. */}
                <div className="h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <button
                            onClick={() => handleEndSession()}
                            disabled={saving}
                            className="bg-white/20 hover:bg-white/30 text-white px-3 sm:px-5 py-2.5 rounded-full font-semibold text-sm transition-colors flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
                        >
                            <StopCircle size={18} />
                            {saving ? 'Ending...' : <><span className="sm:hidden">End</span><span className="hidden sm:inline">End Session</span></>}
                        </button>

                        {/* Pause/Resume Button */}
                        {isPaused ? (
                            <button
                                onClick={handleResume}
                                className="bg-green-500 hover:bg-green-600 text-white px-3 sm:px-5 py-2.5 rounded-full font-semibold text-sm transition-colors flex items-center gap-2"
                            >
                                <Play size={18} />
                                Resume
                            </button>
                        ) : (
                            <button
                                onClick={handlePause}
                                className="bg-white/20 hover:bg-white/30 text-white px-3 sm:px-5 py-2.5 rounded-full font-semibold text-sm transition-colors flex items-center gap-2"
                            >
                                <Pause size={18} />
                                Pause
                            </button>
                        )}
                    </div>

                    <div className="hidden lg:flex text-white text-lg font-medium items-center gap-3 min-w-0">
                        {isPaused && (
                            <span className="bg-white/20 px-3 py-1 rounded-full text-sm animate-pulse shrink-0">
                                PAUSED
                            </span>
                        )}
                        <span className="truncate">{client.first_name} {client.last_name}</span>
                        <span className="text-white/50">•</span>
                        <span className="truncate">{program.name}</span>
                        {selectedTarget && (
                            <>
                                <span className="text-white/50">→</span>
                                <span className="text-white/70 truncate">{selectedTarget.name}</span>
                            </>
                        )}
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        {/* Child-facing wellness check-in: hand the device over,
                            it returns here when the child is done. */}
                        {client?.id && (
                            <button
                                onClick={() => {
                                    // The notes are on the device already; send them too.
                                    saveNotesNow()
                                    navigate(`/clients/${client.id}/wellness-checkin${sessionId ? `?session=${sessionId}` : ''}`)
                                }}
                                className="bg-white/20 hover:bg-white/30 text-white p-2.5 sm:px-4 sm:py-2 rounded-full font-semibold text-sm transition-colors flex items-center gap-2"
                                title="Hand the device to the child for a quick wellness check-in"
                                aria-label="Wellness Check-In"
                            >
                                <Smile size={16} />
                                <span className="hidden sm:inline">Wellness Check-In</span>
                            </button>
                        )}
                        <div className={`text-white font-heading text-xl sm:text-2xl font-bold font-mono ${isPaused ? 'animate-pulse' : ''}`}>
                            {formatTime}
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Layout with Sidebar */}
            <div className="pt-16 flex">
                {/* Sidebar */}
                {/* On a phone the open list sits over a dimmed screen; a tap
                    outside it closes it. */}
                {isPhone && sidebarOpen && (
                    <div
                        className="fixed inset-0 top-16 bg-black/40 z-40"
                        onClick={() => setSidebarOpen(false)}
                        aria-hidden="true"
                    />
                )}
                <aside
                    aria-label="Programs and targets"
                    className={`fixed left-0 top-16 bottom-0 bg-white transition-all duration-300 z-50 md:z-40 ${sidebarOpen ? 'w-72 max-w-[85vw] border-r border-gray-200 shadow-2xl md:shadow-none' : 'w-0'} overflow-hidden`}
                >
                    <div className="w-72 max-w-[85vw] h-full flex flex-col">
                        {/* Sidebar Header */}
                        <div className="p-4 border-b border-gray-100 flex items-center justify-between gap-2">
                            <h3 className="font-heading font-bold text-gray-900 flex items-center gap-2">
                                <FileText size={18} className="text-[#159DB3]" />
                                Programs & Targets
                            </h3>
                            {isPhone && (
                                <button
                                    onClick={() => setSidebarOpen(false)}
                                    aria-label="Close programs"
                                    className="p-2 -mr-2 text-gray-500 hover:text-gray-800 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                                >
                                    <X size={18} />
                                </button>
                            )}
                        </div>

                        {/* Programs List - Grouped by Type */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-1">
                            {/* Render grouped programs: Behavior first, then Skill */}
                            {[{ type: 'behavior', label: 'Behavior Reduction', color: 'text-red-600', bg: 'bg-red-50' },
                              { type: 'skill', label: 'Skill Acquisition', color: 'text-blue-600', bg: 'bg-blue-50' }]
                              .map(group => {
                                const groupPrograms = programs.filter(p => p.program_type === group.type)
                                if (groupPrograms.length === 0) return null
                                return (
                                    <div key={group.type} className="mb-3">
                                        <p className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 ${group.color} ${group.bg} rounded-lg mb-1`}>
                                            {group.label}
                                        </p>
                                        {groupPrograms.map(prog => {
                                            const activeTimer = durationTimers.get(prog.id)
                                            const hasActiveTimer = activeTimer?.isRunning
                                            return (
                                            <div key={prog.id}>
                                                <button
                                                    onClick={() => { handleProgramSwitch(prog); closeDrawerOnPhone() }}
                                                    className={`w-full text-left p-3 rounded-xl transition-all ${program?.id === prog.id
                                                        ? 'bg-[#159DB3] text-white'
                                                        : 'hover:bg-gray-100'
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <p className={`font-semibold truncate flex-1 ${program?.id === prog.id ? 'text-white' : 'text-gray-900'}`}>
                                                            {prog.name}
                                                        </p>
                                                        {hasActiveTimer && (
                                                            <span className="flex items-center gap-1 text-xs bg-red-500 text-white px-2 py-0.5 rounded-full animate-pulse">
                                                                <Timer size={10} /> REC
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className={`text-xs ${program?.id === prog.id ? 'text-white/70' : 'text-gray-500'}`}>
                                                        {prog.data_type} • {prog.program_type}
                                                    </p>
                                                </button>

                                                {/* Show targets for selected program */}
                                                {program?.id === prog.id && targets.length > 0 && (
                                                    <div className="ml-3 mt-2 space-y-1">
                                                        {targets.map(target => (
                                                            <button
                                                                key={target.id}
                                                                onClick={() => { setSelectedTarget(target); closeDrawerOnPhone() }}
                                                                className={`w-full flex items-center gap-2 p-2 rounded-lg text-left transition-all ${selectedTarget?.id === target.id
                                                                    ? 'bg-[#E0F4F7] text-[#159DB3]'
                                                                    : 'hover:bg-gray-50'
                                                                    }`}
                                                            >
                                                                <Target size={14} className={selectedTarget?.id === target.id ? 'text-[#159DB3]' : 'text-gray-400'} />
                                                                <span className="truncate text-sm">{target.name}</span>
                                                                {target.status === 'baseline' && (
                                                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-amber-100 text-amber-700">
                                                                        Baseline
                                                                    </span>
                                                                )}
                                                                <span className={`ml-auto text-xs ${target.status === 'mastered' ? 'text-green-600' : 'text-gray-400'}`}>
                                                                    {valueShort(target, target.current_accuracy)}
                                                                </span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            )
                                        })}
                                    </div>
                                )
                              })}

                            {programs.length === 0 && (
                                <div className="text-center py-8 text-gray-500">
                                    <FileText size={32} className="mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">No programs found</p>
                                </div>
                            )}
                        </div>
                    </div>
                </aside>

                {/* Sidebar Toggle (tablet and desktop; a phone has its own button) */}
                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    aria-label={sidebarOpen ? 'Hide programs' : 'Show programs'}
                    className={`hidden md:block fixed top-24 z-50 bg-white shadow-lg border border-gray-200 p-2 rounded-r-xl transition-all ${sidebarOpen ? 'left-72' : 'left-0'}`}
                >
                    {sidebarOpen ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
                </button>

                {/* Main Content. Bottom room on a phone so a floating timer
                    can never sit on the End Session button. */}
                <main className={`flex-1 min-w-0 transition-all duration-300 ${sidebarOpen ? 'md:ml-72' : ''} pt-4 pb-28 md:py-8 px-4 md:px-6`}>
                    <div className="max-w-xl mx-auto">
                        {/* Who and what is being recorded, below the bar where it
                            fits, with the program list one tap away. */}
                        <div className="lg:hidden mb-4 flex items-center gap-3">
                            <div className="flex-1 min-w-0">
                                <p className="font-heading font-semibold text-gray-900 truncate">
                                    {client.first_name} {client.last_name}
                                    {isPaused && <span className="ml-2 align-middle px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-bold">PAUSED</span>}
                                </p>
                                <p className="text-sm text-gray-500 truncate">
                                    {program.name}{selectedTarget ? ` → ${selectedTarget.name}` : ''}
                                </p>
                            </div>
                            {isPhone && (
                                <button
                                    onClick={() => setSidebarOpen(true)}
                                    className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-[#128098] shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                                >
                                    <FileText size={16} /> Programs
                                </button>
                            )}
                        </div>
                        {/* Points that have not reached the server: said out loud,
                            not hidden behind a tally that already counts them. */}
                        {pendingCount > 0 && (
                            <div role="status" className="mb-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-3">
                                <p className="text-sm text-amber-800 flex-1 min-w-0">
                                    <strong>{pendingCount} data {pendingCount === 1 ? 'point' : 'points'} waiting to save.</strong>{' '}
                                    Kept on this device and sent when the connection is back.
                                </p>
                                <button
                                    onClick={() => flushPending()}
                                    className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 text-sm font-semibold rounded-lg hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                                >
                                    Retry now
                                </button>
                            </div>
                        )}

                        {/* Selected Target Badge */}
                        {selectedTarget && (
                            <div className="mb-4 bg-[#E0F4F7] rounded-xl p-3 flex items-center gap-3">
                                <Target size={18} className="text-[#159DB3]" />
                                <span className="font-medium text-[#159DB3]">
                                    Recording for: {selectedTarget.name}
                                </span>
                                <span className="ml-auto text-sm text-[#159DB3]/70">
                                    {selectedTarget.current_accuracy.toFixed(0)}% accuracy
                                </span>
                            </div>
                        )}

                        {/* Every target accounted for, when none can be collected
                            against. Without this the sidebar simply emptied and the
                            program read as broken (Dena, 3 Sept 2026). */}
                        {targetsNotice && (
                            <div className="mb-4 bg-white border border-gray-200 rounded-2xl p-6 text-center">
                                <div className="w-12 h-12 rounded-full bg-[#E0F4F7] flex items-center justify-center mx-auto mb-3">
                                    <CheckCircle size={24} className="text-[#159DB3]" />
                                </div>
                                <p className="font-heading font-semibold text-gray-900 mb-1">{targetsNotice.title}</p>
                                <p className="text-sm text-gray-500 max-w-sm mx-auto">{targetsNotice.detail}</p>
                            </div>
                        )}

                        {/* Data Collection */}

                        {/* A target may override the program's data type with an interval/latency method. */}
                        {(() => {
                            const effectiveType = selectedTarget?.measurement_type || program.data_type
                            const isInterval = ['partial_interval', 'whole_interval', 'momentary_time_sampling'].includes(effectiveType)
                            const isLatency = effectiveType === 'latency'
                            if (isInterval) {
                                // The program's own type stands in for targets that
                                // do not override measurement_type, which is the
                                // ordinary case: without it nothing groups and the
                                // sheet renders blank (Dr Joe, 27 Aug 2026).
                                const intervalGroup = observableTogether(targets, selectedTarget?.id, program.data_type)
                                return (
                                    /* Every behaviour on the same interval
                                       length runs off one clock and is scored
                                       together, rather than each keeping its
                                       own timer (Dena, 20 Aug 2026). */
                                    <IntervalCollector
                                        key={intervalGroup.map((t) => t.id).join('-') || 'program'}
                                        targets={intervalGroup}
                                        method={effectiveType}
                                        onRecord={(d) => handleRecord({ ...d, data_type: effectiveType })}
                                        disabled={isPaused}
                                    />
                                )
                            }
                            if (isLatency) {
                                return (
                                    <LatencyCollector
                                        key={selectedTarget?.id}
                                        persistKey={selectedTarget?.id}
                                        onRecord={(d) => handleRecord({ ...d, data_type: 'latency' })}
                                        disabled={isPaused}
                                    />
                                )
                            }
                            return null
                        })()}

                        {/* Existing collectors render only when the target has NO measurement override. */}
                        {!selectedTarget?.measurement_type && program.data_type === 'trial' && (
                            <TrialDataCollector
                                onRecord={handleRecord}
                                stats={trialStats}
                                showPromptLevels={userSettings.show_prompt_levels}
                                disabled={isPaused}
                            />
                        )}
                        {!selectedTarget?.measurement_type && program.data_type === 'frequency' && (
                            <FrequencyDataCollector
                                onRecord={handleRecord}
                                onSubtract={handleFrequencySubtract}
                                onRecordZero={handleRecordZero}
                                count={frequencyCount}
                                disabled={isPaused}
                                zeroRecorded={isZeroRecorded}
                            />
                        )}
                        {!selectedTarget?.measurement_type && program.data_type === 'duration' && (
                            <DurationDataCollector
                                onRecord={(data) => recordDurationEpisode(program.id, {
                                    program_id: program.id,
                                    data_type: 'duration',
                                    target_id: selectedTarget?.id || null,
                                    ...data,
                                })}
                                onStart={() => startDurationTimer(program.id)}
                                onStop={() => stopDurationTimer(program.id)}
                                onReset={() => resetDurationTimer(program.id)}
                                onAdjust={(delta) => adjustDurationTimer(program.id, delta)}
                                onRecordZero={handleRecordZero}
                                durationSeconds={elapsedSeconds(durationTimers.get(program.id) || createTimer(), now)}
                                isTracking={durationTimers.get(program.id)?.isRunning || false}
                                disabled={isPaused}
                                zeroRecorded={isZeroRecorded}
                            />
                        )}
                        {!selectedTarget?.measurement_type && program.data_type === 'task_analysis' && (
                            <TaskAnalysisCollector programId={program.id} onRecord={handleRecord} disabled={isPaused} />
                        )}

                        {/* Quick Notes */}
                        <div className="mt-6 bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                            <div className="flex items-center justify-between gap-3 mb-3">
                                <label htmlFor="session-notes" className="label-uppercase block">SESSION NOTES</label>
                                {notesStatusLabel(notesStatus) && (
                                    <span
                                        role="status"
                                        className={`text-xs font-medium ${notesStatus === 'offline' ? 'text-amber-600' : notesStatus === 'saved' ? 'text-green-600' : 'text-gray-400'}`}
                                    >
                                        {notesStatus === 'saved' ? '✓ ' : ''}{notesStatusLabel(notesStatus)}
                                    </span>
                                )}
                            </div>
                            <textarea
                                id="session-notes"
                                value={notes}
                                onChange={(e) => changeNotes(e.target.value)}
                                placeholder="Add any observations or notes from this session..."
                                disabled={isPaused}
                                className={`w-full px-4 py-3 border border-gray-200 rounded-xl text-base min-h-[120px] resize-y focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 ${isPaused ? 'bg-gray-200 cursor-not-allowed' : 'bg-gray-50'}`}
                            />
                        </div>

                        {/* End Session Button */}
                        <button
                            onClick={() => handleEndSession()}
                            disabled={saving}
                            className="mt-6 w-full flex items-center justify-center gap-3 px-6 py-4 bg-gradient-to-r from-red-500 to-red-600 text-white font-bold rounded-2xl hover:from-red-600 hover:to-red-700 transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <StopCircle size={24} />
                            {saving ? 'Saving Session...' : 'End Session & Save'}
                        </button>
                    </div>
                </main>

                {/* Floating Duration Timer Pills */}
                <FloatingDurationPills
                    durationTimers={durationTimers}
                    programs={programs}
                    currentProgramId={program?.id}
                    onJumpToProgram={handleProgramSwitch}
                    onStopTimer={stopAndRecordDurationTimer}
                    now={now}
                />
            </div>

            {/* End pressed with points still unsaved: say so, never discard quietly */}
            {unsavedAtEnd > 0 && (
                <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="unsaved-title">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto">
                        <h3 id="unsaved-title" className="font-heading text-lg font-bold text-gray-900">
                            {unsavedAtEnd} data {unsavedAtEnd === 1 ? 'point has' : 'points have'} not saved yet
                        </h3>
                        <p className="text-sm text-gray-600 mt-2">
                            They are kept on this device but have not reached the server. Check the
                            connection and try again. If you end the session now, they are lost.
                        </p>
                        <div className="flex flex-col gap-2 mt-5">
                            <button
                                onClick={() => handleEndSession()}
                                disabled={saving}
                                className="w-full px-5 py-3 bg-gradient-to-r from-[#159DB3] to-[#214B9D] text-white font-semibold rounded-xl disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                            >
                                {saving ? 'Trying...' : 'Try Again'}
                            </button>
                            <button
                                onClick={() => setUnsavedAtEnd(0)}
                                disabled={saving}
                                className="w-full px-5 py-3 border-2 border-gray-200 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159DB3]"
                            >
                                Keep Collecting
                            </button>
                            <button
                                onClick={() => handleEndSession({ discardUnsaved: true })}
                                disabled={saving}
                                className="w-full px-5 py-2.5 text-sm font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 rounded-xl disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                            >
                                End anyway and discard {unsavedAtEnd}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
