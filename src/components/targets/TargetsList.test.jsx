/**
 * The program sheet: what the team sees first, and what steps aside.
 *
 * Coordinator via Dena (29 Nov 2026):
 *   "Is there a way for mastered targets within a program to be isolated or
 *    moved out of the main program sheet"
 *
 * Mastered targets are finished work. They stay on every graph and report and
 * they stay reachable here, but they no longer sit in the middle of the
 * working list a BCBA scans every day. They fold into their own section,
 * closed by default, named with its count so nothing reads as missing.
 *
 * The same list also wears the new baseline status: a target born in baseline
 * is being measured before treatment, and the badge has to say so.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../services/targets', () => ({
    getTargets: vi.fn(),
    updateTarget: vi.fn(),
    deleteTarget: vi.fn(),
}))

import { getTargets } from '../../services/targets'
import TargetsList from './TargetsList'

const target = (id, name, status) => ({
    id, name, status,
    mastery_threshold: 80, mastery_consecutive_sessions: 3,
    sessions_at_criteria: 0, current_accuracy: 40,
})

describe('TargetsList, the main sheet', () => {
    beforeEach(() => vi.clearAllMocks())

    it('folds mastered targets into their own closed section', async () => {
        getTargets.mockResolvedValue([
            target(1, 'Requests with a word', 'active'),
            target(2, 'Labels five objects', 'mastered'),
            target(3, 'Labels ten objects', 'mastered'),
        ])
        const { container, getByText, queryByText } = render(<TargetsList programId={9} />)
        await waitFor(() => expect(getByText('Requests with a word')).toBeTruthy())

        // The working list holds the working target; the mastered two are
        // behind their section, not gone and not in the way.
        expect(queryByText('Labels five objects')).toBeNull()
        expect(queryByText('Labels ten objects')).toBeNull()
        expect(getByText(/Mastered \(2\)/)).toBeTruthy()
    })

    it('opens the mastered section on demand', async () => {
        getTargets.mockResolvedValue([
            target(1, 'Requests with a word', 'active'),
            target(2, 'Labels five objects', 'mastered'),
        ])
        const { getByText } = render(<TargetsList programId={9} />)
        await waitFor(() => expect(getByText(/Mastered \(1\)/)).toBeTruthy())

        await userEvent.click(getByText(/Mastered \(1\)/))
        expect(getByText('Labels five objects')).toBeTruthy()
    })

    it('wears the baseline badge on a baseline target', async () => {
        getTargets.mockResolvedValue([
            target(1, 'Requests with a word', 'baseline'),
        ])
        const { getByText } = render(<TargetsList programId={9} />)
        await waitFor(() => expect(getByText('Requests with a word')).toBeTruthy())
        expect(getByText('Baseline')).toBeTruthy()
    })

    it('keeps a program of only working targets exactly as it was', async () => {
        getTargets.mockResolvedValue([
            target(1, 'Requests with a word', 'active'),
            target(2, 'Requests with a phrase', 'on-hold'),
        ])
        const { getByText, queryByText } = render(<TargetsList programId={9} />)
        await waitFor(() => expect(getByText('Requests with a word')).toBeTruthy())
        expect(getByText('Requests with a phrase')).toBeTruthy()
        expect(queryByText(/Mastered \(/)).toBeNull()
    })
})
