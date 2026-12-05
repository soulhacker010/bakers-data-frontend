/**
 * A few slow snowflakes for the dashboard banner during the holidays.
 *
 * Kept deliberately light: a handful of soft dots, drifting slowly, behind
 * the banner's text and never over anything clickable. Nothing moves for
 * anyone whose device asks for reduced motion (see index.css .snowfall).
 * Positions are fixed rather than random, so the banner looks the same on
 * every visit.
 */
const FLAKES = [
    [3, 0, 14, 5], [9, 7, 18, 3.5], [15, 3, 16, 6], [21, 11, 20, 4], [27, 5, 15, 5],
    [33, 9, 19, 3.5], [39, 2, 17, 6], [45, 12, 21, 4], [51, 6, 16, 5], [57, 10, 19, 3.5],
    [63, 1, 15, 6], [69, 8, 18, 4], [75, 4, 16, 5], [81, 13, 20, 3.5], [87, 6, 17, 6],
    [93, 10, 19, 4], [98, 2, 15, 5], [12, 14, 22, 3.5], [48, 15, 21, 4], [72, 16, 23, 3.5],
]

export default function Snowfall() {
    return (
        <div className="snowfall pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {FLAKES.map(([left, delay, duration, size], i) => (
                <span
                    key={i}
                    className="snowflake absolute rounded-full bg-white"
                    style={{
                        left: `${left}%`,
                        width: `${size}px`,
                        height: `${size}px`,
                        animationDelay: `-${delay}s`,
                        animationDuration: `${duration}s`,
                    }}
                />
            ))}
        </div>
    )
}
