/** Reguły siły hasła (zgodne z wymaganiami Identity na backendzie). Osobno od komponentu – wymóg fast refresh. */

export const PASSWORD_MIN_LENGTH = 8;

export type PasswordRule = {
    id: string;
    label: string;
    test: (password: string) => boolean;
};

export const PASSWORD_RULES: PasswordRule[] = [
    {
        id: 'length',
        label: `Co najmniej ${PASSWORD_MIN_LENGTH} znaków`,
        test: (password) => password.length >= PASSWORD_MIN_LENGTH,
    },
    {
        id: 'upper',
        label: 'Wielka litera (A–Z)',
        test: (password) => /[A-Z]/.test(password),
    },
    {
        id: 'lower',
        label: 'Mała litera (a–z)',
        test: (password) => /[a-z]/.test(password),
    },
    {
        id: 'digit',
        label: 'Cyfra (0–9)',
        test: (password) => /[0-9]/.test(password),
    },
    {
        id: 'special',
        label: 'Znak specjalny (!@#…)',
        test: (password) => /[^a-zA-Z0-9]/.test(password),
    },
];

export function getPasswordRuleStatus(password: string) {
    return PASSWORD_RULES.map((rule) => ({
        ...rule,
        met: rule.test(password),
    }));
}

export function isPasswordStrong(password: string) {
    return PASSWORD_RULES.every((rule) => rule.test(password));
}
