/**
 * Three baubles hanging into the empty middle of the dashboard banner for
 * the holidays (Prince, Dec 2026: "put something here, like the hat").
 *
 * Wide screens only, where that gap exists; on a phone the banner has no
 * room and keeps just the hat and the snow. They sway a little and stand
 * still for reduced motion (index.css .ornament). Decorative only.
 */
const BAUBLES = [
    // left within the gap, string length, colour, cap, size, sway delay
    { left: '0%', drop: 70, fill: '#D63A3A', shine: '#F28B8B', size: 34, delay: 0 },
    { left: '38%', drop: 120, fill: '#E2B53E', shine: '#F6DD94', size: 40, delay: -2.2 },
    { left: '76%', drop: 50, fill: '#F8FAFC', shine: '#FFFFFF', size: 30, delay: -4.1 },
]

export default function HangingOrnaments() {
    return (
        <div
            className="pointer-events-none absolute top-0 hidden xl:block"
            style={{ left: '44%', width: '14%', height: '100%' }}
            aria-hidden="true"
        >
            {BAUBLES.map((b, i) => (
                <div
                    key={i}
                    className="ornament absolute top-0 flex flex-col items-center"
                    style={{ left: b.left, animationDelay: `${b.delay}s` }}
                >
                    <span className="block w-px bg-white/50" style={{ height: `${b.drop}px` }} />
                    <svg width={b.size} height={b.size + 6} viewBox="0 0 40 46" focusable="false">
                        {/* cap */}
                        <rect x="15" y="0" width="10" height="7" rx="1.5" fill="#CBD5E1" />
                        {/* ball */}
                        <circle cx="20" cy="26" r="18" fill={b.fill} />
                        {/* soft shine */}
                        <ellipse cx="13" cy="19" rx="5" ry="7" fill={b.shine} opacity="0.55" transform="rotate(-25 13 19)" />
                        {/* a band */}
                        <path d="M3 26 Q20 33 37 26" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2" fill="none" />
                    </svg>
                </div>
            ))}
        </div>
    )
}
