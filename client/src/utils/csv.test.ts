import { describe, expect, it } from 'vitest'
import { buildCsv, csvDate, formatCsvCell, toFileSlug } from './csv'

describe('CSV', () => {
    it('liczby z przecinkiem dziesiętnym i bez spacji tysięcy; puste wartości jako pusta komórka', () => {
        expect(formatCsvCell(12.5)).toBe('12,5')
        expect(formatCsvCell(1234567)).toBe('1234567')
        expect(formatCsvCell(1 / 3)).toBe('0,33')
        expect(formatCsvCell(null)).toBe('')
        expect(formatCsvCell(undefined)).toBe('')
        expect(formatCsvCell(Number.NaN)).toBe('')
        expect(formatCsvCell(true)).toBe('tak')
    })

    it('średnik, cudzysłów i nowa linia są ujęte w cudzysłów, a cudzysłów w środku podwojony', () => {
        expect(formatCsvCell('a;b')).toBe('"a;b"')
        expect(formatCsvCell('Powiedział "tak"')).toBe('"Powiedział ""tak"""')
        expect(formatCsvCell('linia1\nlinia2')).toBe('"linia1\nlinia2"')
    })

    it('ochrona przed CSV injection: tekst zaczynający się od = + - @ dostaje apostrof', () => {
        expect(formatCsvCell('=SUMA(A1:A2)')).toBe("'=SUMA(A1:A2)")
        expect(formatCsvCell('+48 123')).toBe("'+48 123")
        expect(formatCsvCell('-zadanie')).toBe("'-zadanie")
        expect(formatCsvCell('@user')).toBe("'@user")
        // Liczba ujemna to liczba, nie formuła.
        expect(formatCsvCell(-3)).toBe('-3')
    })

    it('plik: BOM na początku, średnik jako separator, CRLF i pusta linia między sekcjami', () => {
        const csv = buildCsv([
            { title: 'Podsumowanie', header: ['Nazwa', 'Wartość'], rows: [['Zadania', 3]] },
            { header: ['A'], rows: [['x'], [null]] },
        ])

        expect(csv.startsWith('\uFEFF')).toBe(true)
        expect(csv.slice(1)).toBe('Podsumowanie\r\nNazwa;Wartość\r\nZadania;3\r\n\r\nA\r\nx\r\n\r\n')
    })

    it('data jako rrrr-mm-dd w lokalnej strefie (sama data bez przesunięcia dnia)', () => {
        expect(csvDate('2026-05-03')).toBe('2026-05-03')
        // 23:30 UTC to już następny dzień w Polsce.
        expect(csvDate('2026-05-03T23:30:00Z')).toBe('2026-05-04')
        expect(csvDate(null)).toBe('')
        expect(csvDate('nie-data')).toBe('')
    })

    it('nazwa pliku bez polskich znaków i znaków specjalnych', () => {
        expect(toFileSlug('Co zostało zrobione')).toBe('co-zostalo-zrobione')
        expect(toFileSlug('Łódź: raport / maj')).toBe('lodz-raport-maj')
        expect(toFileSlug('???')).toBe('raport')
    })
})
