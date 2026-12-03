/**
 * Reading the whole shelf, not its first page.
 *
 * The bank list endpoint pages (at most 200 per request). The first build
 * asked once with a limit of 50, so a folder past 50 programs, or a search
 * matching more than 50, silently dropped everything after the 50th. Found on
 * 3 Dec 2026 while checking adoption: Dena had put 105 programs on the shelf
 * in two nights and Communication held 37, a few days from the cut-off.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./api', () => ({ default: { get: vi.fn() } }))

import api from './api'
import { getAllBankPrograms } from './bank'

const page = (from, count, total) => ({
    data: {
        items: Array.from({ length: count }, (_, i) => ({ id: from + i, name: `Program ${from + i}` })),
        total,
    },
})

describe('getAllBankPrograms', () => {
    beforeEach(() => vi.clearAllMocks())

    it('keeps asking until it has every program', async () => {
        api.get
            .mockResolvedValueOnce(page(0, 200, 450))
            .mockResolvedValueOnce(page(200, 200, 450))
            .mockResolvedValueOnce(page(400, 50, 450))

        const { items, total } = await getAllBankPrograms({ folderId: 7 })

        expect(total).toBe(450)
        expect(items).toHaveLength(450)
        expect(new Set(items.map((p) => p.id)).size).toBe(450)
        expect(api.get).toHaveBeenCalledTimes(3)
        expect(api.get.mock.calls[1][0]).toContain('offset=200')
        expect(api.get.mock.calls[0][0]).toContain('folder_id=7')
    })

    it('asks once when everything fits on one page', async () => {
        api.get.mockResolvedValueOnce(page(0, 37, 37))
        const { items } = await getAllBankPrograms({ folderId: 3 })
        expect(items).toHaveLength(37)
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('stops on an empty page rather than looping forever', async () => {
        // A total that drifts while reading (a program retired mid-read) must
        // not trap the page in an endless request loop.
        api.get
            .mockResolvedValueOnce(page(0, 200, 260))
            .mockResolvedValueOnce(page(200, 0, 260))
        const { items } = await getAllBankPrograms({})
        expect(items).toHaveLength(200)
        expect(api.get).toHaveBeenCalledTimes(2)
    })

    it('carries the search through every page', async () => {
        api.get
            .mockResolvedValueOnce(page(0, 200, 230))
            .mockResolvedValueOnce(page(200, 30, 230))
        await getAllBankPrograms({ q: 'labeling' })
        for (const call of api.get.mock.calls) expect(call[0]).toContain('q=labeling')
    })
})
