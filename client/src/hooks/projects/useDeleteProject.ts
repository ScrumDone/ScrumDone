import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteProject } from '../../api/projects';
import { FILES_QUERY_KEY } from '../files/useFiles';

export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (projectId: string) => deleteProject(projectId),
    onSuccess: (_result, projectId) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.removeQueries({ queryKey: ['projects', projectId] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
    },
  });
}
