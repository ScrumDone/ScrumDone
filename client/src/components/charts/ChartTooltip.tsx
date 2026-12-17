import React from 'react'
import type { TooltipContentProps } from 'recharts'
import { formatValue } from './chartTheme'

interface ChartTooltipProps extends Pick<TooltipContentProps, 'active' | 'payload' | 'label'> {
    unit: string | undefined
}

/** Dymek po najechaniu: podpis z osi X i wartości wszystkich serii. */
const ChartTooltip: React.FC<ChartTooltipProps> = ({ active, payload, label, unit }) => {
    if (!active || payload.length === 0) return null

    return (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-segoe-ui text-xs shadow-md">
            <p className="mb-1 text-slate-500">{label}</p>
            {payload.map((item) => (
                <p key={String(item.dataKey)} className="flex items-center gap-2 leading-5">
                    <span aria-hidden="true" className="h-0.5 w-3" style={{ backgroundColor: item.color }} />
                    <span className="font-semibold text-slate-900">
                        {typeof item.value === 'number' ? formatValue(item.value, unit) : '—'}
                    </span>
                    <span className="text-slate-600">{item.name}</span>
                </p>
            ))}
        </div>
    )
}

export default ChartTooltip
