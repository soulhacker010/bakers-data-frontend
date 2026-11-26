/**
 * Which bucket a program belongs to on the pages that split them.
 *
 * is_active alone used to decide, and the day on-hold arrived that stopped
 * being true: an on-hold program is inactive (out of the daily collection
 * rotation) but it is NOT archived. Sorted by the flag alone it fell into the
 * Archived tab, and the All Programs page reported zero programs while a
 * paused program sat in the practice, invisible. Found by driving the real
 * browser through the real flow, 2 Dec 2026, minutes after the same eye test
 * caught the listing dropping measurement defaults.
 *
 * On hold stays with the visible programs, wearing its badge. Archived is for
 * programs somebody put away.
 */
export function visiblePrograms(programs) {
    const list = Array.isArray(programs) ? programs : []
    return list.filter((p) => p.is_active !== false || p.status === 'on-hold')
}

export function archivedPrograms(programs) {
    const list = Array.isArray(programs) ? programs : []
    return list.filter((p) => p.is_active === false && p.status !== 'on-hold')
}
