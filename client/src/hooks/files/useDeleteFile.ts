import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteFile } from '../../api/files';
import type { ApiError } from '../../api/client';
import { FILES_QUERY_KEY } from './useFiles';

export function useDeleteFile() {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string>({
    mutationFn: (id) => deleteFile(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
    },
  });
}
