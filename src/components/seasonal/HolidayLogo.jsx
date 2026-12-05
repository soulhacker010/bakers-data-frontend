/**
 * A logo image with the holiday hat on its "D" during the season
 * (utils/season.js). Hat size and position are given as classes, since the
 * logo appears at several sizes.
 */
import SantaHat from './SantaHat'
import { holidayOn } from '../../utils/season'

export default function HolidayLogo({ src, alt, imgClassName = '', hatClassName = '', className = '' }) {
    return (
        <span className={`relative inline-block ${className}`}>
            <img src={src} alt={alt} className={imgClassName} />
            {holidayOn() && <SantaHat className={hatClassName} />}
        </span>
    )
}
