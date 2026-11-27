/**
 * The contribute form's whole loop, as a user meets it: fill, submit, land
 * on the new entry.
 *
 * Caught by the browser eye test on 28 Nov 2026, not by any unit test: the
 * bank pages took `const toast = useToast()`, but the hook returns an object
 * holding `toast`, so the success message itself threw. The save succeeded
 * and the page never moved, which looked to the user exactly like a broken
 * save. Duplicate and Retire on the program page crashed the same way.
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

vi.mock('../services/bank', async (orig) => ({
    ...(await orig()),
    getBankFolders: vi.fn().mockResolvedValue([{ id: 7, name: 'Communication', position: 0, program_count: 0 }]),
    contributeBankProgram: vi.fn().mockResolvedValue({ id: 99 }),
}))
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { role: 'bcba', full_name: 'A BCBA' } }),
}))
vi.mock('../components/layout/DashboardLayout', () => ({
    default: ({ children }) => <div>{children}</div>,
}))

import { contributeBankProgram } from '../services/bank'
import { ToastProvider } from '../context/ToastContext'
import BankContributePage from './BankContributePage'

describe('BankContributePage', () => {
    it('saves and lands on the new bank entry', async () => {
        render(
            <ToastProvider>
                <MemoryRouter initialEntries={['/bank/new']}>
                    <Routes>
                        <Route path="/bank/new" element={<BankContributePage />} />
                        <Route path="/bank/programs/:id" element={<p>landed on entry</p>} />
                    </Routes>
                </MemoryRouter>
            </ToastProvider>
        )

        await userEvent.type(screen.getByLabelText('Program name'), 'Labeling Common Objects')
        await userEvent.type(screen.getByLabelText('Target 1 name'), 'Labels 5 objects')
        await waitFor(() => expect(screen.getByLabelText('Folder').value).toBe('7'))
        await userEvent.click(screen.getByRole('button', { name: /add to the bank/i }))

        await waitFor(() => expect(screen.getByText('landed on entry')).toBeTruthy())
        expect(contributeBankProgram).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('alert')).toBeNull()
    }, 20000)
})
