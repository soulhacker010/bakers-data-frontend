import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, Area, AreaChart, ReferenceLine
} from 'recharts'
import { format, parseISO } from 'date-fns'
import { TrendingUp } from 'lucide-react'
import { responsesPerHour, formatRate } from '../../utils/rate'
import { countAxisDomain, PERCENT_DOMAIN } from '../../utils/chartAxis'
import { phaseSeries } from '../../utils/phaseSeries'

/**
 * The progress chart for a single program.
 *
 * Lifted out of ProgressPage so the same chart can be shown on the per-program
 * page and on the all-graphs-for-one-learner page. Two copies would drift
 * apart, and these charts are exported and attached to insurance submissions,
 * so they have to look identical wherever they are drawn.
 *
 * Gradient fills are referenced by id inside the SVG. Those ids used to be
 * fixed strings, which is fine for one chart on a page but collides once
 * several are drawn together: every chart would pick up the first definition.
 * They are namespaced per program below.
 */

// Phase-change ReferenceLine label rendered VERTICALLY along the marker line.
// The label (date + target transition) used to be horizontal and ran off the
// right edge of the chart on longer transitions, confusing staff. Drawing it
// rotated 90 degrees so it reads top-to-bottom next to the line keeps it
// on-chart and legible (per Dr. Joe's request, 2026-07).
export const phaseChangeLabel = (value) => ({ viewBox } = {}) => {
    if (!viewBox) return null
    const x = viewBox.x
    const y = viewBox.y + 6
    return (
        <text
            x={x}
            y={y}
            transform={`rotate(90, ${x}, ${y})`}
            textAnchor="start"
            dy={-4}
            fill="#0E8C6B"
            fontSize={11}
            fontWeight={700}
        >
            {value}
        </text>
    )
}

// Truncate long target names so labels don't overflow the chart edge.
export const truncate = (name, max = 18) => {
    if (!name) return ''
    return name.length > max ? name.slice(0, max - 1) + '…' : name
}

/**
 * The plotted day behind a click on the chart.
 *
 * Recharts reports a click on the chart rather than on a dot, handing back
 * whichever row is active. Reading it is the whole of the wiring that lets a
 * supervisor open a point and correct what is behind it (Dena, 22 Sept 2026),
 * so it is pulled out here where it can be tested without a browser.
 *
 * Returns null for a click that landed on no data, which is most of the chart.
 */
export function pointFromChartClick(state) {
    const row = state?.activePayload?.[0]?.payload
    return row?.rawDate ? row : null
}

/**
 * Which day format a set of rows is labelled with.
 *
 * Shared by the chart rows and the phase change lines. A line is positioned by
 * matching its label against a category, so the moment the two decide the year
 * question differently the line matches nothing and silently stops drawing,
 * taking its break in the data path with it.
 */
export function dayFormatFor(rows) {
    const years = new Set((rows || []).map((s) => s.date?.slice(0, 4)).filter(Boolean))
    return years.size > 1 ? 'MMM d, yy' : 'MMM d'
}

/**
 * Turn an analytics response into chart rows.
 *
 * Dates are parsed at noon so a timezone offset can never shift a session onto
 * the previous or next day.
 */
export function buildChartData(analytics) {
    const rows = analytics?.sessions || []

    // Grouped per session, a day with three sessions produces three points. The
    // X axis is categorical, so they would collide on one label and two of them
    // would be unreadable. The time tells them apart, and is added only where a
    // date actually carries more than one, so the day view is untouched
    // (Dena, 22 Sept 2026).
    const perDate = rows.reduce((counts, s) => {
        counts[s.date] = (counts[s.date] || 0) + 1
        return counts
    }, {})

    // The year is shown only when the data spans more than one.
    //
    // Dena (BCBA, Cor Behavioral), 11 Nov 2026: "when we click view all time
    // graph it only shows 3-6 data points. When we view the last 30 days we see
    // 20 or so data points." The label carried no year, and the X axis is
    // categorical, so a session on 5 November 2025 and one on 5 November 2026
    // became the same category and sat on the same position with one hidden
    // behind the other. Nothing was missing from the data; the chart could not
    // tell the days apart. An all time view has spanned twelve months since
    // November 2026, so by then every date had a twin.
    //
    // Added only when it is needed, because a year on every label clutters the
    // axis of the thirty day view that most readers use.
    const dayFormat = dayFormatFor(rows)

    return rows.map(session => ({
        date: format(parseISO(session.date + 'T12:00:00'), dayFormat)
            + (perDate[session.date] > 1 && session.session_time ? ` ${session.session_time}` : ''),
        // Kept alongside the display label so phase lines can be positioned by
        // real date rather than by matching formatted text.
        rawDate: session.date,
        // Empty rather than zero where a day holds no figure of that kind.
        //
        // A zero on a graph is a clinical statement: the behaviour did not
        // occur, the learner scored nothing. A day recorded by another method
        // has made no such statement, and drawing it at the axis put words in
        // a clinician's mouth and dragged the line down to meet them
        // (Dena, 16 Nov 2026). Recharts leaves a null undrawn, which is the
        // honest picture: that day is not on this view.
        accuracy: session.accuracy ?? null,
        frequency: session.frequency_count ?? null,
        duration: session.total_duration_seconds != null
            ? Math.round(session.total_duration_seconds / 60)
            : null,
        interval: session.interval_percentage ?? null,
        latency: session.latency_average_seconds ?? null,
        // Whole-day session time, already combined across every therapist who
        // worked with the learner that day.
        sessionMinutes: session.session_minutes ?? null,
        rate: responsesPerHour(session.frequency_count, session.session_minutes),
        // Typed in for a past session rather than collected. Drawn differently
        // below so a reader can tell measured data from an entered figure.
        isSummary: !!session.is_summary,
    }))
}

/**
 * How many of a program's days each view is able to draw.
 *
 * A program is supposed to hold one kind of measurement, and most do. But
 * interval recording and latency are configured on the TARGET, so a frequency
 * program whose targets are partial interval holds its days in two systems at
 * once, and so does any program whose targets were switched to a new method
 * part way through. Both are ordinary in a clinic.
 *
 * Counting them is what lets the page say out loud that a view is not showing
 * everything, instead of leaving a reader to notice the gap on the axis.
 */
export function measurementMix(analytics) {
    const rows = analytics?.sessions || []
    const interval = rows.filter((s) => s.interval_percentage != null).length
    const latency = rows.filter((s) => s.latency_average_seconds != null).length
    const other = rows.filter(
        (s) => s.interval_percentage == null && s.latency_average_seconds == null
    ).length

    return { interval, latency, other, total: rows.length }
}

/**
 * Which view the chart draws.
 *
 * Dena (BCBA, Cor Behavioral), 16 Nov 2026: a behaviour reduction program with
 * eight sessions in thirty days drew six dots. Two dates sat on the axis with
 * nothing on them, because the chart returned the interval view as soon as one
 * day carried an interval figure, and the days recorded as counts had no way of
 * being seen at all. The branch was an early return, so even the Count control
 * on the page above it could not reach them. She reads these graphs for
 * insurance, where a session that is not on the page did not happen.
 *
 * Interval and latency still win by default, so no graph in use moves on its
 * own. What is new is that a reader can ask for the program's own view and find
 * the rest of the sessions there. A request the data cannot fill is ignored
 * rather than honoured into an empty chart.
 */
export function chooseView(analytics, requested = 'auto') {
    const mix = measurementMix(analytics)

    if (requested === 'program') return 'program'
    if (requested === 'interval' && mix.interval) return 'interval'
    if (requested === 'latency' && mix.latency) return 'latency'

    if (mix.interval) return 'interval'
    if (mix.latency) return 'latency'
    return 'program'
}

/**
 * How many of a program's sessions the view being drawn cannot show.
 *
 * Printed above the chart wherever one appears, because a graph that is not
 * showing everything has to say so. Dr Joe (16 Nov 2026): "Some of the
 * graphing issues are causing issues for data submission." These go to
 * insurers, so a quiet gap on the axis is not a display detail.
 */
export function sessionsNotOnView(analytics, requested = 'auto') {
    const mix = measurementMix(analytics)
    const view = chooseView(analytics, requested)
    const drawn = view === 'interval' ? mix.interval : view === 'latency' ? mix.latency : mix.other

    return { hidden: mix.total - drawn, total: mix.total, view }
}

/**
 * Point marker that distinguishes an entered figure from a measured one.
 *
 * A typed percentage has no trials behind it, so it is drawn hollow. Filling
 * it identically would let a graph imply precision that was never recorded.
 */
export const dataPointDot = (color) => (props) => {
    const { cx, cy, payload, key } = props
    if (cx == null || cy == null) return null
    return payload?.isSummary
        ? <circle key={key} cx={cx} cy={cy} r={5} fill="#FFFFFF" stroke={color} strokeWidth={2} strokeDasharray="2 1.5" />
        : <circle key={key} cx={cx} cy={cy} r={4} fill={color} />
}

/**
 * Phase change markers, labelled with the date so the X axis need not be read.
 *
 * Derived from when each target mastered, so there is no row behind one to
 * edit: the line reflects a fact, and moving it would mean moving the fact.
 * What a reader can do is decline them (Dena, 22 Sept 2026), which is the same
 * thing she asked for about the mastery criteria lines in August and got. With
 * them off, the phase lines she places herself carry her own dates and wording.
 *
 * On by default, or every graph already in use would change.
 */
export function buildPhaseChanges(analytics, { show = true } = {}) {
    if (!show) return []

    const dayFormat = dayFormatFor(analytics?.sessions)

    return (analytics?.phase_changes || []).map(pc => {
        const dateLabel = format(parseISO(pc.date + 'T12:00:00'), dayFormat)
        const transition = pc.to_target
            ? `${truncate(pc.from_target)} → ${truncate(pc.to_target)}`
            : `${truncate(pc.from_target)} mastered`
        // A mastery line sits on the OLD target's last session, so it closes
        // its day. A clinician line opens its day: resolvePhaseLines snaps it
        // to the first session of the new phase. The path splitter needs to
        // know which kind it is holding, because the dot on the boundary day
        // belongs to opposite sides (Dena, 29 Nov 2026: the mastered target's
        // final point was being read as the new target's first).
        return { ...pc, dateLabel, breakAfter: true, chartLabel: `✓ ${dateLabel} · ${transition}` }
    })
}

/**
 * Position clinician-placed phase lines onto the chart's date categories.
 *
 * The X axis is categorical: a line can only be drawn on a date that has a
 * session. A phase change rarely falls exactly on one, so each line is snapped
 * to the first session on or after the date the clinician chose. That is also
 * the clinically correct place for it, since the new phase begins at that
 * session.
 *
 * A line dated after every session is not drawn. It used to fall back to the
 * last session, which Dr Joe reported (1 Sept 2026) as the vertical line
 * shifting the percentages: putting the boundary on the final session says that
 * session belongs to the new phase, so phaseSeries split its value onto a line
 * of its own. And "the last session" is simply whatever was entered most
 * recently, so every session added dragged the boundary along and the split
 * moved again. Until data is collected under the new phase there is nowhere
 * honest to put the line, and the moment there is, it appears by itself.
 *
 * Lines are dropped entirely when there is nothing to plot them against.
 */
export function resolvePhaseLines(phaseLines, chartData) {
    if (!phaseLines?.length || !chartData?.length) return []

    return phaseLines.flatMap(line => {
        const at = chartData.find(row => row.rawDate >= line.date)
        if (!at) return []
        return [{ id: line.id, title: line.title, notes: line.notes, dateLabel: at.date }]
    })
}

/**
 * The lines a data path must not be drawn across.
 *
 * Dena (BCBA, Cor Behavioral), 28 Oct 2026:
 *   "Data points are still connecting across phase change lines. When a phase
 *    change line exists, the dots should not connect across those changes."
 *
 * SPEC CHANGED. August's version split the path only at lines a clinician had
 * placed, reasoning that a mastery marker records a target transition rather
 * than a change of condition. Dena is the clinical authority and has now said
 * twice that the distinction does not matter to a reader: a line on the chart
 * says the conditions either side are not one continuous series, whichever kind
 * of line drew it. Hers is also the simpler rule.
 *
 * Stated as "whatever is drawn breaks the path", so a reader who has hidden the
 * automatic markers stops them breaking it as well. A gap with no visible line
 * beside it would be unreadable.
 */
export function linesBreakingThePath(clinicianLines, phaseChanges) {
    return [...(clinicianLines || []), ...(phaseChanges || [])]
}

const TOOLTIP_STYLE = {
    backgroundColor: '#FFFFFF',
    border: '1px solid #E5E7EB',
    borderRadius: '12px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
}

const AXIS = { stroke: '#9CA3AF', fontSize: 12, tickLine: false, axisLine: false }
const MARGIN = { top: 36, right: 80, left: 0, bottom: 0 }

export default function ProgramChart({
    program,
    analytics,
    frequencyMode = 'count',
    showMasteryLines = false,
    showPhaseChanges = true,
    emptyAction = null,
    onPointClick = null,
    measurementView = 'auto',
}) {
    const chartData = buildChartData(analytics)
    // Left undefined when nobody is listening, so the all-graphs page keeps a
    // chart that is purely something to read.
    const handleChartClick = onPointClick
        ? (state) => {
            const row = pointFromChartClick(state)
            if (row) onPointClick(row)
        }
        : undefined
    const phaseChanges = buildPhaseChanges(analytics, { show: showPhaseChanges })
    const clinicianLines = resolvePhaseLines(analytics?.phase_lines, chartData)
    const targets = analytics?.targets || []

    const view = chooseView(analytics, measurementView)

    // Namespaced so several charts on one page keep their own fills.
    const gid = (name) => `${name}-${program?.id ?? 'x'}`

    // Where a phase line is drawn. The visible axis is categorical, and a
    // category line can only sit ON a day, which put the mastery line on top
    // of the mastered target's final dot (Dena, 29 Nov 2026: the line belongs
    // BETWEEN the last point of the mastered target and the first of the
    // next). A point scale spaces N categories evenly from edge to edge,
    // which is exactly how a linear axis over 0..N-1 spaces its values, so a
    // hidden numeric axis lets a line sit at halfway positions while the
    // visible axis and every dot stay untouched.
    const labelIndex = (label) => chartData.findIndex((row) => row.date === label)
    const betweenAxis = () => (
        <XAxis xAxisId="between" type="number"
            domain={[0, Math.max(chartData.length - 1, 1)]} hide />
    )

    // Clinician-placed phase changes. Drawn the way ABA graphs are drawn and
    // the way the clinical team's own example showed: a solid vertical rule
    // with the phase named horizontally above it, rather than the rotated
    // label used for the mastery-derived markers.
    const clinicianPhaseLines = () => clinicianLines.map((line) => {
        // Snapped to the first day of the new phase, so the line is drawn in
        // the gap just before that dot. A label that matches no plotted day
        // falls back to the category axis, where extendDomain still shows it
        // at the edge rather than losing it.
        const at = labelIndex(line.dateLabel)
        const placed = at >= 0
            ? { xAxisId: 'between', x: Math.max(at - 0.5, 0) }
            : { x: line.dateLabel, ifOverflow: 'extendDomain' }
        return (
            <ReferenceLine
                key={`pl-${line.id}`}
                {...placed}
                stroke="#334155"
                strokeWidth={1.5}
                label={{
                    value: line.title,
                    position: 'top',
                    fontSize: 11,
                    fontWeight: 700,
                    fill: '#334155',
                }}
            />
        )
    })

    // Single-subject design convention: a data path is never drawn across a
    // phase change line. Joining the points would imply the two conditions form
    // one continuous series, which is the opposite of what the line says.
    // Every line that is drawn breaks it, mastery markers included: see
    // linesBreakingThePath for why that changed (Dena, 28 Oct 2026).
    const seriesFor = (dataKey) => phaseSeries(
        chartData,
        linesBreakingThePath(clinicianLines, phaseChanges),
        dataKey
    )

    const phaseLines = (strokeWidth = 2, extend = false) => phaseChanges.map((pc, idx) => {
        // The mastery date is the OLD target's last session, so the line goes
        // in the gap just after that dot. On the chart's final day there is no
        // gap, and the line stays on the day as before.
        const at = labelIndex(pc.dateLabel)
        const placed = at >= 0
            ? { xAxisId: 'between', x: Math.min(at + 0.5, chartData.length - 1) }
            : { x: pc.dateLabel, ...(extend ? { ifOverflow: 'extendDomain' } : {}) }
        return (
            <ReferenceLine
                key={`pc-${idx}`}
                {...placed}
                stroke="#10B981"
                strokeDasharray="6 3"
                strokeWidth={strokeWidth}
                label={phaseChangeLabel(pc.chartLabel)}
            />
        )
    })

    // Mastery criteria, drawn as a horizontal rule across the chart at each
    // target's threshold. Off by default: Dena reported them as unexplained
    // orange lines that read like phase markers and asked for them gone
    // (20 Aug 2026). Kept behind a toggle rather than deleted, because a
    // threshold that silently disappears is worse than one that confuses, and
    // other supervisors do read them off the graph.
    const targetLines = (position = 'insideTopLeft') => (!showMasteryLines ? [] : targets.map((target) => (
        <ReferenceLine
            key={target.id}
            y={target.mastery_threshold}
            stroke={target.status === 'mastered' ? '#10B981' : '#F59E0B'}
            strokeDasharray={target.status === 'mastered' ? '4 4' : '8 4'}
            strokeWidth={2}
            label={{
                value: `${truncate(target.name)} (${target.mastery_threshold}%)`,
                position,
                fontSize: 11,
                fill: target.status === 'mastered' ? '#10B981' : '#F59E0B',
                fontWeight: 600,
            }}
        />
    )))

    if (chartData.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16">
                <div className="w-16 h-16 rounded-full bg-[#E0F4F7] flex items-center justify-center mb-4">
                    <TrendingUp size={36} className="text-[#159DB3]" />
                </div>
                <h3 className="font-heading text-lg font-semibold text-gray-800 mb-2">No Session Data Yet</h3>
                <p className="text-gray-500 mb-4 max-w-md text-center">
                    Start collecting data for this program to see progress over time.
                </p>
                {emptyAction}
            </div>
        )
    }

    // Interval recording: % present over time (0-100% axis, like accuracy)
    if (view === 'interval') {
        const intervalSeries = seriesFor('interval')
        return (
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart onClick={handleChartClick} data={intervalSeries.rows} margin={MARGIN}>
                    <defs>
                        <linearGradient id={gid('colorInterval')} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#159DB3" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#159DB3" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="date" {...AXIS} />
                    {betweenAxis()}
                    <YAxis domain={PERCENT_DOMAIN} {...AXIS} tickFormatter={(v) => `${v}%`} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [`${value}%`, '% Interval']} />
                    {targetLines()}
                    {phaseLines()}
                    {clinicianPhaseLines()}
                    {intervalSeries.keys.map((key) => (
                        <Area key={key} type="monotone" dataKey={key} stroke="#159DB3" strokeWidth={3}
                            fill={`url(#${gid('colorInterval')})`} dot={{ fill: '#159DB3', r: 4 }}
                            activeDot={{ r: 6 }} connectNulls />
                    ))}
                </AreaChart>
            </ResponsiveContainer>
        )
    }

    // Latency: seconds to onset
    if (view === 'latency') {
        const latencySeries = seriesFor('latency')
        return (
            <ResponsiveContainer width="100%" height="100%">
                <LineChart onClick={handleChartClick} data={latencySeries.rows} margin={MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="date" {...AXIS} />
                    {betweenAxis()}
                    <YAxis domain={countAxisDomain(chartData.map(d => d.latency))} {...AXIS} tickFormatter={(v) => `${v}s`} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [`${value}s`, 'Avg latency']} />
                    {phaseLines()}
                    {clinicianPhaseLines()}
                    {latencySeries.keys.map((key) => (
                        <Line key={key} type="monotone" dataKey={key} stroke="#8B5CF6" strokeWidth={3}
                            dot={{ fill: '#8B5CF6', r: 4 }} activeDot={{ r: 6 }} connectNulls />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        )
    }

    // Frequency: raw count, or responses per hour
    if (program?.data_type === 'frequency') {
        const showingRate = frequencyMode === 'rate'
        const freqSeries = seriesFor(showingRate ? 'rate' : 'frequency')
        return (
            <ResponsiveContainer width="100%" height="100%">
                <LineChart onClick={handleChartClick} data={freqSeries.rows} margin={MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="date" {...AXIS} />
                    {betweenAxis()}
                    <YAxis
                        domain={countAxisDomain(chartData.map(d => showingRate ? d.rate : d.frequency))}
                        {...AXIS}
                        tickFormatter={showingRate ? (v) => `${v}/hr` : undefined}
                    />
                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value, name, entry) => (
                            showingRate
                                ? [formatRate(value), `Rate over ${entry?.payload?.sessionMinutes ?? 0} min`]
                                : [value, 'Count']
                        )}
                    />
                    {phaseLines(2.5, true)}
                    {clinicianPhaseLines()}
                    {freqSeries.keys.map((key) => (
                        <Line key={key} type="monotone" dataKey={key}
                            stroke="#159DB3" strokeWidth={3} dot={{ fill: '#159DB3', r: 4 }}
                            activeDot={{ r: 6 }} connectNulls={false} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        )
    }

    // Duration: minutes per day
    if (program?.data_type === 'duration') {
        const durationSeries = seriesFor('duration')
        return (
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart onClick={handleChartClick} data={durationSeries.rows} margin={MARGIN}>
                    <defs>
                        <linearGradient id={gid('colorDuration')} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="date" {...AXIS} />
                    {betweenAxis()}
                    <YAxis domain={countAxisDomain(chartData.map(d => d.duration))} {...AXIS} tickFormatter={(v) => `${v}m`} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [`${value} min`, 'Duration']} />
                    {phaseLines(2.5, true)}
                    {clinicianPhaseLines()}
                    {durationSeries.keys.map((key) => (
                        <Area key={key} type="monotone" dataKey={key} stroke="#8B5CF6" strokeWidth={3}
                            fill={`url(#${gid('colorDuration')})`} dot={{ fill: '#8B5CF6', r: 4 }} />
                    ))}
                </AreaChart>
            </ResponsiveContainer>
        )
    }

    // Task analysis: % of steps completed independently
    if (program?.data_type === 'task_analysis') {
        const taSeries = seriesFor('accuracy')
        return (
            <ResponsiveContainer width="100%" height="100%">
                <LineChart onClick={handleChartClick} data={taSeries.rows} margin={MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="date" {...AXIS} />
                    {betweenAxis()}
                    <YAxis domain={PERCENT_DOMAIN} {...AXIS} tickFormatter={(v) => `${v}%`} />
                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value, name, entry) => [
                            `${value}%`,
                            entry?.payload?.isSummary ? 'Independent Steps (entered)' : 'Independent Steps',
                        ]}
                    />
                    {targetLines('right')}
                    {phaseLines()}
                    {clinicianPhaseLines()}
                    {taSeries.keys.map((key) => (
                        <Line key={key} type="monotone" dataKey={key} stroke="#10B981" strokeWidth={3}
                            dot={dataPointDot('#10B981')} activeDot={{ r: 6 }} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        )
    }

    // Default: trial-based accuracy
    const accuracySeries = seriesFor('accuracy')
    return (
        <ResponsiveContainer width="100%" height="100%">
            <AreaChart onClick={handleChartClick} data={accuracySeries.rows} margin={MARGIN}>
                <defs>
                    <linearGradient id={gid('colorAccuracy')} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#159DB3" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#159DB3" stopOpacity={0} />
                    </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis dataKey="date" {...AXIS} />
                    {betweenAxis()}
                <YAxis domain={PERCENT_DOMAIN} {...AXIS} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value, name, entry) => [
                        `${value}%`,
                        entry?.payload?.isSummary ? 'Accuracy (entered)' : 'Accuracy',
                    ]}
                />
                {targetLines()}
                {phaseLines()}
                    {clinicianPhaseLines()}
                {accuracySeries.keys.map((key) => (
                    <Area key={key} type="monotone" dataKey={key} stroke="#159DB3" strokeWidth={3}
                        fill={`url(#${gid('colorAccuracy')})`} dot={dataPointDot('#159DB3')}
                        activeDot={{ r: 6, fill: '#159DB3', stroke: '#fff', strokeWidth: 2 }} />
                ))}
            </AreaChart>
        </ResponsiveContainer>
    )
}
