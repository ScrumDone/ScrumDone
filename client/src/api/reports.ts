import { apiDelete, apiGet, apiPost } from './client';
import type { PagedResult } from '../types/api';
import type {
  ReportCompletedDto,
  ReportEnvelope,
  ReportProjectsAtRiskDto,
  ReportSprintBurnupDto,
  ReportSprintsDto,
  ReportVelocityDto,
  ReportWorkloadDto,
  SavedReportDto,
  SavedReportSummary,
} from '../types/report';

/** Raport 1: projekty zagrożone opóźnieniem. Bez parametrów backend bierze aktywne projekty wszystkich klientów. */
export function getProjectsAtRiskReport() {
  return apiGet<ReportEnvelope<ReportProjectsAtRiskDto>>('/api/reports/risks-report');
}

/** Raport 2: podsumowanie sprintu z burnupem. */
export function getSprintBurnupReport(sprintId: string) {
  return apiGet<ReportEnvelope<ReportSprintBurnupDto>>(`/api/reports/burnup-report/${sprintId}`);
}

/** Raport 3: tempo zespołu i prognoza. nPastSprints musi być większe od 0. */
export function getVelocityReport(projectId: string, nPastSprints: number) {
  return apiGet<ReportEnvelope<ReportVelocityDto>>(`/api/reports/sprints-velocity/${projectId}`, { nPastSprints });
}

export type CompletedReportQuery = {
  /** Data i czas ISO. Backend porównuje co do sekundy z datą ukończenia zadania. */
  from?: string;
  to?: string;
  companyId?: string;
  projectId?: string;
  userId?: string;
};

/** Raport 4: ukończone zadania w okresie. */
export function getCompletedReport(query: CompletedReportQuery) {
  return apiGet<ReportEnvelope<ReportCompletedDto>>('/api/reports/completed-report', query);
}

/**
 * Raport 5: ile pracy wziąć do sprintu. nPastSprints musi być większe od 0.
 * Backend nazywa parametr w adresie projectId, ale szuka sprintu. Id projektu daje 404.
 */
export function getSprintPlanningReport(sprintId: string, nPastSprints: number) {
  return apiGet<ReportEnvelope<ReportSprintsDto>>(`/api/reports/sprints/${sprintId}`, { nPastSprints });
}

/** Raport 6: obciążenie zespołu ze wszystkich projektów. Bez userIds obejmuje wszystkie osoby. */
export function getWorkloadReport(userIds: string[]) {
  return apiGet<ReportEnvelope<ReportWorkloadDto>>('/api/reports/workload', { userIds });
}

/** Backend odrzuca dłuższe nazwy (SaveReportDtoValidator). */
export const REPORT_NAME_MAX_LENGTH = 50;

/** Zapisuje na stałe wygenerowany wcześniej raport. Nazwy nie da się potem zmienić. */
export function saveReport(reportId: string, name: string) {
  return apiPost<void>(`/api/reports/save/${reportId}`, { name });
}

/** Zapisane raporty wszystkich osób, od najnowszego. */
export function getSavedReports(page: number, limit: number) {
  return apiGet<PagedResult<SavedReportSummary>>('/api/reports/all', { page, limit });
}

export function getSavedReport(reportId: string) {
  return apiGet<SavedReportDto>(`/api/reports/${reportId}`);
}

/** Usunąć raport może tylko jego autor. */
export function deleteReport(reportId: string) {
  return apiDelete(`/api/reports/${reportId}`);
}
