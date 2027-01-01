import { getFileExtension, getImageMimeType } from '../constants/files'

/** Krótszy bok: dwa razy tyle, ile mają kafelki na listach, żeby było ostro na ekranach Retina. */
const SHORT_SIDE = 200
const MAX_LONG_SIDE = 800
/** Limit backendu (FilesService.MaxThumbnailSizeBytes). */
const MAX_SIZE_BYTES = 200 * 1024

/**
 * Mała miniatura wysyłana razem z obrazem, żeby listy nie pobierały oryginałów.
 * Null, gdy plik nie jest obrazem albo przeglądarka go nie odczyta – wtedy idzie sam plik.
 */
export async function createImageThumbnail(file: File): Promise<Blob | null> {
  if (getImageMimeType(getFileExtension(file.name)) === null) return null

  try {
    const image = await createImageBitmap(file)
    try {
      const scale = Math.min(
        1,
        SHORT_SIDE / Math.min(image.width, image.height),
        MAX_LONG_SIDE / Math.max(image.width, image.height),
      )
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))

      const context = canvas.getContext('2d')
      if (!context) return null
      // JPEG nie ma przezroczystości; bez tła przezroczyste miejsca byłyby czarne.
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, canvas.width, canvas.height)

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
      return blob && blob.size > 0 && blob.size <= MAX_SIZE_BYTES ? blob : null
    } finally {
      image.close()
    }
  } catch {
    return null
  }
}
