import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { uploadFile } from '../../api/files';
import { ApiError } from '../../api/client';
import type { FileDto, UploadFileInput } from '../../types/file';
import { FILES_QUERY_KEY } from './useFiles';

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function useFileUpload() {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const lastInputRef = useRef<UploadFileInput | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const runUpload = useCallback(
    async (input: UploadFileInput): Promise<FileDto> => {
      lastInputRef.current = input;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsUploading(true);
      setProgress(0);
      setError(null);

      try {
        const result = await uploadFile(input, {
          signal: controller.signal,
          onProgress: setProgress,
        });
        setProgress(100);
        await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
        return result;
      } catch (err) {
        if (!isAbortError(err)) {
          const apiError =
            err instanceof ApiError ? err : new ApiError('Upload failed', 0, { body: err });
          setError(apiError);
          throw apiError;
        }
        throw err;
      } finally {
        setIsUploading(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [queryClient],
  );

  const upload = useCallback(
    (input: UploadFileInput) => runUpload(input),
    [runUpload],
  );

  const retry = useCallback(() => {
    const last = lastInputRef.current;
    if (!last) {
      return Promise.reject(new ApiError('Nothing to retry', 400));
    }
    return runUpload(last);
  }, [runUpload]);

  return {
    upload,
    cancel,
    retry,
    progress,
    isUploading,
    error,
  };
}
