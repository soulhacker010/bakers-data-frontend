/**
 * Program bank API: the practice's shared shelf.
 *
 * Reading is open to the whole practice; contributing, duplicating, editing
 * and copying onto a client are BCBA/admin acts and the server enforces it.
 * canWriteBank mirrors that server gate so screens can hide what a reader
 * cannot do, instead of offering buttons that end in 403s.
 */
import api from './api'

export function canWriteBank(user) {
    if (!user) return false
    const role = (user.role || '').toLowerCase()
    return role === 'bcba' || role === 'admin' || !!user.is_admin || !!user.is_superadmin
}

/** Editing, retiring and restoring belong to the author or an admin. */
export function mayChangeBankEntry(user, program) {
    if (!canWriteBank(user) || !program) return false
    const isAdmin = !!user.is_admin || !!user.is_superadmin || (user.role || '').toLowerCase() === 'admin'
    return isAdmin || program.author_name === (user.full_name || user.email)
}

export const getBankFolders = async () => {
    const response = await api.get('/api/bank/folders')
    return response.data
}

export const getBankPrograms = async ({ folderId, q, retired, limit = 50, offset = 0 } = {}) => {
    const params = new URLSearchParams()
    if (folderId != null) params.append('folder_id', folderId)
    if (q) params.append('q', q)
    if (retired) params.append('retired', 'true')
    params.append('limit', limit)
    params.append('offset', offset)
    const response = await api.get(`/api/bank/programs?${params.toString()}`)
    return response.data
}

/**
 * Every program matching a folder or search, read page by page.
 *
 * The list endpoint returns at most 200 per request. A single request with a
 * fixed limit dropped everything past it, silently: a folder of 60 showed 50.
 * Stops on an empty page as well as on the total, so a shelf that changes
 * while being read cannot loop forever.
 */
export const getAllBankPrograms = async ({ folderId, q, retired } = {}) => {
    const PAGE = 200
    const items = []
    let total = 0
    for (let offset = 0; ; offset += PAGE) {
        const page = await getBankPrograms({ folderId, q, retired, limit: PAGE, offset })
        total = page.total
        items.push(...page.items)
        if (!page.items.length || items.length >= total) break
    }
    return { items, total }
}

export const getBankProgram = async (id) => {
    const response = await api.get(`/api/bank/programs/${id}`)
    return response.data
}

export const contributeBankProgram = async (payload) => {
    const response = await api.post('/api/bank/programs', payload)
    return response.data
}

export const updateBankProgram = async (id, payload) => {
    const response = await api.put(`/api/bank/programs/${id}`, payload)
    return response.data
}

export const duplicateBankProgram = async (id) => {
    const response = await api.post(`/api/bank/programs/${id}/duplicate`)
    return response.data
}

export const saveProgramToBank = async (programId, { folderId, subfolder }) => {
    const response = await api.post(`/api/bank/programs/from-program/${programId}`, {
        folder_id: folderId, subfolder: subfolder || null,
    })
    return response.data
}

export const addBankProgramToClient = async (bankProgramId, clientId) => {
    const response = await api.post(`/api/bank/programs/${bankProgramId}/add-to-client`, {
        client_id: clientId,
    })
    return response.data
}
