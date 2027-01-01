import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createFileLabel,
  deleteFileLabel,
  getFileLabels,
  updateFileLabel,
} from '../../api/fileLabels';
import type { ApiError } from '../../api/client';
import type { FileLabelCreateDto, FileLabelDto, FileLabelUpdateDto } from '../../types/file';
import { FILES_QUERY_KEY } from './useFiles';

export const FILE_LABELS_QUERY_KEY = ['file-labels'] as const;

export function useFileLabels(enabled = true) {
  return useQuery<FileLabelDto[], ApiError>({
    queryKey: FILE_LABELS_QUERY_KEY,
    queryFn: getFileLabels,
    enabled,
  });
}

export function useCreateFileLabel() {
  const queryClient = useQueryClient();
  return useMutation<FileLabelDto, ApiError, FileLabelCreateDto>({
    mutationFn: createFileLabel,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FILE_LABELS_QUERY_KEY });
    },
  });
}

export function useUpdateFileLabel() {
  const queryClient = useQueryClient();
  return useMutation<FileLabelDto, ApiError, { id: string; dto: FileLabelUpdateDto }>({
    mutationFn: ({ id, dto }) => updateFileLabel(id, dto),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FILE_LABELS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
    },
  });
}

export function useDeleteFileLabel() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: deleteFileLabel,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FILE_LABELS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
    },
  });
}
