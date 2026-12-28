import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getMessageTextError } from '../../api/messages';
import { useAssignmentMessages } from '../../hooks/assignments/useAssignmentMessages';
import type { MessageDto } from '../../types/message';

type MessageEditFormProps = {
  assignmentId: string;
  message: MessageDto;
  onClose: () => void;
};

export const MessageEditForm = ({ assignmentId, message, onClose }: MessageEditFormProps) => {
  const [draft, setDraft] = useState(message.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { editMessage } = useAssignmentMessages(assignmentId);

  // Po otwarciu kursor staje na końcu tekstu
  useEffect(() => {
    const textarea = textareaRef.current;
    textarea?.focus();
    textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
  }, []);

  const text = draft.trim();
  const isSaving = editMessage.isPending;
  // Zapis bez zmian niepotrzebnie oznaczyłby wiadomość jako „(edytowano)”
  const canSave = text !== '' && text !== message.text && !isSaving;
  const errorMessage = editMessage.error
    ? (getMessageTextError(editMessage.error) ?? 'Nie udało się zapisać zmian. Spróbuj ponownie.')
    : null;

  const changeDraft = (value: string) => {
    setDraft(value);
    // Błąd dotyczył poprzedniej treści
    if (editMessage.isError) editMessage.reset();
  };

  const saveMessage = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;

    editMessage.mutate({ id: message.id, data: { text } }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={saveMessage}>
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={(event) => changeDraft(event.target.value)}
        readOnly={isSaving}
        aria-label="Edytowana treść wiadomości"
        aria-invalid={errorMessage !== null}
        rows={3}
        className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-[15px] leading-6 text-slate-900 focus:border-scrumdone-blue-main focus:outline-none"
      />

      {errorMessage ? (
        <p role="alert" className="mt-1 text-sm text-red-600">{errorMessage}</p>
      ) : null}

      <div className="mt-2 flex items-center gap-4 text-[12px] font-semibold">
        <button
          type="submit"
          disabled={!canSave}
          className="text-scrumdone-blue-main hover:underline disabled:cursor-not-allowed disabled:text-slate-300 disabled:no-underline"
        >
          {isSaving ? 'Zapisywanie...' : 'Zapisz'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="text-slate-600 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Anuluj
        </button>
      </div>
    </form>
  );
};
