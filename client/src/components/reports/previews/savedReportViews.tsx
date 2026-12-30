import type { ReactNode } from 'react'
import type { SavedReportDto } from '../../../types/report'
import { CompletedWorkContent } from './CompletedWorkReport'
import { ProjectsAtRiskContent } from './ProjectsAtRiskReport'
import { SprintPlanningContent } from './SprintPlanningReport'
import { SprintSummaryContent } from './SprintSummaryReport'
import { TeamVelocityContent } from './TeamVelocityReport'
import { TeamWorkloadContent } from './TeamWorkloadReport'

/** Rysuje zapisany raport tym samym widokiem co świeży. Typ z backendu mówi, jaki kształt ma `dataJson`. */
export function renderSavedReport({ type, dataJson }: Pick<SavedReportDto, 'type' | 'dataJson'>): ReactNode {
    const report = JSON.parse(dataJson)

    switch (type) {
        case 'Workload':
            return <TeamWorkloadContent report={report} />
        case 'Sprints':
            return <SprintPlanningContent report={report} />
        case 'SprintsVelocity':
            return <TeamVelocityContent report={report} />
        case 'Completed':
            return <CompletedWorkContent report={report} />
        case 'SprintBurnup':
            return <SprintSummaryContent report={report} />
        case 'ProjectsAtRisk':
            return <ProjectsAtRiskContent report={report} />
    }
}
