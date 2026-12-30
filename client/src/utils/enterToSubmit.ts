import type { KeyboardEvent } from 'react';

/** Atrybut dla pól, w których Enter ma nie zatwierdzać popupu, np. wyszukiwarka w liście rozwijanej. */
export const ENTER_SUBMIT_OFF = { 'data-enter-submit': 'off' } as const;

/** Elementy, które są osobnym popupem. Enter w środku dotyczy ich, a nie popupu pod spodem. */
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [data-enter-scope]';

/** Czy Enter w tym miejscu ma inne, własne znaczenie i nie powinien zatwierdzać popupu. */
function isEnterTakenByTarget(target: HTMLElement, withModifier: boolean) {
  // Kontrolka wyboru (np. próbka koloru z role="radio") przełącza się Spacją, a Enter na niej nic nie zmienia.
  // Tak jak natywne radio w formularzu HTML: Enter zatwierdza. Dzięki temu po kliknięciu koloru Enter zapisuje.
  const isChoiceControl = Boolean(target.closest('[role="radio"], [role="checkbox"], [role="switch"]'));
  // Przycisk, link albo element udający przycisk: Enter go klika (np. „Anuluj” ma zamknąć, a nie zatwierdzić).
  if (!isChoiceControl && target.closest('button, a, [role="button"], [role="option"], [role="menuitem"]')) return true;
  // Zagnieżdżony formularz (np. „Nowa etykieta”) obsługuje Enter sam.
  if (target.closest('form')) return true;
  if (target.closest('[data-enter-submit="off"]')) return true;
  // W opisie Enter robi nową linię. Zatwierdza Ctrl+Enter / Cmd+Enter.
  if ((target instanceof HTMLTextAreaElement || target.isContentEditable) && !withModifier) return true;
  return false;
}

/**
 * Enter zatwierdza popup, tak jak kliknięcie głównego przycisku.
 * Zwrócone propsy rozkłada się na elemencie popupu (temu z role="dialog", jeśli jest):
 * `<div role="dialog" {...enterToSubmit}>`.
 * To zwykła funkcja, a nie hook (nie używa stanu Reacta), więc można ją wywołać także po wczesnym `return null`.
 *
 * @param onSubmit to samo, co robi przycisk zatwierdzania
 * @param canSubmit ten sam warunek, co `!disabled` przycisku. Blokuje też drugi Enter w trakcie zapisu.
 */
export function getEnterToSubmitProps(onSubmit: () => void, canSubmit: boolean) {
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey) return;
    // Enter zatwierdzający słowo w IME (np. przy pisaniu po chińsku) to nie zatwierdzenie formularza.
    if (event.nativeEvent.isComposing || event.defaultPrevented) return;

    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;
    // React przekazuje zdarzenia w górę drzewa komponentów, także z zagnieżdżonych dialogów i portali.
    // Zatwierdzamy tylko, gdy najbliższy popup wokół fokusa to ten.
    if (target.closest(DIALOG_SELECTOR) !== event.currentTarget) return;
    if (isEnterTakenByTarget(target, event.ctrlKey || event.metaKey)) return;

    event.preventDefault();
    if (canSubmit) onSubmit();
  };

  return { onKeyDown, 'data-enter-scope': '' } as const;
}
