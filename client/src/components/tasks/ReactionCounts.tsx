import { REACTION_EMOJIS } from '../../constants/reactions';
import type { ReactionCount } from '../../types/message';

type ReactionCountsProps = {
  counts: ReactionCount[];
  disabled: boolean;
  onToggle: (emoji: string) => void;
};

// Stała kolejność, żeby liczniki nie zamieniały się miejscami. Emoji spoza zestawu są na końcu.
const getOrder = (emoji: string) => {
  const index = REACTION_EMOJIS.indexOf(emoji);
  return index === -1 ? REACTION_EMOJIS.length : index;
};

/** Liczniki reakcji pod wiadomością. Kliknięcie dodaje albo usuwa własną reakcję. */
export const ReactionCounts = ({ counts, disabled, onToggle }: ReactionCountsProps) => {
  if (counts.length === 0) return null;

  const sortedCounts = [...counts].sort(
    (a, b) => getOrder(a.emoji) - getOrder(b.emoji) || a.emoji.localeCompare(b.emoji),
  );

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {sortedCounts.map(({ emoji, count, reactedByMe }) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onToggle(emoji)}
          disabled={disabled}
          aria-pressed={reactedByMe}
          title={reactedByMe ? 'Usuń swoją reakcję' : 'Dodaj taką reakcję'}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${reactedByMe ? 'border-sky-300 bg-sky-100 text-sky-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
        >
          <span>{emoji}</span>
          <span>{count}</span>
        </button>
      ))}
    </div>
  );
};
