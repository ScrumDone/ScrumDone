import { useQuery, type QueryClient } from '@tanstack/react-query';
import { downloadFile } from '../../api/files';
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

export function useFileImage(file: ImageFile, enabled: boolean) {
  return useQuery({ ...fileImageQuery(file), enabled });
}

/** Ten sam obraz co w miniaturze: jeśli już jest pobrany, podgląd otwiera się bez czekania. */
export function fetchFileImage(queryClient: QueryClient, file: ImageFile) {
  return queryClient.fetchQuery(fileImageQuery(file));
}
