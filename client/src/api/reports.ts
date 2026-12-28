import { apiGet } from './client';
import type { ReportSprintsDto, ReportVelocityDto, ReportWorkloadDto } from '../types/report';

/** Raport 3: tempo zespołu i prognoza. nPastSprints musi być większe od 0. */
export function getVelocityReport(projectId: string, nPastSprints: number) {
  return apiGet<ReportVelocityDto>(`/api/reports/sprints-velocity/${projectId}`, { nPastSprints });
}

/**
 * Raport 5: ile pracy wziąć do sprintu. nPastSprints musi być większe od 0.
 * Backend nazywa parametr w adresie projectId, ale szuka sprintu. Id projektu daje 404.
 */
export function getSprintPlanningReport(sprintId: string, nPastSprints: number) {
  return apiGet<ReportSprintsDto>(`/api/reports/sprints/${sprintId}`, { nPastSprints });
}

/** Raport 6: obciążenie zespołu. */
export function getWorkloadReport(projectId: string) {
  return apiGet<ReportWorkloadDto>(`/api/reports/workload/${projectId}`);
}
