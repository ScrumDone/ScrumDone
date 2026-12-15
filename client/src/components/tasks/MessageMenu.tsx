import { useEffect, useRef, useState } from 'react';
import { EllipsisVerticalIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline';

type MessageMenuProps = {
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

/** Menu ⋮ z edycją i usuwaniem. Pokazujemy je tylko autorowi wiadomości. */
export const MessageMenu = ({ isDeleting, onEdit, onDelete }: MessageMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const closeAndRun = (action: () => void) => {
    setIsOpen(false);
    action();
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        disabled={isDeleting}
        aria-label="Opcje wiadomości"
        aria-expanded={isOpen}
        className="rounded p-1 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <EllipsisVerticalIcon className="h-5 w-5" />
      </button>

      {isOpen ? (
        <div className="absolute top-full left-0 z-10 mt-1 w-36 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          <button
            type="button"
            onClick={() => closeAndRun(onEdit)}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
          >
            <PencilSquareIcon className="h-4 w-4" />
            Edytuj
          </button>
          <button
            type="button"
            onClick={() => closeAndRun(onDelete)}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
          >
            <TrashIcon className="h-4 w-4" />
            Usuń
          </button>
        </div>
      ) : null}
    </div>
  );
};
