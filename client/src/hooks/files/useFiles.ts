import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getFiles } from '../../api/files';
import type { ApiError } from '../../api/client';
import type { FileDto, FilesQueryParams, PaginatedFilesResponse } from '../../types/file';

export const FILES_QUERY_KEY = ['files'] as const;

function hasFilesQueryContext(params: FilesQueryParams): boolean {
  return Boolean(
    params.assignmentIds?.length ||
      params.projectIds?.length ||
      params.messageIds?.length ||
      params.standalone != null ||
      params.unassigned != null,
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

export function useProjectFiles(projectId: string, enabled = true, unassignedOnly = true) {
  return useFiles(
    {
      projectIds: projectId ? [projectId] : [],
      limit: 100,
      ...(unassignedOnly ? { unassigned: true } : {}),
    },
    enabled && Boolean(projectId),
  );
}

export function useMessageFiles(messageIds: string[], enabled = true) {
  return useFiles(
    { messageIds, limit: 100 },
    enabled && messageIds.length > 0,
  );
}

/** Global library: default standalone files; attached files only when requested. */
export function useLibraryFiles(enabled = true, includeAttached = false) {
  const standaloneQuery = useFiles({ standalone: true, limit: 100 }, enabled);
  const attachedQuery = useFiles({ standalone: false, limit: 100 }, enabled && includeAttached);

  const items = useMemo(() => {
    const byId = new Map<string, FileDto>();
    for (const file of [
      ...(standaloneQuery.data?.items ?? []),
      ...(includeAttached ? (attachedQuery.data?.items ?? []) : []),
    ]) {
      byId.set(file.id, file);
    }
    return [...byId.values()].sort((a, b) => {
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return bTime - aTime;
    });
  }, [attachedQuery.data?.items, includeAttached, standaloneQuery.data?.items]);

  return {
    items,
    isLoading: standaloneQuery.isLoading || (includeAttached && attachedQuery.isLoading),
    isError: standaloneQuery.isError || (includeAttached && attachedQuery.isError),
    error: standaloneQuery.error ?? (includeAttached ? attachedQuery.error : null) ?? null,
    refetch: async () => {
      await Promise.all([
        standaloneQuery.refetch(),
        ...(includeAttached ? [attachedQuery.refetch()] : []),
      ]);
    },
  };
}
