import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateFile, updateFileLabels } from '../../api/files';
import type { ApiError } from '../../api/client';
import type { FileDto, FileLabelDto, FileUpdateDto } from '../../types/file';
import { FILES_QUERY_KEY } from './useFiles';

export function useUpdateFile() {
  const queryClient = useQueryClient();
  return useMutation<FileDto, ApiError, { id: string; dto: FileUpdateDto }>({
    mutationFn: ({ id, dto }) => updateFile(id, dto),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
    },
  });
}

export function useUpdateFileLabels() {
  const queryClient = useQueryClient();
  return useMutation<FileLabelDto[], ApiError, { id: string; labelIds: string[] }>({
    mutationFn: ({ id, labelIds }) => updateFileLabels(id, { labelIds }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
    },
  });
}
