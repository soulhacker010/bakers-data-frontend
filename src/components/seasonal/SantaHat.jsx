/**
 * A small Santa hat that sits on the "D" of the logo during the holidays.
 * Decorative only: hidden from screen readers and from clicks.
 */
export default function SantaHat({ className = '' }) {
    return (
        <svg
            viewBox="0 0 40 32"
            aria-hidden="true"
            focusable="false"
            className={`pointer-events-none absolute ${className}`}
        >
            {/* The hat, leaning back */}
            <path d="M6 24 C9 12 18 4 30 5 C27 9 26 14 27 22 Z" fill="#D63A3A" />
            <path d="M30 5 C33 7 34 11 33 15" stroke="#D63A3A" strokeWidth="4" strokeLinecap="round" fill="none" />
            {/* Pompom */}
            <circle cx="33" cy="16.5" r="3.6" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="0.6" />
            {/* Fur brim */}
            <rect x="3" y="21.5" width="27" height="7" rx="3.5" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="0.6" />
        </svg>
    )
}
