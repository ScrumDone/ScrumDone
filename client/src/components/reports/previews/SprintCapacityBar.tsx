import React from 'react'
import { formatValue } from '../../charts/chartTheme'

interface SprintCapacityBarProps {
    minHours: number
    maxHours: number
    averageHours: number
    plannedHours: number
    isOverloaded: boolean
}

const WIDTH = 980
const PADDING = 10
/** Przy mniejszym odstępie podpisy początku i końca zakresu nachodziłyby na siebie. */
const MIN_LABEL_GAP = 90
/** Od tej odległości od lewej krawędzi podpis wyśrodkowany mieści się w całości. */
const LEFT_EDGE = 80

/** Pasek z makiety: zalecany zakres, średnia i godziny zaplanowane w wybranym sprincie. */
const SprintCapacityBar: React.FC<SprintCapacityBarProps> = ({ minHours, maxHours, averageHours, plannedHours, isOverloaded }) => {
    // Zapas z prawej, żeby zmieścił się podpis najdalszej kreski.
    const scaleHours = Math.max(plannedHours, maxHours) * 1.15 || 1
    const xOf = (hours: number) => PADDING + (hours / scaleHours) * (WIDTH - 2 * PADDING)
    const anchorAt = (x: number) => (x < LEFT_EDGE ? 'start' : 'middle')

    const minX = xOf(minHours)
    const maxX = xOf(maxHours)
    const averageX = xOf(averageHours)
    const plannedX = xOf(plannedHours)
    const range = `${formatValue(minHours)}–${formatValue(maxHours, 'h')}`
    const average = `średnio ${formatValue(averageHours, 'h')}`
    const planned = `zaplanowano ${formatValue(plannedHours, 'h')}`
    const hasSeparateLabels = maxX - minX >= MIN_LABEL_GAP

    return (
        <svg width="100%" viewBox={`0 0 ${WIDTH} 84`} role="img" aria-label={`Zalecany zakres ${range}, ${average}, ${planned}`}>
            <rect x={PADDING} y="24" width={WIDTH - 2 * PADDING} height="16" rx="8" className="fill-slate-100" />
            <rect x={minX} y="24" width={Math.max(maxX - minX, 3)} height="16" className="fill-scrumdone-blue-main/35" />
            <line x1={averageX} y1="20" x2={averageX} y2="62" className="stroke-scrumdone-blue-600" strokeWidth="2" />
            <line
                x1={plannedX}
                y1="16"
                x2={plannedX}
                y2="46"
                className={isOverloaded ? 'stroke-scrumdone-red-500' : 'stroke-slate-900'}
                strokeWidth="2.5"
            />
            <g fontSize="12">
                <text x={plannedX} y="11" textAnchor={anchorAt(plannedX)} className={isOverloaded ? 'fill-scrumdone-red-600' : 'fill-slate-900'}>
                    {planned}
                </text>
                {hasSeparateLabels && (
                    <>
                        <text x={minX} y="58" textAnchor={anchorAt(minX)} className="fill-slate-600">{formatValue(minHours, 'h')}</text>
                        <text x={maxX} y="58" textAnchor="middle" className="fill-slate-600">{formatValue(maxHours, 'h')}</text>
                    </>
                )}
                <text x={averageX} y="77" textAnchor={anchorAt(averageX)} className="fill-scrumdone-blue-600">{average}</text>
            </g>
        </svg>
    )
}

export default SprintCapacityBar
