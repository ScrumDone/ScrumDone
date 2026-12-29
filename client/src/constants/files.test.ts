import { describe, expect, it } from 'vitest'
import { formatFileSize, getFileExtension, MAX_FILE_SIZE_BYTES, validateUploadFile } from './files'

/** Plik o zadanym rozmiarze bez alokowania pamięci (rozmiar nadpisany). */
const fakeFile = (name: string, size: number) => {
    const file = new File(['x'], name)
    Object.defineProperty(file, 'size', { value: size })
    return file
}

describe('Walidacja plików przed wysłaniem', () => {
    it('dozwolony typ i rozmiar w limicie – brak błędu (wielkość liter rozszerzenia bez znaczenia)', () => {
        expect(validateUploadFile(fakeFile('raport.PDF', 1024))).toBeNull()
        expect(validateUploadFile(fakeFile('zdjecie.jpeg', MAX_FILE_SIZE_BYTES))).toBeNull()
    })

    it('za duży plik, pusty plik i niedozwolony typ dają polski komunikat', () => {
        expect(validateUploadFile(fakeFile('duzy.pdf', MAX_FILE_SIZE_BYTES + 1))).toBe('Plik przekracza limit 25 MB.')
        expect(validateUploadFile(fakeFile('pusty.txt', 0))).toBe('Plik jest pusty.')
        expect(validateUploadFile(fakeFile('wirus.exe', 10))).toMatch(/^Niedozwolony typ pliku\. \(\.exe\)/)
        expect(validateUploadFile(fakeFile('bez-rozszerzenia', 10))).toMatch(/^Niedozwolony typ pliku\. Dozwolone:/)
    })

    it('rozszerzenie i rozmiar do wyświetlenia', () => {
        expect(getFileExtension('archiwum.tar.GZ')).toBe('gz')
        expect(getFileExtension('README')).toBe('')
        expect(formatFileSize(512)).toBe('512 B')
        expect(formatFileSize(1536)).toBe('1.5 KB')
        expect(formatFileSize(25 * 1024 * 1024)).toBe('25.0 MB')
    })
})
