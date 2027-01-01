import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getFileAccess, updateFileAccess } from '../../api/files';
import { fetchAllPages, MAX_PAGE_SIZE } from '../../api/pagination';
import { getProjectMembers } from '../../api/projects';
import { getUsers } from '../../api/users';
import type { ApiError } from '../../api/client';
import type { FileAccessUpdateDto } from '../../types/file';
import type { UserSummary } from '../../types/user';

export const fileAccessQueryKey = (fileId: string) => ['file-access', fileId] as const;

export function useFileAccess(fileId: string, enabled = true) {
  return useQuery<UserSummary[], ApiError>({
    queryKey: fileAccessQueryKey(fileId),
    queryFn: () => getFileAccess(fileId),
    enabled: enabled && Boolean(fileId),
  });
}

export function useFileAccessCandidates(projectId: string | null, enabled = true) {
  return useQuery<UserSummary[], ApiError>({
    queryKey: ['file-access-candidates', projectId],
    queryFn: () =>
      fetchAllPages((page) =>
        projectId
          ? getProjectMembers(projectId, { page, limit: MAX_PAGE_SIZE })
          : getUsers({ page, limit: MAX_PAGE_SIZE }),
      ),
    enabled,
  });
}

export function useUpdateFileAccess() {
  const queryClient = useQueryClient();
  return useMutation<UserSummary[], ApiError, { id: string; dto: FileAccessUpdateDto }>({
    mutationFn: ({ id, dto }) => updateFileAccess(id, dto),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(fileAccessQueryKey(variables.id), data);
    },
  });
}
