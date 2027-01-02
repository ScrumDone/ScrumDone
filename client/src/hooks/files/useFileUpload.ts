import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { uploadFile } from '../../api/files';
import type { FileDto, UploadFileInput } from '../../types/file';
import { FILES_QUERY_KEY } from './useFiles';

export function useFileUpload() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const upload = useCallback(
    async (input: UploadFileInput): Promise<FileDto> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsUploading(true);
      setProgress(0);

      try {
        const result = await uploadFile(input, {
          signal: controller.signal,
          onProgress: setProgress,
        });
        setProgress(100);
        await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
        return result;
      } finally {
        setIsUploading(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [queryClient],
  );

  return {
    upload,
    cancel,
    progress,
    isUploading,
  };
}
