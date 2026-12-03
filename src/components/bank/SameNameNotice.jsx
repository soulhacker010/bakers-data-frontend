/**
 * A heads-up, not a block: the shelf already has a program by this name.
 *
 * Two entries were saved twice under one name on production (3 Dec 2026).
 * A variant with the same name can be deliberate, so saving still works; the
 * notice links to the existing one so it can be read first.
 */
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'

export default function SameNameNotice({ match }) {
    if (!match) return null
    return (
        <p role="status" className="mt-2 flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>
                The bank already has a program called{' '}
                <Link to={`/bank/programs/${match.id}`} target="_blank" rel="noopener" className="font-semibold underline hover:text-amber-900">
                    {match.name}
                </Link>
                {match.author_name ? ` by ${match.author_name}` : ''}. You can still save this one.
            </span>
        </p>
    )
}
