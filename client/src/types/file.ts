import type { PagedResult } from './api';

/** Max size aligned with backend FilesService.MaxFileSizeBytes. */
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

export type FileDto = {
  id: string;
  name: string;
  sizeBytes: number;
  createdAt: string;
  authorId: string;
  isPublic: boolean;
  description: string | null;
  projectId: string | null;
  assignmentId: string | null;
  messageId: string | null;
};

export type FilesQueryParams = {
  projectIds?: string[];
  assignmentIds?: string[];
  standalone?: boolean;
  page?: number;
  /** 1–100, default 50 on backend. */
  limit?: number;
};

export type PaginatedFilesResponse = PagedResult<FileDto>;

export type UploadFileInput = {
  file: File;
  assignmentId?: string;
  projectId?: string;
  description?: string;
};
