import { useCallback, useEffect, useRef, useState } from 'react';

type ImagePreview = { url: string; name: string; description: string };

/** Stan okna podglądu; pilnuje zwalniania object URL po zamknięciu i odmontowaniu. */
export function useImagePreview() {
  const [preview, setPreview] = useState<ImagePreview | null>(null);
  const urlRef = useRef<string | null>(null);

  const release = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  useEffect(() => release, [release]);

  const openPreview = useCallback(
    (blob: Blob, name: string, description: string) => {
      release();
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setPreview({ url, name, description });
    },
    [release],
  );

  const closePreview = useCallback(() => {
    release();
    setPreview(null);
  }, [release]);

  return { preview, openPreview, closePreview };
}
