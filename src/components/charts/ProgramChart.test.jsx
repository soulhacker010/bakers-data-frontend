import { describe, it, expect, vi } from 'vitest'
import { cloneElement } from 'react'
import { render } from '@testing-library/react'

// jsdom performs no layout, so ResponsiveContainer measures 0x0 and renders
// nothing at all. Give the chart a real size so the SVG is actually produced,
// otherwise assertions about its contents pass without testing anything.
vi.mock('recharts', async (importOriginal) => {
    const actual = await importOriginal()
    return {
        ...actual,
        ResponsiveContainer: ({ children }) => cloneElement(children, { width: 600, height: 300 }),
    }
})

import ProgramChart, { buildChartData, buildPhaseChanges, resolvePhaseLines, truncate, pointFromChartClick, linesBreakingThePath, measurementMix, chooseView, sessionsNotOnView } from './ProgramChart'

const analytics = {
    sessions: [
        { date: '2026-08-05', accuracy: 80, frequency_count: 12, session_minutes: 60 },
        { date: '2026-08-06', accuracy: 90, frequency_count: 6, session_minutes: null },
    ],
    targets: [],
    phase_changes: [],
}

describe('buildChartData', () => {
    it('maps each day onto a chart row', () => {
        const rows = buildChartData(analytics)
        expect(rows).toHaveLength(2)
        expect(rows[0].date).toBe('Aug 5')
        expect(rows[0].accuracy).toBe(80)
        expect(rows[0].frequency).toBe(12)
    })

    it('derives an hourly rate from the day session time', () => {
        // 12 responses across 60 recorded minutes reads back as 12 per hour.
        const rows = buildChartData(analytics)
        expect(rows[0].rate).toBe(12)
    })

    it('leaves the rate null when the day has no session time', () => {
        // The line skips that point rather than drawing a misleading zero.
        expect(buildChartData(analytics)[1].rate).toBeNull()
    })

    it('converts duration seconds to whole minutes', () => {
        const rows = buildChartData({ sessions: [{ date: '2026-08-05', total_duration_seconds: 150 }] })
        expect(rows[0].duration).toBe(3)
    })

    it('returns an empty list when there is nothing to chart', () => {
        expect(buildChartData(null)).toEqual([])
        expect(buildChartData({})).toEqual([])
    })

    it('parses dates at midday so a timezone offset cannot shift the day', () => {
        // Parsed at 00:00 a negative UTC offset would render this as Aug 4.
        expect(buildChartData({ sessions: [{ date: '2026-08-05' }] })[0].date).toBe('Aug 5')
    })
})

describe('buildPhaseChanges', () => {
    it('labels a transition with its date and both targets', () => {
        const [pc] = buildPhaseChanges({
            phase_changes: [{ date: '2026-08-05', from_target: 'Sitting', to_target: 'Standing' }],
        })
        expect(pc.dateLabel).toBe('Aug 5')
        expect(pc.chartLabel).toContain('Sitting')
        expect(pc.chartLabel).toContain('Standing')
    })

    it('reads as mastered when nothing follows it', () => {
        const [pc] = buildPhaseChanges({
            phase_changes: [{ date: '2026-08-05', from_target: 'Sitting' }],
        })
        expect(pc.chartLabel).toContain('mastered')
    })

    it('returns an empty list when there are none', () => {
        expect(buildPhaseChanges(null)).toEqual([])
    })
})

describe('resolvePhaseLines', () => {
    const rows = [
        { rawDate: '2026-08-03', date: 'Aug 3' },
        { rawDate: '2026-08-05', date: 'Aug 5' },
        { rawDate: '2026-08-09', date: 'Aug 9' },
    ]

    it('sits on the session date when the phase change falls on one', () => {
        const [line] = resolvePhaseLines([{ id: 1, title: 'FCT', date: '2026-08-05' }], rows)
        expect(line.dateLabel).toBe('Aug 5')
    })

    it('snaps to the first session after the phase change', () => {
        // The X axis is categorical, so a line can only be drawn where a
        // session exists. The first session of the new phase is also where a
        // clinician would expect the line.
        const [line] = resolvePhaseLines([{ id: 1, title: 'FCT', date: '2026-08-06' }], rows)
        expect(line.dateLabel).toBe('Aug 9')
    })

    // SPEC CHANGED 1 Sept 2026. This used to fall back to the last session,
    // which is what Dr Joe reported as "vertical graph line keeps shifting the
    // percentages based on data". Drawing a phase change on the last session
    // says that session belongs to the new phase, so phaseSeries split it off
    // and its percentage moved to a line of its own. Worse, "the last session"
    // is whatever was entered most recently, so every new session dragged the
    // boundary along with it and the split moved again.
    it('is not drawn at all when dated after every session', () => {
        // Nothing has been collected under the new phase yet, so there is
        // nowhere honest to put it.
        expect(resolvePhaseLines([{ id: 1, title: 'FCT', date: '2026-09-01' }], rows)).toEqual([])
    })

    it('stops the boundary wandering as sessions are added', () => {
        const line = [{ id: 1, title: 'FCT', date: '2026-09-01' }]
        const later = [...rows, { rawDate: '2026-08-11', date: 'Aug 11' }]

        expect(resolvePhaseLines(line, rows)).toEqual(resolvePhaseLines(line, later))
    })

    it('still draws a line the data has caught up with', () => {
        const line = [{ id: 1, title: 'FCT', date: '2026-08-10' }]

        expect(resolvePhaseLines(line, rows)).toEqual([])
        const [drawn] = resolvePhaseLines(line, [...rows, { rawDate: '2026-08-11', date: 'Aug 11' }])
        expect(drawn.dateLabel).toBe('Aug 11')
    })

    it('sits on the first session when dated before every one', () => {
        const [line] = resolvePhaseLines([{ id: 1, title: 'Baseline', date: '2026-07-01' }], rows)
        expect(line.dateLabel).toBe('Aug 3')
    })

    it('handles a reversal design with several lines', () => {
        const lines = resolvePhaseLines([
            { id: 1, title: 'Baseline', date: '2026-08-03' },
            { id: 2, title: 'FCT', date: '2026-08-05' },
            { id: 3, title: 'Baseline', date: '2026-08-09' },
        ], rows)
        expect(lines.map(l => l.title)).toEqual(['Baseline', 'FCT', 'Baseline'])
        expect(lines.map(l => l.dateLabel)).toEqual(['Aug 3', 'Aug 5', 'Aug 9'])
    })

    it('draws nothing when there is no data to plot against', () => {
        expect(resolvePhaseLines([{ id: 1, title: 'FCT', date: '2026-08-05' }], [])).toEqual([])
        expect(resolvePhaseLines(null, rows)).toEqual([])
        expect(resolvePhaseLines([], rows)).toEqual([])
    })
})

describe('truncate', () => {
    it('shortens a long target name', () => {
        expect(truncate('A really long target name here')).toHaveLength(18)
    })

    it('leaves a short name alone', () => {
        expect(truncate('Sitting')).toBe('Sitting')
    })

    it('handles a missing name', () => {
        expect(truncate(null)).toBe('')
    })
})

describe('ProgramChart gradient ids', () => {
    it('namespaces gradients per program so several charts can share a page', () => {
        // Fixed ids would collide: every chart on the page would pick up
        // whichever definition rendered first.
        const { container } = render(
            <div>
                <ProgramChart program={{ id: 1, data_type: 'trial' }} analytics={analytics} />
                <ProgramChart program={{ id: 2, data_type: 'trial' }} analytics={analytics} />
            </div>
        )
        const ids = [...container.querySelectorAll('linearGradient')].map(el => el.id)
        // Assert the count first, otherwise "all unique" would hold vacuously
        // if nothing rendered at all.
        expect(ids).toHaveLength(2)
        expect(new Set(ids).size).toBe(2)
        // Rendering two full charts is heavier than the default 5s allows on a
        // loaded machine. The assertion is unchanged; only the patience is.
    }, 20000)

    it('leaves the mastery criteria off the chart by default', () => {
        // Dena, 20 Aug 2026: "confused as to what the horizontal orange lines
        // that remain on graphs - can this be removed off each (taking off
        // mastery criteria from graph)".
        const { container } = render(
            <ProgramChart
                program={{ id: 1, data_type: 'trial' }}
                analytics={{ ...analytics, targets: [{ id: 3, name: 'Sitting', mastery_threshold: 80, status: 'active' }] }}
            />
        )
        expect(container.textContent).not.toContain('Sitting (80%)')
    }, 20000)

    it('draws the mastery criteria when a supervisor asks for them', () => {
        // Kept rather than deleted: a threshold that silently vanishes is worse
        // than one that is confusing, and other supervisors read them.
        const { container } = render(
            <ProgramChart
                program={{ id: 1, data_type: 'trial' }}
                analytics={{ ...analytics, targets: [{ id: 3, name: 'Sitting', mastery_threshold: 80, status: 'active' }] }}
                showMasteryLines
            />
        )
        expect(container.textContent).toContain('Sitting (80%)')
    }, 20000)

    it('draws one continuous path when no phase line is placed', () => {
        const { container } = render(
            <ProgramChart program={{ id: 1, data_type: 'trial' }} analytics={analytics} />
        )
        expect(container.querySelectorAll('.recharts-area-curve')).toHaveLength(1)
    }, 20000)

    it('breaks the data path either side of a phase change line', () => {
        // Single-subject design convention, and Dena's request of 20 Aug 2026:
        // the path is never drawn across a phase change.
        const { container } = render(
            <ProgramChart
                program={{ id: 1, data_type: 'trial' }}
                analytics={{ ...analytics, phase_lines: [{ id: 1, title: 'FCT', date: '2026-08-06' }] }}
            />
        )
        expect(container.querySelectorAll('.recharts-area-curve')).toHaveLength(2)
    }, 20000)

    it('shows an empty state rather than an axis when there is no data', () => {
        const { getByText } = render(
            <ProgramChart program={{ id: 1, data_type: 'trial' }} analytics={{ sessions: [] }} />
        )
        expect(getByText('No Session Data Yet')).toBeTruthy()
    })
})

describe('pointFromChartClick', () => {
    // Recharts reports a click on the chart rather than on a dot, handing back
    // whichever row is active. This is the whole of the wiring that lets a
    // supervisor open a point and correct what is behind it (Dena, 22 Sept 2026).
    const row = { rawDate: '2026-09-18', date: 'Sep 18', accuracy: 60 }

    it('finds the day behind an active point', () => {
        expect(pointFromChartClick({ activePayload: [{ payload: row }] })).toBe(row)
    })

    it('ignores a click that landed on no data, which is most of the chart', () => {
        expect(pointFromChartClick({})).toBeNull()
        expect(pointFromChartClick(null)).toBeNull()
        expect(pointFromChartClick({ activePayload: [] })).toBeNull()
    })

    it('ignores a row carrying no date, which nothing could be opened from', () => {
        expect(pointFromChartClick({ activePayload: [{ payload: { accuracy: 60 } }] })).toBeNull()
    })
})

describe('buildPhaseChanges, and being able to turn the automatic markers off', () => {
    /**
     * Dena (BCBA, Cor Behavioral), 22 Sept 2026:
     *   "Changing or modifying the program phase change lines (green vertical
     *    lines automatically placed to label a new target)"
     *
     * These markers are derived from when a target mastered, so there is no row
     * to edit: the line is a reflection of a fact, and moving it would mean
     * moving the fact. What was missing is the ability to decline them, which
     * is the same thing she asked for about the mastery criteria lines on
     * 20 Aug and got. With them off, the phase lines she places herself carry
     * her own dates and her own wording.
     */
    const analytics = {
        phase_changes: [
            { date: '2026-08-05', from_target: 'Dog', to_target: 'Cat', type: 'mastered' },
        ],
    }

    it('builds a marker for each mastered target', () => {
        expect(buildPhaseChanges(analytics)).toHaveLength(1)
    })

    it('builds none when the reader has turned them off', () => {
        expect(buildPhaseChanges(analytics, { show: false })).toEqual([])
    })

    it('still builds them when nothing was said either way', () => {
        // The default has to stay as it was, or every existing graph changes.
        expect(buildPhaseChanges(analytics, {})).toHaveLength(1)
    })
})

describe('buildChartData, when two points share a date', () => {
    /**
     * Dena (BCBA), 22 Sept 2026, on data "primarily from September 18th".
     *
     * Grouped per session, a day with three sessions produces three points. The
     * X axis is categorical, so they would collide on one label and two of them
     * would be unreadable. The time tells them apart, and is only shown where
     * it is needed.
     */
    const rows = (sessions) => ({ sessions })

    it('leaves a single session on a date labelled by the date alone', () => {
        const data = buildChartData(rows([
            { date: '2026-09-18', session_id: 1, session_time: '09:00', accuracy: 60 },
        ]))

        expect(data[0].date).toBe('Sep 18')
    })

    it('adds the time when a date carries more than one session', () => {
        const data = buildChartData(rows([
            { date: '2026-09-18', session_id: 1, session_time: '09:00', accuracy: 60 },
            { date: '2026-09-18', session_id: 2, session_time: '13:00', accuracy: 80 },
        ]))

        expect(data.map(d => d.date)).toEqual(['Sep 18 09:00', 'Sep 18 13:00'])
    })

    it('keeps the real date for phase lines to be placed against', () => {
        const data = buildChartData(rows([
            { date: '2026-09-18', session_id: 1, session_time: '09:00', accuracy: 60 },
            { date: '2026-09-18', session_id: 2, session_time: '13:00', accuracy: 80 },
        ]))

        expect(data.every(d => d.rawDate === '2026-09-18')).toBe(true)
    })

    it('is unaffected when the day view sends no times at all', () => {
        const data = buildChartData(rows([
            { date: '2026-09-18', session_id: 1, accuracy: 60 },
        ]))

        expect(data[0].date).toBe('Sep 18')
    })
})

describe('linesBreakingThePath', () => {
    /**
     * Dena (BCBA), 28 Oct 2026: "When a phase change line exists, the dots
     * should not connect across those changes."
     *
     * phaseSeries was always willing to break at any line it was handed. What
     * was wrong is what this chart handed it: clinician-placed lines only. The
     * green mastery markers were deliberately left out in August, which is the
     * decision Dena has now overruled.
     */
    const clinician = [{ id: 1, title: 'FCT', dateLabel: 'Aug 5' }]
    const mastery = [{ dateLabel: 'Aug 9', chartLabel: '✓ Aug 9 · Dog mastered' }]

    it('breaks at a clinician line, as it always did', () => {
        expect(linesBreakingThePath(clinician, [])).toHaveLength(1)
    })

    it('breaks at a mastery marker too, which is the fix', () => {
        expect(linesBreakingThePath([], mastery)).toHaveLength(1)
    })

    it('breaks at both kinds together', () => {
        expect(linesBreakingThePath(clinician, mastery).map(l => l.dateLabel))
            .toEqual(['Aug 5', 'Aug 9'])
    })

    it('does not break at a marker the reader has hidden', () => {
        // buildPhaseChanges returns nothing when the toggle is off, and a gap
        // with no visible line beside it would be unreadable.
        expect(linesBreakingThePath(clinician, [])).toHaveLength(1)
    })

    it('copes with either list being missing', () => {
        expect(linesBreakingThePath(null, null)).toEqual([])
    })
})

describe('buildChartData, across more than a year', () => {
    /**
     * Dena (BCBA, Cor Behavioral), 11 Nov 2026:
     *   "when we click view all time graph it only shows 3-6 data points. When
     *    we view the last 30 days we see 20 or so data points. I need the 'all
     *    time' graph to reflect all data for purposes of insurance."
     *
     * The label carried no year. The X axis is categorical, so two sessions a
     * year apart on the same calendar day produced the same category and landed
     * on the same position, one hidden behind the other. Nothing was missing
     * from the data; the chart could not tell the days apart.
     *
     * Data Sirena has been collecting since November 2025, so an all time view
     * now spans more than twelve months and every date has a twin.
     */
    const rows = (dates) => ({ sessions: dates.map((d, i) => ({ date: d, session_id: i + 1, accuracy: 60 })) })

    it('tells apart the same day in different years', () => {
        const data = buildChartData(rows(['2025-11-05', '2026-11-05']))

        expect(data[0].date).not.toBe(data[1].date)
    })

    it('gives every day its own position across a year of data', () => {
        const dates = ['2025-11-05', '2025-12-05', '2026-01-05', '2026-11-05', '2026-11-06']
        const data = buildChartData(rows(dates))

        expect(new Set(data.map(d => d.date)).size).toBe(dates.length)
    })

    it('leaves a short range reading as it always did', () => {
        // Within one year nothing should gain a year and clutter the axis.
        const data = buildChartData(rows(['2026-10-07', '2026-10-08']))

        expect(data[0].date).toBe('Oct 7')
        expect(data[1].date).toBe('Oct 8')
    })

    it('keeps the real date for phase lines whatever the label says', () => {
        const data = buildChartData(rows(['2025-11-05', '2026-11-05']))

        expect(data.map(d => d.rawDate)).toEqual(['2025-11-05', '2026-11-05'])
    })
})

describe('a program whose days were recorded by more than one method', () => {
    /**
     * Dena (BCBA, Cor Behavioral), 16 Nov 2026, sending a screenshot of a
     * behaviour reduction program: eight sessions inside the last thirty days
     * and six dots on the graph. Two dates sat on the axis carrying nothing at
     * all, and the line glided straight over them.
     *
     * The program is a frequency program whose targets are every one of them
     * partial interval, so its days are held in two different measurement
     * systems. The chart returned the interval view the moment any day carried
     * an interval figure, and every day recorded as a count fell out of the
     * picture with nothing said about it. She reads these graphs for insurance,
     * where a session that is not on the page did not happen.
     */
    const mixed = {
        sessions: [
            { date: '2026-10-19', interval_percentage: 50 },
            { date: '2026-10-20', interval_percentage: 38 },
            { date: '2026-10-27', frequency_count: 4, session_minutes: 115 },
            { date: '2026-10-29', frequency_count: 6, session_minutes: 54 },
            { date: '2026-11-05', interval_percentage: 88 },
        ],
        targets: [],
        phase_changes: [],
    }

    it('counts the sessions the interval view cannot show', () => {
        expect(measurementMix(mixed)).toEqual({ interval: 3, latency: 0, other: 2, total: 5 })
    })

    it('has nothing to answer for when every day used the one method', () => {
        expect(measurementMix(analytics)).toEqual({ interval: 0, latency: 0, other: 2, total: 2 })
    })

    it('still opens on the interval view, so no graph already in use moves by itself', () => {
        expect(chooseView(mixed)).toBe('interval')
    })

    it('gives the interval view up when the reader asks for the other one', () => {
        expect(chooseView(mixed, 'program')).toBe('program')
    })

    it('ignores a request for a view the data cannot fill', () => {
        // A trial program has no interval days to show, so asking for them
        // must not leave a reader staring at an empty chart.
        expect(chooseView(analytics, 'interval')).toBe('program')
    })

    it('leaves a day that was never counted empty instead of scoring it zero', () => {
        // Drawn as zero, an interval day would claim the behaviour never
        // occurred, which is a clinical statement nobody made.
        const rows = buildChartData(mixed)
        expect(rows[0].frequency).toBeNull()
        expect(rows[2].frequency).toBe(4)
    })

    it('draws the counted days when the program view is asked for', () => {
        const { container } = render(
            <ProgramChart
                program={{ id: 1, data_type: 'frequency' }}
                analytics={mixed}
                measurementView="program"
            />
        )
        expect(container.querySelectorAll('.recharts-dot')).toHaveLength(2)
    }, 20000)
})

describe('sessionsNotOnView', () => {
    /**
     * The same count the progress page prints above the chart, pulled out so
     * the all graphs page can print it too. Dr Joe (16 Nov 2026) on why this
     * matters beyond the one page: "Some of the graphing issues are causing
     * issues for data submission." These graphs are read by insurers, and a
     * graph that is not showing everything has to say so wherever it appears.
     */
    const mixed = {
        sessions: [
            { date: '2026-10-19', interval_percentage: 50 },
            { date: '2026-10-27', frequency_count: 4 },
            { date: '2026-10-29', frequency_count: 6 },
        ],
    }

    it('counts what the view it would open on cannot draw', () => {
        expect(sessionsNotOnView(mixed)).toEqual({ hidden: 2, total: 3, view: 'interval' })
    })

    it('counts the other way round once the program view is asked for', () => {
        expect(sessionsNotOnView(mixed, 'program')).toEqual({ hidden: 1, total: 3, view: 'program' })
    })

    it('has nothing to report on an ordinary program', () => {
        expect(sessionsNotOnView(analytics)).toEqual({ hidden: 0, total: 2, view: 'program' })
    })

    it('says nothing about a program with no sessions at all', () => {
        expect(sessionsNotOnView({ sessions: [] })).toEqual({ hidden: 0, total: 0, view: 'program' })
    })
})

describe('where the automatic phase line falls, and which side owns the dot', () => {
    /**
     * Dena (BCBA, Cor Behavioral), 29 Nov 2026:
     *   "the data point on the phase change line is for the previous target and
     *    it's incorrectly putting it on the phase change line and not
     *    connecting it to the previous target so it looks as though its for
     *    the 'new' target. The phase change line should be between the last
     *    data point of the mastered target and the first data point of the
     *    next target"
     *
     * The mastery line sits on the mastery date, which is the OLD target's
     * last session. The path splitter had one rule for every line, written for
     * the clinician-placed kind, whose date is the first day of the NEW
     * phase. Applied to a mastery line it handed the old target's final dot
     * to the new target's segment, which on an insurance graph is a false
     * statement about where a phase began.
     */
    const fourDays = {
        sessions: [
            { date: '2026-10-01', frequency_count: 4 },
            { date: '2026-10-02', frequency_count: 6 },
            { date: '2026-10-03', frequency_count: 3 },
            { date: '2026-10-04', frequency_count: 5 },
        ],
        targets: [],
        phase_changes: [{ date: '2026-10-02', from_target: 'Set one', to_target: 'Set two' }],
    }

    const render4 = (analytics) => render(
        <ProgramChart program={{ id: 9, data_type: 'frequency' }} analytics={analytics} />
    )
    const dotsOf = (container) =>
        [...container.querySelectorAll('.recharts-dot')]
            .map((c) => Number(c.getAttribute('cx')))
            .sort((a, b) => a - b)
    const refLineX = (container) => {
        const line = container.querySelector('.recharts-reference-line line')
        return Number(line.getAttribute('x1'))
    }

    it('keeps the mastered target\'s last dot on the mastered target\'s side', () => {
        const { container } = render4(fourDays)
        // Each phase segment draws as its own line, and each line owns one
        // dots layer, so the layers say which side every dot landed on.
        const dotLayers = [...container.querySelectorAll('.recharts-line-dots')]
        expect(dotLayers).toHaveLength(2)
        const perSegment = dotLayers.map((g) => g.querySelectorAll('.recharts-line-dot').length)
        // Two days of the old target, two of the new. The 2 Oct dot mastered
        // the old target, so it belongs on the left of the line.
        expect(perSegment.sort().join(',')).toBe('2,2')
    }, 20000)

    it('draws the mastery line between the two phases, not on a dot', () => {
        const { container } = render4(fourDays)
        const dots = dotsOf(container)
        const x = refLineX(container)
        expect(x).toBeGreaterThan(dots[1])
        expect(x).toBeLessThan(dots[2])
    }, 20000)

    it('draws a clinician line between the phases as well', () => {
        const { container } = render4({
            ...fourDays,
            phase_changes: [],
            phase_lines: [{ id: 1, title: 'FCT', date: '2026-10-03' }],
        })
        const dots = dotsOf(container)
        const x = refLineX(container)
        // Snapped to 3 Oct, the first day of the new phase: the line falls
        // before that dot, in the gap after 2 Oct.
        expect(x).toBeGreaterThan(dots[1])
        expect(x).toBeLessThan(dots[2])
    }, 20000)

    it('labels the mastery line with the year whenever the chart does', () => {
        // The chart labels days 'MMM d, yy' once the data spans two years. A
        // line labelled without the year matches no category on that chart and
        // silently stops drawing, taking the path break with it.
        const twoYears = {
            sessions: [
                { date: '2025-11-05', frequency_count: 2 },
                { date: '2026-10-06', frequency_count: 7 },
            ],
            phase_changes: [{ date: '2026-10-06', from_target: 'Set one', to_target: null }],
        }
        const [pc] = buildPhaseChanges(twoYears)
        expect(pc.dateLabel).toBe('Oct 6, 26')
    })

    it('still breaks nothing when the mastery falls on the final plotted day', () => {
        const { container } = render4({
            ...fourDays,
            phase_changes: [{ date: '2026-10-04', from_target: 'Set one', to_target: null }],
        })
        // A break after the last dot would separate it from nothing.
        expect(container.querySelectorAll('.recharts-layer.recharts-line')).toHaveLength(1)
    }, 20000)
})
