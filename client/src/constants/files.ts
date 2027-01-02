import { MAX_FILE_SIZE_BYTES } from '../types/file';

export { MAX_FILE_SIZE_BYTES };

/** Limit backendu (MessageCreateFormDtoValidator.MaxFiles). */
export const MAX_MESSAGE_FILES = 10;

export function getFileExtension(name: string): string {
  const parts = name.trim().split('.');
  if (parts.length < 2) return '';
  return (parts.at(-1) ?? '').toLowerCase();
}

export function isImageExtension(extension: string): boolean {
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension.toLowerCase());
}

/** Typy w filtrze i na karcie pliku. Wszystko spoza listy to „Inne”. */
const FILE_TYPE_EXTENSIONS = {
  PDF: ['pdf'],
  Word: ['doc', 'docx'],
  Excel: ['xls', 'xlsx'],
  PowerPoint: ['ppt', 'pptx'],
  'Obrazy (PNG)': ['png'],
  'Obrazy (JPG)': ['jpg', 'jpeg', 'gif', 'webp'],
  SVG: ['svg'],
  Archiwa: ['zip', 'rar', '7z'],
} as const satisfies Record<string, readonly string[]>;

export type FileType = keyof typeof FILE_TYPE_EXTENSIONS | 'Inne';

const KNOWN_FILE_TYPES = Object.entries(FILE_TYPE_EXTENSIONS) as [FileType, readonly string[]][];

export const FILE_TYPES: FileType[] = [...KNOWN_FILE_TYPES.map(([type]) => type), 'Inne'];

export function getFileType(name: string): FileType {
  const extension = getFileExtension(name);
  return KNOWN_FILE_TYPES.find(([, extensions]) => extensions.includes(extension))?.[0] ?? 'Inne';
}

/** Filtr typu w postaci, którą rozumie API. */
export function getFileTypeQuery(type: FileType): { extensions?: string[]; excludedExtensions?: string[] } {
  return type === 'Inne'
    ? { excludedExtensions: Object.values(FILE_TYPE_EXTENSIONS).flat() }
    : { extensions: [...FILE_TYPE_EXTENSIONS[type]] };
}

const IMAGE_MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

/** Typ obrazu, który pokazujemy w aplikacji, albo null. Bez SVG: może zawierać skrypty, więc tylko go pobieramy. */
export function getImageMimeType(extension: string): string | null {
  return IMAGE_MIME_TYPES[extension.toLowerCase()] ?? null;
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

  return null;
}
