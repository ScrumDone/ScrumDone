import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteAssignment } from '../../api/assignments';
import { withAssignmentsApiLog } from '../../utils/assignmentsApiDebug';
import { FILES_QUERY_KEY } from '../files/useFiles';
import { invalidateReportData } from '../reports/invalidateReportData';

export function useDeleteAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      withAssignmentsApiLog('Usuń zadanie (DELETE)', { id }, () => deleteAssignment(id)),
    onSuccess: (_data, id) => {
      if (import.meta.env.DEV) {
        console.log('[Kanban] Zadanie usunięte:', id);
      }
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
      invalidateReportData(queryClient);
    },
  });
}
