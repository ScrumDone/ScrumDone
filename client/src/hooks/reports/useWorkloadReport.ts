import { useQuery } from '@tanstack/react-query';
import { getWorkloadReport } from '../../api/reports';

/** Obciążenie osób ze wszystkich projektów. Pusta lista = wszystkie osoby. */
export function useWorkloadReport(userIds: string[]) {
  return useQuery({
    queryKey: ['reports', 'workload', { userIds }],
    queryFn: () => getWorkloadReport(userIds),
  });
}
