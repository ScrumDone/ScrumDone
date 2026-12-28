import { useQuery } from '@tanstack/react-query';
import { getVelocityReport } from '../../api/reports';

export function useVelocityReport(projectId: string, nPastSprints: number) {
  return useQuery({
    queryKey: ['reports', 'velocity', projectId, { nPastSprints }],
    queryFn: () => getVelocityReport(projectId, nPastSprints),
    enabled: Boolean(projectId),
  });
}
