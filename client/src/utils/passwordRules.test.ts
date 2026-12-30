import { describe, expect, it } from 'vitest'
import { getPasswordRuleStatus, isPasswordStrong } from './passwordRules'

const failedRules = (password: string) =>
    getPasswordRuleStatus(password)
        .filter((rule) => !rule.met)
        .map((rule) => rule.id)

describe('Wymagania hasła', () => {
    it('każda reguła sprawdzana osobno – brak jednego elementu oblewa tylko tę regułę', () => {
        expect(failedRules('Ab1!')).toEqual(['length'])
        expect(failedRules('abcdef1!')).toEqual(['upper'])
        expect(failedRules('ABCDEF1!')).toEqual(['lower'])
        expect(failedRules('Abcdefg!')).toEqual(['digit'])
        expect(failedRules('Abcdefg1')).toEqual(['special'])
    })

    it('hasło spełniające wszystkie reguły jest silne; 8 znaków to dokładnie minimum', () => {
        expect(isPasswordStrong('Abcdef1!')).toBe(true)
        expect(isPasswordStrong('Abcde1!')).toBe(false)
        expect(failedRules('')).toEqual(['length', 'upper', 'lower', 'digit', 'special'])
    })
})
