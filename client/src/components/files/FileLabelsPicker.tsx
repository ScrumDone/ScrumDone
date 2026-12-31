import type { FileLabelDto } from '../../types/file'
import FileLabelChip from './FileLabelChip'

type FileLabelsPickerProps = {
  labels: FileLabelDto[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}

const FileLabelsPicker = ({
  labels,
  selectedIds,
  onChange,
  disabled = false,
}: FileLabelsPickerProps) => {
  if (labels.length === 0) {
    return <p className="text-sm text-slate-500">Brak etykiet. Dodaj je na liście plików.</p>
  }

  const toggle = (id: string) => {
    if (disabled) return
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id],
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      {labels.map((label) => {
        const selected = selectedIds.includes(label.id)
        return (
          <button
            key={label.id}
            type="button"
            disabled={disabled}
            onClick={() => toggle(label.id)}
            className={`rounded-full border px-1 py-0.5 transition ${
              selected ? 'border-slate-900' : 'border-transparent opacity-70 hover:opacity-100'
            }`}
            aria-pressed={selected}
          >
            <FileLabelChip label={label} />
          </button>
        )
      })}
    </div>
  )
}

export default FileLabelsPicker
