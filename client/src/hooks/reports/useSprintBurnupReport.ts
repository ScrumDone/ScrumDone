import { useQuery } from '@tanstack/react-query';
import { getSprintBurnupReport } from '../../api/reports';

export function useSprintBurnupReport(sprintId: string) {
  return useQuery({
    queryKey: ['reports', 'sprint-burnup', sprintId],
    queryFn: () => getSprintBurnupReport(sprintId),
    enabled: Boolean(sprintId),
  });
}
