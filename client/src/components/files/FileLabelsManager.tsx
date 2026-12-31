import { useState } from 'react'
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import {
  useCreateFileLabel,
  useDeleteFileLabel,
  useFileLabels,
  useUpdateFileLabel,
} from '../../hooks/files/useFileLabels'
import FileLabelChip from './FileLabelChip'

const FileLabelsManager = () => {
  const { data: labels = [], isLoading } = useFileLabels()
  const createLabel = useCreateFileLabel()
  const updateLabel = useUpdateFileLabel()
  const deleteLabel = useDeleteFileLabel()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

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

  const handleRename = async (id: string, currentName: string) => {
    const next = window.prompt('Nowa nazwa etykiety', currentName)?.trim()
    if (!next || next === currentName) return
    setError(null)
    try {
      await updateLabel.mutateAsync({ id, dto: { name: next } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zmienić etykiety.')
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
            <button type="button" onClick={() => void handleRename(label.id, label.name)}>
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
          </div>
        ))}
        {!isLoading && labels.length === 0 ? (
          <p className="text-sm text-slate-500">Nie ma jeszcze etykiet plików.</p>
        ) : null}
      </div>
    </section>
  )
}

export default FileLabelsManager
