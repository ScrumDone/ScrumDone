import { useCallback, useState } from 'react';
import { downloadFile, triggerBrowserDownload } from '../../api/files';
import { ApiError } from '../../api/client';

export function useDownloadFile() {
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const download = useCallback(async (id: string, fallbackName?: string) => {
    setIsDownloading(true);
    setError(null);
    try {
      const { blob, filename } = await downloadFile(id, fallbackName ?? 'file');
      triggerBrowserDownload(blob, filename);
    } catch (err) {
      const apiError =
        err instanceof ApiError ? err : new ApiError('Download failed', 0, { body: err });
      setError(apiError);
      throw apiError;
    } finally {
      setIsDownloading(false);
    }
  }, []);

  return {
    download,
    isDownloading,
    error,
  };
}
