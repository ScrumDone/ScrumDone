import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type {
  FileLabelCreateDto,
  FileLabelDto,
  FileLabelUpdateDto,
} from '../types/file';

export function getFileLabels() {
  return apiGet<FileLabelDto[]>('/api/file-labels');
}

export function createFileLabel(dto: FileLabelCreateDto) {
  return apiPost<FileLabelDto, FileLabelCreateDto>('/api/file-labels', dto);
}

export function updateFileLabel(id: string, dto: FileLabelUpdateDto) {
  return apiPatch<FileLabelDto, FileLabelUpdateDto>(`/api/file-labels/${id}`, dto);
}

export function deleteFileLabel(id: string) {
  return apiDelete(`/api/file-labels/${id}`);
}
