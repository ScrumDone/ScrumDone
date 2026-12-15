import { useState, type FormEvent } from 'react';
import { ArrowUturnLeftIcon, ChevronDownIcon, EllipsisVerticalIcon, FaceSmileIcon, HandThumbUpIcon, PaperAirplaneIcon, PaperClipIcon } from '@heroicons/react/24/outline';
import Avatar from '../common/Avatar';
import { getMessageTextError } from '../../api/messages';
import { useAssignmentMessages } from '../../hooks/assignments/useAssignmentMessages';
import { getInitialsFromName } from '../../hooks/users/useCurrentUser';
import type { MessageDto } from '../../types/message';
import { buildMessageThreads } from '../../utils/messageThreads';

const activityTabs = ['Rozmowy', 'Komentarze', 'Historia', 'Wymagania'];

const quickReplies = [
  'Dziękuję za informacje',
  'Proszę o więcej szczegółów',
  'Zaktualizuję task',
  'Rozumiem, dziękuję',
];

const messageDateFormat = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

type TaskActivityProps = {
  assignmentId: string;
};

export const TaskActivity = ({ assignmentId }: TaskActivityProps) => (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
    <div className="mb-5 flex items-center justify-between">
      <div className="flex items-baseline gap-2">
        <div className="relative top-1.25">
          <ChevronDownIcon className="h-5 w-5 text-black stroke-[2.5]" />
        </div>

        <h2 className="text-[20px] leading-7.5 font-medium text-black">
          Aktywność
        </h2>
      </div>

      <button type="button" className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-50 hover:text-black">
        <EllipsisVerticalIcon className="h-5 w-5" />
      </button>
    </div>

    <div className="mb-5 flex flex-wrap gap-2">
      {activityTabs.map((tab, index) => (
        <button
          key={tab}
          type="button"
          className={`rounded-lg px-3.5 py-2 text-[14px] font-medium leading-5 transition-colors ${index === 0 ? 'bg-slate-200 text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
        >
          {tab}
        </button>
      ))}
    </div>

    {/* key: po przejściu do innego zadania formularz zaczyna od pustego pola */}
    <MessageForm key={assignmentId} assignmentId={assignmentId} />
    <MessageList assignmentId={assignmentId} />
    </section>
);

const MessageForm = ({ assignmentId }: TaskActivityProps) => {
  const [comment, setComment] = useState('');
  const { addMessage } = useAssignmentMessages(assignmentId);

  const text = comment.trim();
  const isSending = addMessage.isPending;
  const errorMessage = addMessage.error
    ? (getMessageTextError(addMessage.error) ?? 'Nie udało się wysłać wiadomości. Spróbuj ponownie.')
    : null;

  const changeComment = (value: string) => {
    setComment(value);
    // Błąd dotyczył poprzedniej treści
    if (addMessage.isError) addMessage.reset();
  };

  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    if (!text || isSending) return;

    // Pole czyścimy dopiero po sukcesie, żeby przy błędzie nie stracić wpisanej treści
    addMessage.mutate({ text }, { onSuccess: () => setComment('') });
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2">
        {quickReplies.map((reply) => (
          <button
            key={reply}
            type="button"
            onClick={() => changeComment(reply)}
            disabled={isSending}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] leading-4 font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {reply}
          </button>
        ))}
      </div>

      <div className="mb-6 flex items-start gap-3">
        <Avatar initials="AN" size="md" className="shrink-0" bgClassName="bg-sky-500" />

        <div className="min-w-0 flex-1">
          <form
            className="flex min-h-16.5 items-start justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3"
            onSubmit={submitComment}
          >
            <textarea
              value={comment}
              onChange={(event) => changeComment(event.target.value)}
              readOnly={isSending}
              placeholder="Dodaj komentarz..."
              aria-label="Treść wiadomości"
              aria-invalid={errorMessage !== null}
              rows={2}
              className="min-h-10 flex-1 resize-none border-0 bg-transparent pt-0.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
            />

            <div className="flex items-center gap-1">
              <button type="button" className="rounded p-1 text-slate-500 transition-colors hover:bg-white hover:text-slate-900">
                <PaperClipIcon className="h-5 w-5" />
              </button>

              <button
                type="submit"
                disabled={!text || isSending}
                aria-label="Wyślij wiadomość"
                title="Wyślij wiadomość"
                className="rounded p-1 text-scrumdone-blue-main transition-colors hover:bg-white disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <PaperAirplaneIcon className="h-5 w-5" />
              </button>
            </div>
          </form>

          {errorMessage ? (
            <p role="alert" className="mt-2 text-sm text-red-600">{errorMessage}</p>
          ) : null}
        </div>
      </div>
    </>
  );
};

const MessageList = ({ assignmentId }: TaskActivityProps) => {
  const { messages, isLoading, isFetching, error, refetch, hasOlder, isLoadingOlder, loadOlder } =
    useAssignmentMessages(assignmentId);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-slate-500">Ładowanie wiadomości...</p>;
  }

  if (error && messages.length === 0) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        <p className="text-red-600">Nie udało się załadować wiadomości.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="font-medium text-scrumdone-blue-main hover:underline"
        >
          Spróbuj ponownie
        </button>
      </div>
    );
  }

  if (messages.length === 0) {
    return <p className="text-sm text-slate-500">Brak wiadomości w tym zadaniu.</p>;
  }

  return (
    <div className="space-y-6">
      {buildMessageThreads(messages).map(({ root, replies }) => (
        <article key={root.id} className="space-y-5">
          <MessageBlock message={root} />

          {replies.map((reply) => (
            <div key={reply.id} className="ml-10">
              <MessageBlock message={reply} />
            </div>
          ))}
        </article>
      ))}

      {error ? (
        <p role="alert" className="text-sm text-red-600">
          Nie udało się pobrać wiadomości. Lista może być nieaktualna.
        </p>
      ) : null}

      {hasOlder ? (
        <button
          type="button"
          onClick={loadOlder}
          disabled={isFetching}
          className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoadingOlder ? 'Ładowanie...' : 'Załaduj starsze'}
        </button>
      ) : null}
    </div>
  );
};

const MessageBlock = ({ message }: { message: MessageDto }) => (
  <div className="flex items-start gap-3">
    <Avatar
      initials={getInitialsFromName(message.authorProfile.name)}
      size="sm"
      className="shrink-0"
      bgClassName="bg-slate-100"
      textClassName="text-slate-700"
    />

    <div className="group/message min-w-0 flex-1">
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-[15px] font-medium text-slate-900">{message.authorProfile.name}</span>
        <time dateTime={message.createdAt} className="text-[13px] text-slate-500">
          {messageDateFormat.format(new Date(message.createdAt))}
        </time>
        {message.isEdited && !message.isDeleted ? (
          <span className="text-[13px] text-slate-400">(edytowano)</span>
        ) : null}
      </div>

      <div className="rounded-xl bg-slate-50 px-4 py-3 text-[15px] leading-6 text-slate-700 transition-colors hover:bg-slate-100/80">
        {message.isDeleted ? (
          <p className="italic text-slate-400">Wiadomość usunięta</p>
        ) : (
          <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>
        )}
      </div>

      {message.isDeleted ? null : (
        <div className="mt-3 flex items-center gap-4 text-slate-600 opacity-0 transition-opacity group-hover/message:opacity-100">
          <button type="button" className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900">
            <HandThumbUpIcon className="h-5 w-5" />
            <span className="text-[12px] font-semibold">Polub</span>
          </button>

          <button type="button" className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900">
            <ArrowUturnLeftIcon className="h-5 w-5" />
            <span className="text-[12px] font-semibold">Odpowiedz</span>
          </button>

          <button type="button" className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900">
            <FaceSmileIcon className="h-5 w-5" />
            <span className="text-[12px] font-semibold">Reakcja</span>
          </button>

          <button type="button" className="rounded p-1 transition-colors hover:bg-white hover:text-slate-900">
            <EllipsisVerticalIcon className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  </div>
);
