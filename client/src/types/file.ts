import type { PagedResult } from './api';

/** Max size aligned with backend FilesService.MaxFileSizeBytes. */
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

export type FileLabelDto = {
  id: string;
  name: string;
  hexColor: string;
};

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
  labels: FileLabelDto[];
  /** Czy zalogowana osoba może plik edytować, udostępniać i usuwać. Decyduje backend. */
  canManage: boolean;
};

export type FilesQueryParams = {
  projectIds?: string[];
  assignmentIds?: string[];
  messageIds?: string[];
  labelIds?: string[];
  /** true – tylko ogólne, false – tylko przypięte, 'all' – jedne i drugie. Bez parametru backend przyjmuje false. */
  standalone?: boolean | 'all';
  unassigned?: boolean;
  /** Fragment nazwy albo opisu. */
  search?: string;
  /** Bez kropki, np. pdf. */
  extensions?: string[];
  excludedExtensions?: string[];
  page?: number;
  /** 1–100, default 50 on backend. */
  limit?: number;
};

export type PaginatedFilesResponse = PagedResult<FileDto>;

export type UploadFileInput = {
  file: File;
  assignmentId?: string;
  projectId?: string;
  messageId?: string;
  description?: string;
  isPublic?: boolean;
  labelIds?: string[];
};

export type FileUpdateDto = {
  description?: string | null;
  isPublic?: boolean;
};

export type FileLabelsUpdateDto = {
  labelIds: string[];
};

export type FileAccessUpdateDto = {
  add?: string[];
  remove?: string[];
};

export type FileLabelCreateDto = {
  name: string;
  hexColor?: string;
};

export type FileLabelUpdateDto = {
  name?: string | null;
  hexColor?: string | null;
};
