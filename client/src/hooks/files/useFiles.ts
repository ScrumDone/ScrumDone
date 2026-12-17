import { useQuery } from '@tanstack/react-query';
import { getFiles } from '../../api/files';
import type { ApiError } from '../../api/client';
import type { FilesQueryParams, PaginatedFilesResponse } from '../../types/file';

export const FILES_QUERY_KEY = ['files'] as const;

function hasFilesQueryContext(params: FilesQueryParams): boolean {
  return Boolean(
    params.assignmentIds?.length ||
      params.projectIds?.length ||
      params.standalone != null,
  );
}

export function useFiles(params: FilesQueryParams = {}, enabled = true) {
  return useQuery<PaginatedFilesResponse, ApiError>({
    queryKey: [...FILES_QUERY_KEY, params],
    queryFn: () => getFiles(params),
    enabled: enabled && hasFilesQueryContext(params),
  });
}

export function useAssignmentFiles(assignmentId: string, enabled = true) {
  return useFiles(
    { assignmentIds: assignmentId ? [assignmentId] : [], limit: 50 },
    enabled && Boolean(assignmentId),
  );
}

export function useProjectFiles(projectId: string, enabled = true) {
  return useFiles(
    { projectIds: projectId ? [projectId] : [], limit: 50 },
    enabled && Boolean(projectId),
  );
}
