import { useCallback, type ReactNode } from 'react'
import { getFileExtension, getImageMimeType } from '../../constants/files'
import { useFileThumbnail } from '../../hooks/files/useFileImage'
import { useInView } from '../../hooks/files/useInView'

type FileThumbnailProps = {
  file: { id: string; name: string }
  /** Ikona dla plików bez podglądu, a dla obrazów na czas pobierania i po błędzie. */
  fallback: ReactNode
  className?: string
}

/** Miniatura obrazu: pobiera ją dopiero, gdy kafelek zbliży się do ekranu, i trzyma w cache. */
const FileThumbnail = ({ file, fallback, className = '' }: FileThumbnailProps) => {
  const isImage = getImageMimeType(getFileExtension(file.name)) !== null
  const { ref: viewRef, inView } = useInView()
  const { data: blob } = useFileThumbnail(file, isImage && inView)

  const imageRef = useCallback(
    (element: HTMLImageElement | null) => {
      if (!element || !blob) return
      const url = URL.createObjectURL(blob)
      element.src = url
      return () => URL.revokeObjectURL(url)
    },
    [blob],
  )

  return (
    <span ref={viewRef} className="flex h-full w-full items-center justify-center">
      {blob ? (
        <img ref={imageRef} alt={file.name} className={`h-full w-full object-cover ${className}`} />
      ) : (
        fallback
      )}
    </span>
  )
}

export default FileThumbnail
