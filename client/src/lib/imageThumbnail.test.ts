import { afterEach, expect, it, vi } from 'vitest'
import { createImageThumbnail } from './imageThumbnail'

afterEach(() => vi.unstubAllGlobals())

it('plik, który nie jest obrazem, nie ma miniatury i nie jest odczytywany', async () => {
  const decode = vi.fn()
  vi.stubGlobal('createImageBitmap', decode)

  expect(await createImageThumbnail(new File(['x'], 'umowa.pdf'))).toBeNull()
  expect(await createImageThumbnail(new File(['<svg/>'], 'logo.svg'))).toBeNull()
  expect(decode).not.toHaveBeenCalled()
})

it('uszkodzony obraz nie blokuje wysyłki – po prostu nie ma miniatury', async () => {
  vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('decode')))

  expect(await createImageThumbnail(new File(['x'], 'zdjecie.png'))).toBeNull()
})
