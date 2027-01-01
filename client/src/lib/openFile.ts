import type { QueryClient } from '@tanstack/react-query'
import { downloadFile, triggerBrowserDownload } from '../api/files'
import { getFileExtension, getImageMimeType, isPdfExtension } from '../constants/files'
import { fetchFileImage } from '../hooks/files/useFileImage'

/** Obraz otwiera podgląd, PDF nową kartę, a każdy inny typ tylko się pobiera (nic nie uruchamiamy w aplikacji). */
export async function openFile(
  queryClient: QueryClient,
  file: { id: string; name: string },
  showImage: (blob: Blob) => void,
): Promise<void> {
  const extension = getFileExtension(file.name)

  if (getImageMimeType(extension)) {
    showImage(await fetchFileImage(queryClient, file))
    return
  }

  if (isPdfExtension(extension)) {
    // Karta musi powstać od razu w kliknięciu – po pobraniu pliku przeglądarka mogłaby ją zablokować.
    const tab = window.open('', '_blank')
    try {
      const { blob } = await downloadFile(file.id, file.name)
      showPdf(blob, file.name, tab)
    } catch (error) {
      tab?.close()
      throw error
    }
    return
  }

  const { blob, filename } = await downloadFile(file.id, file.name)
  triggerBrowserDownload(blob, filename)
}

export function showPdf(blob: Blob, name: string, tab: Window | null = window.open('', '_blank')) {
  if (!tab) {
    triggerBrowserDownload(blob, name)
    return
  }
  // API oddaje octet-stream, a taki typ przeglądarka pobiera zamiast wyświetlić.
  const url = URL.createObjectURL(blob.slice(0, blob.size, 'application/pdf'))
  tab.opener = null
  tab.location.replace(url)
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
