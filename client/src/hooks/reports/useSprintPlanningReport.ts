import { useQuery } from '@tanstack/react-query';
import { getSprintPlanningReport } from '../../api/reports';

export function useSprintPlanningReport(sprintId: string, nPastSprints: number) {
  return useQuery({
    queryKey: ['reports', 'sprint-planning', sprintId, { nPastSprints }],
    queryFn: () => getSprintPlanningReport(sprintId, nPastSprints),
    enabled: Boolean(sprintId),
  });
}
