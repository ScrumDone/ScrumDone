import {
  ApiError,
  apiDelete,
  apiErrorFromBody,
  apiGet,
  apiGetBlob,
  apiPatch,
  apiPut,
  buildUrl,
  type QueryParamValue,
} from './client';
import { createImageThumbnail } from '../lib/imageThumbnail';
import type { UserSummary } from '../types/user';
import type {
  FileDto,
  FileLabelDto,
  FileAccessUpdateDto,
  FileLabelsUpdateDto,
  FileUpdateDto,
  FilesQueryParams,
  PaginatedFilesResponse,
  UploadFileInput,
} from '../types/file';

function filesQueryToParams(params: FilesQueryParams): Record<string, QueryParamValue> {
  const result: Record<string, QueryParamValue> = {};

  if (params.page != null) result['page'] = params.page;
  if (params.limit != null) {
    const parsedLimit = Number(params.limit);
    result['limit'] = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 100)
      : params.limit;
  }
  if (params.standalone != null) {
    // Pusta wartość to na backendzie null, czyli brak tego filtra.
    result['standalone'] = params.standalone === 'all' ? '' : params.standalone;
  }
  if (params.unassigned != null) result['unassigned'] = params.unassigned;
  if (params.projectIds?.length) result['projectIds'] = params.projectIds;
  if (params.assignmentIds?.length) result['assignmentIds'] = params.assignmentIds;
  if (params.messageIds?.length) result['messageIds'] = params.messageIds;
  if (params.labelIds?.length) result['labelIds'] = params.labelIds;
  if (params.search) result['search'] = params.search;
  if (params.extensions?.length) result['extensions'] = params.extensions;
  if (params.excludedExtensions?.length) result['excludedExtensions'] = params.excludedExtensions;

  return result;
}

export function getFiles(params?: FilesQueryParams) {
  return apiGet<PaginatedFilesResponse>(
    '/api/files',
    params ? filesQueryToParams(params) : undefined,
  );
}

export type UploadFileOptions = {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
};

export async function uploadFile(
  input: UploadFileInput,
  options: UploadFileOptions = {},
): Promise<FileDto> {
  const { file, assignmentId, projectId, messageId, description, isPublic, labelIds } = input;

  const formData = new FormData();
  formData.append('File', file);
  const thumbnail = await createImageThumbnail(file);
  if (thumbnail) formData.append('Thumbnail', thumbnail, 'thumbnail.jpg');
  if (assignmentId) formData.append('AssignmentId', assignmentId);
  if (projectId) formData.append('ProjectId', projectId);
  if (messageId) formData.append('MessageId', messageId);
  if (description != null && description !== '') {
    formData.append('Description', description);
  }
  if (isPublic != null) formData.append('IsPublic', String(isPublic));
  for (const labelId of labelIds ?? []) {
    formData.append('LabelIds', labelId);
  }

  const { onProgress, signal } = options;

  return new Promise<FileDto>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl('/api/files'));
    xhr.withCredentials = true;
    xhr.responseType = 'text';

    const onAbort = () => {
      xhr.abort();
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Upload aborted', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (!onProgress || !event.lengthComputable || event.total <= 0) return;
      const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
      onProgress(percent);
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);

      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as FileDto);
        } catch {
          reject(new ApiError('Invalid upload response', xhr.status));
        }
        return;
      }

      let body: unknown;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        body = undefined;
      }
      reject(apiErrorFromBody(xhr.status, body));
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new ApiError('Network error during upload', 0));
    };

    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new DOMException('Upload aborted', 'AbortError'));
    };

    xhr.send(formData);
  });
}

export async function downloadFile(id: string, fallbackName = 'file') {
  const { blob, filename } = await apiGetBlob(`/api/files/${id}`);
  return { blob, filename: filename ?? fallbackName };
}

/** 404, gdy plik nie ma miniatury (np. dodano go, zanim powstały). */
export async function downloadFileThumbnail(id: string) {
  const { blob } = await apiGetBlob(`/api/files/${id}/thumbnail`);
  return blob.slice(0, blob.size, 'image/jpeg');
}

export function updateFile(id: string, dto: FileUpdateDto) {
  return apiPatch<FileDto, FileUpdateDto>(`/api/files/${id}`, dto);
}

export function updateFileLabels(id: string, dto: FileLabelsUpdateDto) {
  return apiPut<FileLabelDto[], FileLabelsUpdateDto>(`/api/files/${id}/labels`, dto);
}

export function deleteFile(id: string) {
  return apiDelete(`/api/files/${id}`);
}

export function getFileAccess(id: string) {
  return apiGet<UserSummary[]>(`/api/files/${id}/access`);
}

export function updateFileAccess(id: string, dto: FileAccessUpdateDto) {
  return apiPatch<UserSummary[], FileAccessUpdateDto>(`/api/files/${id}/access`, dto);
}

export function triggerBrowserDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
