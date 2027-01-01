import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { downloadFile, downloadFileThumbnail } from '../../api/files';
import { getFileExtension, getImageMimeType } from '../../constants/files';

export const FILE_IMAGE_QUERY_KEY = ['file-image'] as const;

type ImageFile = { id: string; name: string };

/** Treść pliku się nie zmienia (nie ma podmiany), więc raz pobrany obraz nie wymaga odświeżania. */
function fileImageQuery({ id, name }: ImageFile) {
  return {
    queryKey: [...FILE_IMAGE_QUERY_KEY, id],
    queryFn: async () => {
      const { blob } = await downloadFile(id, name);
      // API oddaje wszystko jako octet-stream; typ nadajemy sami i tylko z listy bezpiecznych.
      return blob.slice(0, blob.size, getImageMimeType(getFileExtension(name)) ?? blob.type);
    },
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  };
}

/** Miniatura na listy. Starsze pliki jej nie mają, więc dla nich pokazujemy oryginał (wspólny z podglądem). */
export function useFileThumbnail(file: ImageFile, enabled: boolean) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: [...FILE_IMAGE_QUERY_KEY, 'thumbnail', file.id],
    queryFn: async () => {
      try {
        return await downloadFileThumbnail(file.id);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return fetchFileImage(queryClient, file);
        throw error;
      }
    },
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    enabled,
  });
}

/** Oryginał do podglądu; raz pobrany otwiera się potem bez czekania. */
export function fetchFileImage(queryClient: QueryClient, file: ImageFile) {
  return queryClient.fetchQuery(fileImageQuery(file));
}
