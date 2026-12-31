import { useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { useFileLabels } from '../../hooks/files/useFileLabels'
import { useUpdateFile, useUpdateFileLabels } from '../../hooks/files/useUpdateFile'
import type { FileDto } from '../../types/file'
import FileLabelsPicker from './FileLabelsPicker'

type FileEditModalProps = {
  file: FileDto | null
  onClose: () => void
}

const FileEditModal = ({ file, onClose }: FileEditModalProps) => {
  if (!file) return null
  return <FileEditModalForm key={file.id} file={file} onClose={onClose} />
}

const FileEditModalForm = ({ file, onClose }: { file: FileDto; onClose: () => void }) => {
  const { data: labels = [] } = useFileLabels()
  const updateFile = useUpdateFile()
  const updateLabels = useUpdateFileLabels()
  const [description, setDescription] = useState(file.description ?? '')
  const [isPublic, setIsPublic] = useState(file.isPublic)
  const [labelIds, setLabelIds] = useState(file.labels.map((label) => label.id))
  const [error, setError] = useState<string | null>(null)

  const isSaving = updateFile.isPending || updateLabels.isPending

  const handleSave = async () => {
    setError(null)
    try {
      await updateFile.mutateAsync({
        id: file.id,
        dto: { description: description.trim() || null, isPublic },
      })
      await updateLabels.mutateAsync({ id: file.id, labelIds })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać zmian.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Edytuj plik</h2>
            <p className="text-sm text-slate-500">{file.name}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-slate-100" aria-label="Zamknij">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <label className="mb-2 block text-sm font-medium text-slate-700">Opis</label>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          maxLength={500}
          className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-scrumdone-blue-main"
        />

        <label className="mb-4 flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(event) => setIsPublic(event.target.checked)}
          />
          Plik publiczny
        </label>

        <p className="mb-2 text-sm font-medium text-slate-700">Etykiety</p>
        <FileLabelsPicker labels={labels} selectedIds={labelIds} onChange={setLabelIds} disabled={isSaving} />

        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700"
          >
            Anuluj
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="rounded-xl bg-scrumdone-blue-main px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {isSaving ? 'Zapisywanie…' : 'Zapisz'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default FileEditModal
