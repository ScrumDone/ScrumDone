import type { ProjectAtRiskItem, ProjectRiskStatus } from '../../../types/report'

/** Kolejność statusów: najbardziej zagrożone na górze. */
const RISK_RANK: Record<ProjectRiskStatus, number> = { AtRisk: 0, Watch: 1, OnTrack: 2, 'No Schedule': 3 }

/**
 * Backend sortuje tylko po dniach opóźnienia, więc „Do obserwacji” z kilkoma dniami wyszedłby nad „Zagrożony”,
 * któremu czas mocno ucieka przed pracą. Najpierw status, potem dni opóźnienia, potem przewaga czasu nad pracą.
 * Wspólne dla tabeli w raporcie i eksportu CSV.
 */
export const byRisk = (a: ProjectAtRiskItem, b: ProjectAtRiskItem) =>
    RISK_RANK[a.status] - RISK_RANK[b.status] ||
    b.delayDays - a.delayDays ||
    b.timeElapsedPct - b.workDonePct - (a.timeElapsedPct - a.workDonePct) ||
    a.name.localeCompare(b.name, 'pl')
