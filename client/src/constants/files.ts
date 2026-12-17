import { MAX_FILE_SIZE_BYTES } from '../types/file';

export { MAX_FILE_SIZE_BYTES };

/** Client-side allowlist (backend currently enforces size only). */
export const ALLOWED_FILE_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'txt',
  'csv',
  'zip',
  'rar',
  '7z',
] as const;

export type AllowedFileExtension = (typeof ALLOWED_FILE_EXTENSIONS)[number];

const ALLOWED_EXTENSION_SET = new Set<string>(ALLOWED_FILE_EXTENSIONS);

export function getFileExtension(name: string): string {
  const parts = name.trim().split('.');
  if (parts.length < 2) return '';
  return (parts.at(-1) ?? '').toLowerCase();
}

export function isAllowedFileExtension(extension: string): extension is AllowedFileExtension {
  return ALLOWED_EXTENSION_SET.has(extension.toLowerCase());
}

export function isImageExtension(extension: string): boolean {
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension.toLowerCase());
}

export function isPdfExtension(extension: string): boolean {
  return extension.toLowerCase() === 'pdf';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

/** Returns a Polish error message, or null when the file is valid. */
export function validateUploadFile(file: File): string | null {
  if (!file || file.size <= 0) {
    return 'Plik jest pusty.';
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `Plik przekracza limit ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`;
  }

  const extension = getFileExtension(file.name);
  if (!extension || !isAllowedFileExtension(extension)) {
    return `Niedozwolony typ pliku.${extension ? ` (.${extension})` : ''} Dozwolone: ${ALLOWED_FILE_EXTENSIONS.join(', ')}.`;
  }

  return null;
}
