import { useQuery } from '@tanstack/react-query';
import { getWorkloadReport } from '../../api/reports';

export function useWorkloadReport(projectId: string) {
  return useQuery({
    queryKey: ['reports', 'workload', projectId],
    queryFn: () => getWorkloadReport(projectId),
    enabled: Boolean(projectId),
  });
}
