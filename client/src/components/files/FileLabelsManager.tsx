import { useEffect, useState, type FormEvent } from 'react'
import { PlusIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import {
  useCreateFileLabel,
  useDeleteFileLabel,
  useFileLabels,
  useUpdateFileLabel,
} from '../../hooks/files/useFileLabels'
import { useManagerAccess } from '../../hooks/users/useManagerAccess'
import type { FileLabelDto } from '../../types/file'
import FileLabelChip from './FileLabelChip'

const FileLabelsManager = () => {
  const { data: labels = [], isLoading } = useFileLabels()
  const createLabel = useCreateFileLabel()
  const updateLabel = useUpdateFileLabel()
  const deleteLabel = useDeleteFileLabel()
  // Etykiety są wspólne dla wszystkich plików, więc zmienia je i usuwa tylko admin i manager.
  const canManageLabels = useManagerAccess() === 'allowed'
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<FileLabelDto | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)

  const handleCreate = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Podaj nazwę etykiety.')
      return
    }
    setError(null)
    try {
      await createLabel.mutateAsync({ name: trimmed })
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się dodać etykiety.')
    }
  }

  const openRename = (label: FileLabelDto) => {
    setRenaming(label)
    setRenameValue(label.name)
    setRenameError(null)
  }

  const closeRename = () => {
    if (updateLabel.isPending) return
    setRenaming(null)
    setRenameError(null)
  }

  const handleRenameSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!renaming) return

    const next = renameValue.trim()
    if (!next) {
      setRenameError('Podaj nazwę etykiety.')
      return
    }
    if (next === renaming.name) {
      closeRename()
      return
    }

    setRenameError(null)
    try {
      await updateLabel.mutateAsync({ id: renaming.id, dto: { name: next } })
      setRenaming(null)
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : 'Nie udało się zmienić etykiety.')
    }
  }

  const handleDelete = async (id: string, labelName: string) => {
    if (!window.confirm(`Usunąć etykietę „${labelName}”?`)) return
    setError(null)
    try {
      await deleteLabel.mutateAsync(id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się usunąć etykiety.')
    }
  }

  useEffect(() => {
    if (!renaming) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || updateLabel.isPending) return
      setRenaming(null)
      setRenameError(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [renaming, updateLabel.isPending])

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-800">Etykiety plików</h2>
        <div className="flex min-w-60 flex-1 items-center gap-2 sm:max-w-sm">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nowa etykieta"
            className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-scrumdone-blue-main"
          />
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={createLabel.isPending}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-scrumdone-blue-main px-3 text-sm font-medium text-white disabled:opacity-60"
          >
            <PlusIcon className="h-4 w-4" />
            Dodaj
          </button>
        </div>
      </div>

      {isLoading ? <p className="text-sm text-slate-500">Ładowanie etykiet…</p> : null}
      {error ? <p className="mb-2 text-sm text-red-600">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        {labels.map((label) => (
          <div key={label.id} className="inline-flex items-center gap-1">
            {canManageLabels ? (
              <>
                <button type="button" onClick={() => openRename(label)} aria-label={`Zmień nazwę etykiety ${label.name}`}>
                  <FileLabelChip label={label} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(label.id, label.name)}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Usuń etykietę ${label.name}`}
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <FileLabelChip label={label} />
            )}
          </div>
        ))}
        {!isLoading && labels.length === 0 ? (
          <p className="text-sm text-slate-500">Nie ma jeszcze etykiet plików.</p>
        ) : null}
      </div>

      {renaming ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4" onClick={closeRename}>
          <form
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lg"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => void handleRenameSave(event)}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Zmień nazwę etykiety</h2>
                <p className="text-sm text-slate-500">{renaming.name}</p>
              </div>
              <button
                type="button"
                onClick={closeRename}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Zamknij"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>

            <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="file-label-rename">
              Nowa nazwa etykiety
            </label>
            <input
              id="file-label-rename"
              value={renameValue}
              onChange={(event) => {
                setRenameValue(event.target.value)
                if (renameError) setRenameError(null)
              }}
              maxLength={200}
              autoFocus
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-scrumdone-blue-main"
            />

            {renameError ? <p className="mt-3 text-sm text-red-600">{renameError}</p> : null}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeRename}
                disabled={updateLabel.isPending}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={updateLabel.isPending}
                className="rounded-xl bg-scrumdone-blue-main px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                {updateLabel.isPending ? 'Zapisywanie…' : 'Zapisz'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  )
}

export default FileLabelsManager
