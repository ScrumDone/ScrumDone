import { FaceSmileIcon } from '@heroicons/react/24/outline';
import { REACTION_EMOJIS } from '../../constants/reactions';
import { useDropdown } from '../../hooks/utils/useDropdown';

type ReactionPickerProps = {
  /** Emoji, którymi zalogowany użytkownik już zareagował. */
  myEmojis: string[];
  disabled: boolean;
  onToggle: (emoji: string) => void;
};

/** Przycisk „Reakcja” z okienkiem wyboru emoji. */
export const ReactionPicker = ({ myEmojis, disabled, onToggle }: ReactionPickerProps) => {
  const { isOpen, containerRef, toggle, close } = useDropdown();

  return (
    <div ref={containerRef} className="relative flex">
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <FaceSmileIcon className="h-5 w-5" />
        <span className="text-[12px] font-semibold">Reakcja</span>
      </button>

      {isOpen ? (
        <div className="absolute top-full left-0 z-10 mt-1 flex gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {REACTION_EMOJIS.map((emoji) => {
            const isMine = myEmojis.includes(emoji);

            return (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  close();
                  onToggle(emoji);
                }}
                aria-label={`Reakcja ${emoji}`}
                aria-pressed={isMine}
                className={`rounded-md px-2 py-1 text-xl transition-colors ${isMine ? 'bg-sky-100' : 'hover:bg-slate-100'}`}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
