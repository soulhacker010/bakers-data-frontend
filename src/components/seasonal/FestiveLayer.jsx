/**
 * The holiday decoration layer: shown once per page load in each place, then
 * faded out (utils/season.js). Sits behind the content and never takes clicks.
 */
import { useState, useEffect } from 'react'
import { holidayOn, festiveAlreadyPlayed, markFestivePlayed, FESTIVE_SHOW_MS } from '../../utils/season'

export default function FestiveLayer({ place, children }) {
    const [stage, setStage] = useState(() => (holidayOn() && !festiveAlreadyPlayed(place) ? 'on' : 'off'))

    useEffect(() => {
        if (stage !== 'on') return
        markFestivePlayed(place)
        const fade = setTimeout(() => setStage('fading'), FESTIVE_SHOW_MS)
        const gone = setTimeout(() => setStage('off'), FESTIVE_SHOW_MS + 1500)
        return () => { clearTimeout(fade); clearTimeout(gone) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    if (stage === 'off') return null
    return (
        <div className={`festive absolute inset-0 pointer-events-none ${stage === 'fading' ? 'festive-out' : ''}`}>
            {children}
        </div>
    )
}
