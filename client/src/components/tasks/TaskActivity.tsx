import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowUturnLeftIcon, ChevronDownIcon, EllipsisVerticalIcon, HandThumbUpIcon, PaperAirplaneIcon, PaperClipIcon } from '@heroicons/react/24/outline';
import { useQueryClient } from '@tanstack/react-query';
import Avatar from '../common/Avatar';
import { MessageEditForm } from './MessageEditForm';
import { MessageMenu } from './MessageMenu';
import { ReactionCounts } from './ReactionCounts';
import { ReactionPicker } from './ReactionPicker';
import { getMessageTextError } from '../../api/messages';
import { downloadFile, triggerBrowserDownload } from '../../api/files';
import { LIKE_EMOJI } from '../../constants/reactions';
import { MAX_MESSAGE_FILES, validateUploadFile } from '../../constants/files';
import { toastApiError } from '../../lib/apiErrorMessage';
import { useAssignmentMessages } from '../../hooks/assignments/useAssignmentMessages';
import { FILES_QUERY_KEY, useMessageFiles } from '../../hooks/files/useFiles';
import { getInitialsFromName, useCurrentUser } from '../../hooks/users/useCurrentUser';
import type { FileDto } from '../../types/file';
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

const HIGHLIGHT_DURATION_MS = 2000;

const getMessageElementId = (messageId: string) => `message-${messageId}`;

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
    <div className="mb-6">
      <MessageForm key={assignmentId} assignmentId={assignmentId} />
    </div>
    <MessageList assignmentId={assignmentId} />
    </section>
);

type MessageFormProps = {
  assignmentId: string;
  /** Wiadomość, na którą odpowiadamy. Brak = nowy wątek. */
  replyTo?: MessageDto;
  /** Tylko dla odpowiedzi: zamyka formularz po wysłaniu albo po kliknięciu „Anuluj”. */
  onClose?: () => void;
};

const MessageForm = ({ assignmentId, replyTo, onClose }: MessageFormProps) => {
  const [comment, setComment] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { currentUser, displayName } = useCurrentUser();
  const { addMessage } = useAssignmentMessages(assignmentId);

  const text = comment.trim();
  const isSending = addMessage.isPending;
  const errorMessage = addMessage.error
    ? (getMessageTextError(addMessage.error) ??
      (pendingFiles.length > 0
        ? 'Nie udało się wysłać wiadomości z załącznikami.'
        : 'Nie udało się wysłać wiadomości. Spróbuj ponownie.'))
    : null;

  const changeComment = (value: string) => {
    setComment(value);
    // Błąd dotyczył poprzedniej treści
    if (addMessage.isError) addMessage.reset();
  };

  const addPendingFiles = (fileList: FileList | File[]) => {
    const next: File[] = [];
    let error: string | null = null;
    for (const file of Array.from(fileList)) {
      const message = validateUploadFile(file);
      if (message) {
        error = message;
        continue;
      }
      if (pendingFiles.length + next.length >= MAX_MESSAGE_FILES) {
        error = `Do wiadomości można dodać najwyżej ${MAX_MESSAGE_FILES} załączników.`;
        break;
      }
      next.push(file);
    }
    setFileError(error);
    if (next.length > 0) setPendingFiles((prev) => [...prev, ...next]);
  };

  const submitComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!text || isSending) return;

    try {
      await addMessage.mutateAsync({
        text,
        parentMessageId: replyTo?.id ?? null,
        files: pendingFiles,
      });
      if (pendingFiles.length > 0) {
        await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
      }
      setComment('');
      setPendingFiles([]);
      setFileError(null);
      onClose?.();
    } catch {
      // Komunikat bierze się z addMessage.error
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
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

      <div className="flex items-start gap-3">
        <Avatar initials={getInitialsFromName(displayName ?? '')} size="md" className="shrink-0" bgClassName="bg-sky-500" imageSrc={currentUser?.profilePictureUrl ?? null} />

        <div className="min-w-0 flex-1">
          <form
            className="flex min-h-16.5 items-start justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3"
            onSubmit={submitComment}
          >
            <textarea
              value={comment}
              onChange={(event) => changeComment(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }}
              readOnly={isSending}
              autoFocus={replyTo !== undefined}
              placeholder={replyTo ? `Odpowiedź do: ${replyTo.authorProfile.name}` : 'Dodaj komentarz...'}
              aria-label={replyTo ? 'Treść odpowiedzi' : 'Treść wiadomości'}
              aria-invalid={errorMessage !== null}
              rows={2}
              className="min-h-10 flex-1 resize-none border-0 bg-transparent pt-0.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
            />

            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                multiple
                onChange={(event) => {
                  if (event.target.files?.length) addPendingFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSending}
                aria-label="Dodaj załącznik"
                className="rounded p-1 text-slate-500 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-60"
              >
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

          {pendingFiles.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {pendingFiles.map((file, index) => (
                <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2">
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFileError(null);
                      setPendingFiles((prev) => prev.filter((_, i) => i !== index));
                    }}
                    className="text-slate-500 hover:text-red-600"
                  >
                    Usuń
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {fileError ? <p className="mt-2 text-sm text-red-600">{fileError}</p> : null}
          {errorMessage ? (
            <p role="alert" className="mt-2 text-sm text-red-600">{errorMessage}</p>
          ) : null}

          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              disabled={isSending}
              className="mt-2 text-[12px] font-semibold text-slate-600 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Anuluj
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const MessageList = ({ assignmentId }: TaskActivityProps) => {
  const {
    messages,
    isLoading,
    isFetching,
    error,
    refetch,
    hasOlder,
    isLoadingOlder,
    loadOlder,
    removeMessage,
    toggleReaction,
  } = useAssignmentMessages(assignmentId);
  const { currentUserId } = useCurrentUser();
  const messageIds = useMemo(() => messages.map((message) => message.id), [messages]);
  const { data: messageFiles } = useMessageFiles(messageIds);
  const filesByMessageId = useMemo(() => {
    const map = new Map<string, FileDto[]>();
    for (const file of messageFiles ?? []) {
      if (!file.messageId) continue;
      const list = map.get(file.messageId) ?? [];
      list.push(file);
      map.set(file.messageId, list);
    }
    return map;
  }, [messageFiles]);
  // Otwarty formularz odpowiedzi; naraz może być tylko jeden
  const [replyTarget, setReplyTarget] = useState<{ threadId: string; message: MessageDto } | null>(null);
  const [expandedThreadIds, setExpandedThreadIds] = useState<string[]>([]);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedId) return;
    const timer = setTimeout(() => setHighlightedId(null), HIGHLIGHT_DURATION_MS);
    return () => clearTimeout(timer);
  }, [highlightedId]);

  const toggleThread = (threadId: string) =>
    setExpandedThreadIds((ids) =>
      ids.includes(threadId) ? ids.filter((id) => id !== threadId) : [...ids, threadId],
    );

  const openReply = (threadId: string, message: MessageDto) => {
    setReplyTarget({ threadId, message });
    // Rozwijamy wątek, żeby po wysłaniu było widać nową odpowiedź
    setExpandedThreadIds((ids) => (ids.includes(threadId) ? ids : [...ids, threadId]));
  };

  const showMessage = (id: string) => {
    document.getElementById(getMessageElementId(id))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(id);
  };

  const deleteMessage = (id: string) => {
    if (!window.confirm('Czy na pewno chcesz usunąć tę wiadomość?')) return;

    removeMessage.mutate(id, {
      // Backend nie przyjmuje odpowiedzi na usuniętą wiadomość
      onSuccess: () => setReplyTarget((target) => (target?.message.id === id ? null : target)),
    });
  };

  const getBlockProps = (threadId: string, message: MessageDto) => ({
    assignmentId,
    message,
    attachments: filesByMessageId.get(message.id) ?? [],
    isOwn: message.authorProfile.id === currentUserId,
    isHighlighted: highlightedId === message.id,
    isDeleting: removeMessage.isPending && removeMessage.variables === message.id,
    hasDeleteError: removeMessage.isError && removeMessage.variables === message.id,
    isReacting: toggleReaction.isPending && toggleReaction.variables.message.id === message.id,
    hasReactionError: toggleReaction.isError && toggleReaction.variables.message.id === message.id,
    onToggleReaction: (emoji: string) => toggleReaction.mutate({ message, emoji }),
    onReply: () => openReply(threadId, message),
    onDelete: () => deleteMessage(message.id),
  });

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

  const threads = buildMessageThreads(messages);
  const messagesById = new Map(messages.map((message) => [message.id, message]));

  return (
    <div className="space-y-6">
      {threads.map(({ root, replies }, index) => {
        const isExpanded = expandedThreadIds.includes(root.id);
        // Dalszy ciąg ostatniego wątku może być na niepobranej jeszcze stronie
        const mayHaveMoreReplies = hasOlder && index === threads.length - 1;
        const replyCount = `${replies.length}${mayHaveMoreReplies ? '+' : ''}`;

        return (
          <article key={root.id} className="space-y-5">
            <MessageBlock {...getBlockProps(root.id, root)} />

            {replies.length > 0 ? (
              <button
                type="button"
                onClick={() => toggleThread(root.id)}
                aria-expanded={isExpanded}
                className="ml-11 flex items-center gap-1.5 text-[13px] font-semibold text-scrumdone-blue-main hover:underline"
              >
                <ChevronDownIcon className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                {isExpanded ? 'Ukryj odpowiedzi' : 'Pokaż odpowiedzi'} ({replyCount})
              </button>
            ) : null}

            {isExpanded
              ? replies.map((reply) => (
                  <div key={reply.id} className="ml-10">
                    <MessageBlock
                      {...getBlockProps(root.id, reply)}
                      parent={messagesById.get(reply.parentMessageId ?? '')}
                      onShowParent={showMessage}
                    />
                  </div>
                ))
              : null}

            {replyTarget?.threadId === root.id ? (
              <div className="ml-10">
                {/* key: odpowiedź na inną wiadomość to nowy formularz, z kursorem w polu */}
                <MessageForm
                  key={replyTarget.message.id}
                  assignmentId={assignmentId}
                  replyTo={replyTarget.message}
                  onClose={() => setReplyTarget(null)}
                />
              </div>
            ) : null}
          </article>
        );
      })}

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

type MessageBlockProps = {
  assignmentId: string;
  message: MessageDto;
  attachments: FileDto[];
  /** Wiadomość, na którą to jest odpowiedź. */
  parent?: MessageDto | undefined;
  /** Czy autorem jest zalogowany użytkownik. */
  isOwn: boolean;
  isHighlighted: boolean;
  isDeleting: boolean;
  hasDeleteError: boolean;
  isReacting: boolean;
  hasReactionError: boolean;
  onToggleReaction: (emoji: string) => void;
  onReply: () => void;
  onDelete: () => void;
  onShowParent?: (id: string) => void;
};

const MessageBlock = ({
  assignmentId,
  message,
  attachments,
  parent,
  isOwn,
  isHighlighted,
  isDeleting,
  hasDeleteError,
  isReacting,
  hasReactionError,
  onToggleReaction,
  onReply,
  onDelete,
  onShowParent,
}: MessageBlockProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const showEditForm = isEditing && !message.isDeleted;
  const { reactionCounts } = message.reactions;
  const myEmojis = reactionCounts.filter((reaction) => reaction.reactedByMe).map((reaction) => reaction.emoji);
  const isLiked = myEmojis.includes(LIKE_EMOJI);

  return (
    <div id={getMessageElementId(message.id)} className="flex items-start gap-3">
      <Avatar
        initials={getInitialsFromName(message.authorProfile.name)}
        size="sm"
        className="shrink-0"
        bgClassName="bg-slate-100"
        textClassName="text-slate-700"
        imageSrc={message.authorProfile.profilePictureUrl ?? null}
      />

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[15px] font-medium text-slate-900">{message.authorProfile.name}</span>
          <time dateTime={message.createdAt} className="text-[13px] text-slate-500">
            {messageDateFormat.format(new Date(message.createdAt))}
          </time>
          {message.isEdited && !message.isDeleted ? (
            <span className="text-[13px] text-slate-400">(edytowano)</span>
          ) : null}
          {parent ? (
            <button
              type="button"
              onClick={() => onShowParent?.(parent.id)}
              title="Pokaż komentarz, którego dotyczy odpowiedź"
              className="max-w-80 truncate text-[13px] text-scrumdone-blue-main hover:underline"
            >
              Odpowiedź do: {parent.authorProfile.name} – {parent.isDeleted ? 'Wiadomość usunięta' : `„${parent.text}”`}
            </button>
          ) : null}
        </div>

        {showEditForm ? (
          <MessageEditForm
            assignmentId={assignmentId}
            message={message}
            onClose={() => setIsEditing(false)}
          />
        ) : (
          <div
            className={`rounded-xl px-4 py-3 text-[15px] leading-6 text-slate-700 transition-colors duration-500 ${isHighlighted ? 'bg-sky-100' : 'bg-slate-50 hover:bg-slate-100/80'}`}
          >
            {message.isDeleted ? (
              <p className="italic text-slate-400">Wiadomość usunięta</p>
            ) : (
              <>
                <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>
                {attachments.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {attachments.map((file) => (
                      <li key={file.id}>
                        <button
                          type="button"
                          onClick={() => {
                            downloadFile(file.id, file.name)
                              .then(({ blob, filename }) => triggerBrowserDownload(blob, filename))
                              .catch((err: unknown) => toastApiError(err, 'Nie udało się pobrać pliku.'));
                          }}
                          className="text-sm text-scrumdone-blue-main hover:underline"
                        >
                          {file.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            )}
          </div>
        )}

        {message.isDeleted || showEditForm ? null : (
          <>
            <ReactionCounts counts={reactionCounts} disabled={isReacting} onToggle={onToggleReaction} />

            <div className="mt-3 flex items-center gap-4 text-slate-600">
              <button
                type="button"
                onClick={() => onToggleReaction(LIKE_EMOJI)}
                disabled={isReacting}
                aria-pressed={isLiked}
                className={`inline-flex items-center gap-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${isLiked ? 'text-scrumdone-blue-main' : 'hover:text-slate-900'}`}
              >
                <HandThumbUpIcon className="h-5 w-5" />
                <span className="text-[12px] font-semibold">Polub</span>
              </button>

              <button type="button" onClick={onReply} className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900">
                <ArrowUturnLeftIcon className="h-5 w-5" />
                <span className="text-[12px] font-semibold">Odpowiedz</span>
              </button>

              <ReactionPicker myEmojis={myEmojis} disabled={isReacting} onToggle={onToggleReaction} />

              {isOwn ? (
                <MessageMenu isDeleting={isDeleting} onEdit={() => setIsEditing(true)} onDelete={onDelete} />
              ) : null}
            </div>
          </>
        )}

        {hasReactionError ? (
          <p role="alert" className="mt-2 text-sm text-red-600">
            Nie udało się zapisać reakcji. Spróbuj ponownie.
          </p>
        ) : null}

        {hasDeleteError ? (
          <p role="alert" className="mt-2 text-sm text-red-600">
            Nie udało się usunąć wiadomości. Spróbuj ponownie.
          </p>
        ) : null}
      </div>
    </div>
  );
};
