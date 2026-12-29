import { useQuery } from '@tanstack/react-query';
import { getProjectsAtRiskReport } from '../../api/reports';

/** Kondycja wszystkich aktywnych projektów. */
export function useProjectsAtRiskReport() {
  return useQuery({
    queryKey: ['reports', 'projects-at-risk'],
    queryFn: getProjectsAtRiskReport,
  });
}
